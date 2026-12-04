<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent, waitFor } from 'storybook/test';

  import { ENTRIES, UNLISTED_ENTRY, loadSample, samplePage } from '../../../../tests/support/browse-samples.js';
  import { starMemory } from '#lib/star-memory.svelte.js';
  import PackageList from './PackageList.svelte';

  import type { BrowseEntry } from '#lib/browse.js';

  /** The catalogue's list: the packages that meet the search and filters, and how many do. */
  /** A page loader that fails the first time it is asked, and answers after. */
  function failingOnce() {
    let calls = 0;
    return (page: number) =>
      ++calls === 1 ? Promise.reject(new Error('Unreachable')) : Promise.resolve(samplePage(page, 2));
  }

  const { Story } = defineMeta({
    title: 'Browse/PackageList',
    component: PackageList,
    tags: ['autodocs'],
    args: { entries: ENTRIES, total: 1234, loadDetails: loadSample() },
  });
</script>

<Story
  name="Packages found"
  play={async ({ canvas }) => {
    const list = canvas.getByRole('region', { name: 'Packages' });
    await expect(canvas.getByRole('status')).toHaveTextContent('1,234 found');
    await expect(list.querySelectorAll('article')).toHaveLength(ENTRIES.length);
    await expect(canvas.getAllByRole('heading', { level: 3 })).toHaveLength(ENTRIES.length);
    // One page, and so no way to others.
    await expect(canvas.queryByRole('navigation', { name: 'Pages' })).toBeNull();
  }} />

<Story
  name="Starring"
  args={{
    entries: ENTRIES.slice(0, 2),
    total: 2,
    starred: ['module:tidy5e-sheet'],
    // The catalogue counts others' stars since, as the index does not yet.
    onStar: fn((entry: BrowseEntry, starred: boolean) =>
      Promise.resolve({ stars: entry.stars + (starred ? 10 : -10), starred }),
    ),
    memory: starMemory(),
  }}
  play={async ({ canvas, args }) => {
    // Theirs, pressed; the other, not.
    const tidy = canvas.getByRole('button', { name: /^Star Tidy 5e Sheets/ });
    const dice = canvas.getByRole('button', { name: /^Star Dice So Nice!/ });
    await expect(tidy).toHaveAttribute('aria-pressed', 'true');
    await expect(dice).toHaveAttribute('aria-pressed', 'false');
    await expect(dice).toHaveTextContent('412');
    // Given, the count it had and the user's star: theirs, whatever others' the catalogue counts since.
    await userEvent.click(dice);
    await expect(dice).toHaveTextContent('413');
    await expect(dice).toHaveAttribute('aria-pressed', 'true');
    await expect(args.onStar).toHaveBeenCalledWith(ENTRIES[0], true);
    // Once the catalogue has answered.
    await new Promise(resolve => setTimeout(resolve, 0));
    await expect(dice).toHaveTextContent('413');
    // Taken back: the count it had, less theirs.
    await userEvent.click(tidy);
    await expect(tidy).toHaveTextContent('86');
    await expect(tidy).toHaveAttribute('aria-pressed', 'false');
  }} />

<Story
  name="Starring, failing"
  args={{
    entries: ENTRIES.slice(0, 1),
    total: 1,
    starred: [],
    onStar: fn(() => Promise.reject(new Error('Unreachable'))),
    memory: starMemory(),
  }}
  play={async ({ canvas }) => {
    // It could not be saved: as it was, and the list says so.
    const dice = canvas.getByRole('button', { name: /^Star Dice So Nice!/ });
    await userEvent.click(dice);
    await expect(await canvas.findByRole('alert')).toHaveTextContent('The star could not be saved.');
    await expect(dice).toHaveAttribute('aria-pressed', 'false');
    await expect(dice).toHaveTextContent('412');
  }} />

<Story
  name="Starred on a page added"
  args={{
    entries: samplePage(1, 2).entries,
    total: 8,
    pages: 2,
    starred: [],
    onStar: fn(),
    memory: starMemory(),
    loadPage: fn((page: number) => Promise.resolve({ ...samplePage(page, 2), starred: ['module:dice-so-nice-2'] })),
  }}
  play={async ({ canvas }) => {
    // A page added says which of its packages the user starred, as the first did of its own.
    await userEvent.click(canvas.getByRole('link', { name: 'More packages' }));
    const added = await canvas.findByRole('button', { name: /^Star Dice So Nice! 2,/ });
    await expect(added).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas.getByRole('button', { name: /^Star Dice So Nice! 1,/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  }}>
  {#snippet template(args)}
    <div style:height="200px" style:overflow="auto"><PackageList {...args} /></div>
  {/snippet}
</Story>

<Story
  name="A subscriber's favourites"
  args={{
    entries: ENTRIES.slice(0, 2),
    total: 2,
    starred: [],
    onStar: fn(),
    memory: starMemory(),
    favourites: new Set(['module:tidy5e-sheet']),
    onFavourite: fn(() => Promise.resolve()),
  }}
  play={async ({ canvas, args }) => {
    // Theirs, the heart filled; another, not. Pressed, the page is told, which keeps them.
    await expect(canvas.getByRole('button', { name: 'Favourite Tidy 5e Sheets' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const dice = canvas.getByRole('button', { name: 'Favourite Dice So Nice!' });
    await expect(dice).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(dice);
    await expect(args.onFavourite).toHaveBeenCalledWith(ENTRIES[0], true);
  }} />

<Story
  name="A favourite failing"
  args={{
    entries: ENTRIES.slice(0, 1),
    total: 1,
    favourites: new Set<string>(),
    onFavourite: fn(() => Promise.reject(new Error('Unreachable'))),
  }}
  play={async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Favourite Dice So Nice!' }));
    await expect(await canvas.findByRole('alert')).toHaveTextContent('The favourite could not be saved.');
  }} />

<Story
  name="No subscription, no hearts"
  args={{ entries: ENTRIES.slice(0, 1), total: 1, starred: [], onStar: fn(), onFavourite: fn() }}
  play={async ({ canvas }) => {
    await expect(canvas.queryByRole('button', { name: /^Favourite/ })).toBeNull();
  }} />

<Story
  name="Signed out, stars shown"
  args={{ entries: ENTRIES.slice(0, 1), total: 1 }}
  play={async ({ canvas }) => {
    // The count, and how to give a star: no toggle.
    await expect(canvas.getByRole('button', { name: '412 stars' })).toHaveAccessibleDescription(
      'Sign in to award a star.',
    );
    await expect(canvas.queryByRole('button', { pressed: false })).toBeNull();
  }} />

<Story
  name="Not on Foundry's listing"
  args={{ entries: [UNLISTED_ENTRY, ...ENTRIES], total: ENTRIES.length + 1 }}
  play={async ({ canvas }) => {
    // A package Foundry's listing does not have, shown as its own manifest is on a public forge, is marked so; the
    // packages the listing has are not.
    const marks = canvas.getAllByRole('button', { name: "Not on Foundry's listing" });
    await expect(marks).toHaveLength(1);
    const emma = canvas.getByRole('heading', { level: 3, name: UNLISTED_ENTRY.title }).closest('article');
    await expect(emma?.contains(marks[0] ?? null)).toBe(true);
  }} />

<Story
  name="Scrolling on"
  args={{
    entries: samplePage(1).entries,
    total: 12,
    pages: 3,
    query: 'q=dice',
    loadPage: fn((page: number) => Promise.resolve(samplePage(page))),
  }}
  play={async ({ canvas, canvasElement, args }) => {
    // As its end comes into sight, the next page is added, and so on to the last, when there is no more to ask for.
    const scroller = canvasElement.querySelector('[data-testid="scroller"]');
    if (!(scroller instanceof HTMLElement)) throw new Error('No scroller');
    const titles = () => canvas.getAllByRole('heading', { level: 3 }).length;
    await expect(titles()).toBe(4);
    scroller.scrollTop = scroller.scrollHeight;
    await waitFor(() => expect(titles()).toBe(8));
    scroller.scrollTop = scroller.scrollHeight;
    await waitFor(() => expect(titles()).toBe(12));
    await expect(args.loadPage).toHaveBeenCalledWith(2);
    await expect(args.loadPage).toHaveBeenCalledWith(3);
    await expect(canvas.queryByRole('link', { name: 'More packages' })).toBeNull();
  }}>
  {#snippet template(args)}
    <div data-testid="scroller" style:height="300px" style:overflow="auto">
      <PackageList {...args} />
    </div>
  {/snippet}
</Story>

<Story
  name="More from the keyboard"
  args={{
    entries: samplePage(1, 2).entries,
    total: 8,
    pages: 2,
    loadPage: fn((page: number) => Promise.resolve(samplePage(page, 2))),
  }}
  play={async ({ canvas, args }) => {
    // Out of sight at the foot of the list, its link adds the next page where it is, as scrolling to it would.
    const link = canvas.getByRole('link', { name: 'More packages' });
    await expect(link).toHaveAttribute('href', '/?page=2');
    await expect(args.loadPage).not.toHaveBeenCalled();
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await waitFor(() => expect(canvas.getAllByRole('heading', { level: 3 })).toHaveLength(8));
    await expect(args.loadPage).toHaveBeenCalledTimes(1);
    await expect(canvas.queryByRole('navigation', { name: 'Pages' })).toBeNull();
  }}>
  {#snippet template(args)}
    <div style:height="200px" style:overflow="auto"><PackageList {...args} /></div>
  {/snippet}
</Story>

<Story
  name="Failing to scroll on, then tried again"
  args={{ entries: samplePage(1, 2).entries, total: 8, pages: 2, loadPage: failingOnce() }}
  play={async ({ canvas }) => {
    // Its end in sight, the next page is asked for at once: failing, it says so, and asks no more until told to.
    await expect(await canvas.findByRole('alert')).toHaveTextContent('More packages could not be loaded.');
    await userEvent.click(canvas.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(canvas.getAllByRole('heading', { level: 3 })).toHaveLength(8));
  }} />

<Story
  name="Page by page"
  args={{ page: 2, pages: 3, query: 'q=dice&tag=dice' }}
  play={async ({ canvas }) => {
    // Without a way to ask for pages, as without JavaScript, its links go from page to page, keeping the search.
    await expect(canvas.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '/?q=dice&tag=dice');
    await expect(canvas.getByRole('link', { name: 'More packages' })).toHaveAttribute(
      'href',
      '/?q=dice&tag=dice&page=3',
    );
    // Followed, it goes there, as a link does.
    const link = canvas.getByRole('link', { name: 'More packages' });
    let prevented: boolean | undefined;
    link.addEventListener('click', event => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    });
    link.click();
    await expect(prevented).toBe(false);
  }} />

<Story
  name="The last page"
  args={{ page: 2, pages: 2 }}
  play={async ({ canvas }) => {
    // The first page's address is the home page's own; there is no more.
    await expect(canvas.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '/');
    await expect(canvas.queryByRole('link', { name: 'More packages' })).toBeNull();
  }} />

<Story
  name="None found"
  args={{ entries: [], total: 0 }}
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('0 found');
    await expect(canvas.getByText('No package meets the search and filters.')).toBeVisible();
    await expect(canvas.getByRole('link', { name: 'Clear all' })).toHaveAttribute('href', '/');
  }} />
