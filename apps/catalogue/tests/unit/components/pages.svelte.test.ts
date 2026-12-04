import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import { userEvent } from '@testing-library/user-event';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';

import manifest from '../../../package.json';
import { NO_FILTERS } from '../../../src/lib/browse.js';
import { hypotheticalSetup } from '../../../src/lib/projects.js';
import type { DeletedFilter, SavedFilter } from '../../../src/lib/browse.js';
import type { Plan, Project } from '../../../src/lib/projects.js';
import type { SignedIn } from '../../../src/lib/server/signed-in.js';
import { ENDPOINTS } from '../../../src/lib/endpoints.js';
import Error from '../../../src/routes/+error.svelte';
import Layout from '../../../src/routes/+layout.svelte';
import Developers from '../../../src/routes/developers/+page.svelte';
import Home from '../support/Home.svelte';
import { inLocale } from '../support/locale.js';
import { messagesOf } from '../support/messages.js';

const state = vi.hoisted(() => {
  const route: { id: string | null } = { id: '/developers' };
  return { page: { status: 404, url: new URL('https://catalogue.example.org/'), route } };
});
vi.mock('$app/state', () => state);
const navigation = vi.hoisted(() => ({
  goto: vi.fn(() => Promise.resolve()),
  invalidate: vi.fn(() => Promise.resolve()),
}));
vi.mock('$app/navigation', () => navigation);

const en = messagesOf('en');
const es = messagesOf('es');
const SITE = 'https://accounts.example.org';
const USER: SignedIn = { name: 'Ulenar', admin: false, impersonated: false, subscription: 'active' };

describe('the home page', () => {
  const DICE = {
    type: 'module',
    id: 'dice-so-nice',
    title: 'Dice So Nice!',
    author: 'JDW',
    summary: null,
    tags: ['dice'],
    premium: false,
    listed: true,
    stars: 12,
    versions: ['5.2.1', '5.0.4'],
  } as const;
  const homeData = (
    signedIn: SignedIn | null = null,
    savedFilters: SavedFilter[] = [],
    deletedFilters: DeletedFilter[] = [],
    projects: Project[] = [],
  ) => ({
    signedIn,
    savedFilters: signedIn === null ? null : savedFilters,
    deletedFilters: signedIn === null ? null : deletedFilters,
    projects: signedIn === null ? null : projects,
    deletedProjects: signedIn === null ? null : [],
    deletedHypotheticals: signedIn === null ? null : [],
    coreVersions: signedIn === null ? null : ['14.360', '13.351'],
    favourites: signedIn === null ? null : [],
    accountsSite: SITE,
    filters: { ...NO_FILTERS, query: 'dice' },
    options: { generations: [13], systems: [], tags: [{ id: 'dice', count: 1 }] },
    results: {
      entries: [DICE, { ...DICE, id: 'unversioned', title: 'Unversioned', versions: [] }],
      total: 26,
      page: 1,
      pages: 2,
      starred: signedIn === null ? null : ['module:dice-so-nice'],
    },
  });
  const home = (
    signedIn: SignedIn | null = null,
    savedFilters: SavedFilter[] = [],
    deletedFilters: DeletedFilter[] = [],
    projects: Project[] = [],
  ) => render(Home, { data: homeData(signedIn, savedFilters, deletedFilters, projects) });

  it('is the catalogue, browsed: its search and filters in the drawer, and the packages they find', () => {
    home();
    expect(screen.getByRole('heading', { level: 1, name: en.site_title })).toBeInTheDocument();
    // Narrow, as a test's page is, the drawer starts closed over the content.
    const drawer = screen.getByLabelText(en.browse_drawer_label, { selector: 'aside' });
    expect(drawer).toHaveAttribute('id', 'browse-drawer');
    expect(within(drawer).getByRole('searchbox', { name: en.browse_search, hidden: true })).toHaveValue('dice');
    const list = screen.getByRole('region', { name: en.browse_list_heading });
    expect(within(list).getByRole('button', { name: 'Dice So Nice!' })).toBeInTheDocument();
    // The next page keeps the search.
    expect(within(list).getByRole('link', { name: en.browse_more })).toHaveAttribute('href', '/?q=dice&page=2');
  });

  it('tells a visitor what signing in gives, signing them in for the free month, and not a user signed in', () => {
    state.page.url = new URL('https://catalogue.example.org/?q=dice');
    const { unmount } = home();
    const banner = screen.getByRole('region', { name: en.sign_in_banner_heading });
    const back = encodeURIComponent('https://catalogue.example.org/?q=dice');
    expect(within(banner).getByRole('link', { name: en.sign_in_banner_claim })).toHaveAttribute(
      'href',
      `${SITE}/?next=${encodeURIComponent(`/subscription?next=${back}&from=catalogue`)}`,
    );
    unmount();
    state.page.url = new URL('https://catalogue.example.org/');
    home(USER);
    expect(screen.queryByRole('region', { name: en.sign_in_banner_heading })).not.toBeInTheDocument();
  });

  it("asks the catalogue for a release's details as its entry is opened", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(
        Response.json({
          version: '5.2.1',
          compatibility: { minimum: '13', verified: null, maximum: null },
          systems: [],
          requires: [],
          manifest: 'https://example.com/module.json',
          download: null,
          notes: null,
          url: null,
          declared: false,
          crawling: true,
        }),
      ),
    );
    vi.stubGlobal('fetch', fetch);
    home();
    await userEvent.click(screen.getByRole('button', { name: 'Dice So Nice!' }));
    expect(await screen.findByText('13 or later')).toBeInTheDocument();
    // While the catalogue crawls it, the details say so.
    expect(screen.getByText(en.details_crawling)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: en.details_manifest })).toBeInTheDocument();
    // An entry with no version that meets the filters asks for nothing.
    await userEvent.click(screen.getByRole('button', { name: 'Unversioned' }));
    expect(screen.getByText(en.browse_no_version)).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/browse/details?type=module&id=dice-so-nice&version=5.2.1');
    vi.unstubAllGlobals();
  });

  // Regression: Apply with the filters as they were went to the page already shown, which SvelteKit took as no change,
  // so a package starred since was not ordered by its stars.
  it('searches again when the filters are applied, even as they are', () => {
    navigation.goto.mockClear();
    home();
    // In the drawer, closed over the content in a page as narrow as a test's: pressed as it is.
    const apply = screen.getAllByRole('button', { name: en.browse_apply, hidden: true })[0];
    if (apply === undefined) throw new globalThis.Error('No Apply');
    apply.click();
    apply.click();
    expect(navigation.goto).toHaveBeenCalledTimes(2);
    expect(navigation.goto).toHaveBeenLastCalledWith('/?q=dice', { refreshAll: true });
  });

  describe("a subscriber's favourites", () => {
    const DND = { type: 'system', id: 'dnd5e', title: 'Dungeons & Dragons Fifth Edition' } as const;
    const withFavourites = () => render(Home, { data: { ...homeData(USER), favourites: [DND] } });
    const heart = () => {
      const found = screen.getAllByRole('button', { name: en.favourite_toggle.replace('{title}', 'Dice So Nice!') })[0];
      if (found === undefined) throw new globalThis.Error('No heart');
      return found;
    };
    const listed = (title: string) => screen.queryByRole('treeitem', { name: new RegExp(`^${title}`), hidden: true });
    /** Chooses an entry of a node's menu, from the keyboard. */
    async function choose(name: string, choice: string): Promise<void> {
      screen.getByRole('treeitem', { name: new RegExp(`^${name}`), hidden: true }).focus();
      await userEvent.keyboard('{Shift>}{F10}{/Shift}');
      await userEvent.click(await screen.findByRole('menuitem', { name: choice, hidden: true }));
    }

    it('are kept as their hearts are pressed, at once, in the list and their own part of the catalogue', async () => {
      const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(Response.json({ favourite: true })));
      vi.stubGlobal('fetch', fetch);
      withFavourites();
      expect(listed('Dungeons & Dragons Fifth Edition')).toBeInTheDocument();
      expect(heart()).toHaveAttribute('aria-pressed', 'false');
      heart().click();
      await waitFor(() => {
        expect(heart()).toHaveAttribute('aria-pressed', 'true');
      });
      expect(listed('Dice So Nice!')).toBeInTheDocument();
      expect(fetch).toHaveBeenCalledWith('/favourites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'module', id: 'dice-so-nice', favourite: true }),
      });
      // Refused, as it was, and the list says so.
      fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
      heart().click();
      expect(await screen.findByText(en.favourite_failed)).toBeInTheDocument();
      expect(heart()).toHaveAttribute('aria-pressed', 'true');
      expect(listed('Dice So Nice!')).toBeInTheDocument();
      vi.unstubAllGlobals();
    });

    it('are shown, searched for, and taken back from their own part of the catalogue, saying so', async () => {
      const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(Response.json({ favourite: false })));
      vi.stubGlobal('fetch', fetch);
      navigation.goto.mockClear();
      withFavourites();
      const dnd = listed('Dungeons & Dragons Fifth Edition');
      if (dnd === null) throw new globalThis.Error('No favourite');
      await choose('Dungeons & Dragons Fifth Edition', en.favourite_show);
      expect(navigation.goto).toHaveBeenLastCalledWith('/?q=dnd5e&type=system', { refreshAll: true });
      await choose('Dungeons & Dragons Fifth Edition', en.favourite_remove);
      expect(await screen.findByText(en.favourite_removed.replace('{name}', DND.title))).toBeInTheDocument();
      expect(listed('Dungeons & Dragons Fifth Edition')).not.toBeInTheDocument();
      // Refused, it says so.
      fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
      cleanup();
      withFavourites();
      await choose('Dungeons & Dragons Fifth Edition', en.favourite_remove);
      expect(await screen.findByText(en.favourite_failed)).toBeInTheDocument();
      expect(listed('Dungeons & Dragons Fifth Edition')).toBeInTheDocument();
      vi.unstubAllGlobals();
    });
  });

  it('gives a package the star of the user signed in, through the catalogue, or says it could not', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(Response.json({ stars: 11, starred: false })));
    vi.stubGlobal('fetch', fetch);
    home(USER);
    // Theirs, as the page said: taken back, it is as the catalogue answers.
    const dice = screen.getAllByRole('button', { name: /^Star Dice So Nice!/ })[0];
    if (dice === undefined) throw new globalThis.Error('No star');
    expect(dice).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(dice);
    expect(fetch).toHaveBeenCalledWith('/stars', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'module', id: 'dice-so-nice', starred: false }),
    });
    await waitFor(() => {
      expect(dice).toHaveAttribute('aria-pressed', 'false');
    });
    expect(dice).toHaveTextContent('11');
    // Refused, it is as it was.
    fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await userEvent.click(dice);
    expect(await screen.findByText(en.stars_failed)).toBeInTheDocument();
    expect(dice).toHaveAttribute('aria-pressed', 'false');
    vi.unstubAllGlobals();
  });

  it('adds the next page of the search, from the catalogue, as the list scrolls on, saying when it could not', async () => {
    let answer: (response: Response) => void = () => undefined;
    const fetch = vi.fn<typeof globalThis.fetch>(
      () =>
        new Promise(resolve => {
          answer = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetch);
    home();
    await userEvent.click(screen.getByRole('link', { name: en.browse_more }));
    expect(fetch).toHaveBeenCalledWith('/browse/results?q=dice&page=2');
    expect(await screen.findByText(en.browse_loading_more)).toBeInTheDocument();
    answer(
      Response.json({ entries: [{ ...DICE, id: 'more-dice', title: 'More dice' }], total: 26, page: 2, pages: 2 }),
    );
    expect(await screen.findByRole('button', { name: 'More dice' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: en.browse_more })).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('says when the next page could not be had', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(null, { status: 500 }))),
    );
    home();
    await userEvent.click(screen.getByRole('link', { name: en.browse_more }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.browse_more_failed);
    vi.unstubAllGlobals();
  });

  describe('for someone signed in', () => {
    const SAVED: SavedFilter[] = [
      { id: 1, name: 'Saved Filter 1', query: 'q=dice' },
      { id: 2, name: 'Everything', query: '' },
    ];

    /**
     * Chooses an entry of a saved filter's menu, from the keyboard.
     * @param name - The filter's name
     * @param choice - The entry
     */
    async function choose(name: string, choice: string): Promise<void> {
      screen.getByRole('treeitem', { name: new RegExp(`^${name}`), hidden: true }).focus();
      await userEvent.keyboard('{Shift>}{F10}{/Shift}');
      await userEvent.click(await screen.findByRole('menuitem', { name: choice, hidden: true }));
    }

    it('has their own part of the catalogue above the filters, and saves what is entered there', async () => {
      const fetch = vi.fn<typeof globalThis.fetch>(() =>
        Promise.resolve(Response.json({ id: 3, name: 'Saved Filter 2', query: 'q=dice' }, { status: 201 })),
      );
      vi.stubGlobal('fetch', fetch);
      navigation.invalidate.mockClear();
      home(USER, SAVED);
      expect(screen.getByRole('tree', { name: en.your_panel_label, hidden: true })).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: en.sign_in_banner_heading })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: en.browse_save, hidden: true }));
      expect(fetch).toHaveBeenCalledWith('/saved-filters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'q=dice' }),
      });
      expect(await screen.findByText(en.saved_filter_saved.replace('{name}', 'Saved Filter 2'))).toBeInTheDocument();
      expect(navigation.invalidate).toHaveBeenCalledWith('catalogue:saved-filters');
      vi.unstubAllGlobals();
    });

    it('applies a saved filter, as the filters’ own Apply does, renames it, and deletes it, undoably', async () => {
      const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(null, { status: 204 })));
      vi.stubGlobal('fetch', fetch);
      home(USER, SAVED);
      await choose('Saved Filter 1', en.saved_filter_apply);
      expect(navigation.goto).toHaveBeenCalledWith('/?q=dice', { refreshAll: true });
      await choose('Everything', en.saved_filter_apply);
      expect(navigation.goto).toHaveBeenLastCalledWith('/', { refreshAll: true });
      await choose('Saved Filter 1', en.saved_filter_rename);
      await userEvent.keyboard('Dice{Enter}');
      expect(fetch).toHaveBeenLastCalledWith('/saved-filters/1', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Dice' }),
      });
      await choose('Everything', en.saved_filter_delete);
      expect(fetch).toHaveBeenLastCalledWith('/saved-filters/2', { method: 'DELETE' });
      expect(await screen.findByText(en.saved_filter_deleted.replace('{name}', 'Everything'))).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: en.saved_filter_undo }));
      expect(fetch).toHaveBeenLastCalledWith('/saved-filters/2/restore', { method: 'POST' });
      vi.unstubAllGlobals();
    });

    it('offers the filters deleted in the last day, and restores the one chosen', async () => {
      const deletedOne = { id: 5, name: 'Old dice', query: 'q=dice', deletedAt: '2026-11-29T20:00:00.000Z' };
      const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(null, { status: 204 })));
      vi.stubGlobal('fetch', fetch);
      home(USER, SAVED, [deletedOne]);
      await choose('Saved filters', en.saved_filters_restore);
      const restore = await screen.findByRole('button', {
        name: en.restore_button_label.replace('{name}', 'Old dice'),
        hidden: true,
      });
      await userEvent.click(restore);
      expect(fetch).toHaveBeenLastCalledWith('/saved-filters/5/restore', { method: 'POST' });
      expect(await screen.findByText(en.saved_filter_restored.replace('{name}', 'Old dice'))).toBeInTheDocument();
      vi.unstubAllGlobals();
    });

    it('offers nothing to restore while no filter was deleted in the last day', async () => {
      home(USER, SAVED);
      screen.getByRole('treeitem', { name: /^Saved filters/, hidden: true }).focus();
      await userEvent.keyboard('{Shift>}{F10}{/Shift}');
      expect(await screen.findByRole('menuitem', { name: en.saved_filters_restore, hidden: true })).toBeDisabled();
      await userEvent.keyboard('{Escape}');
      // No dialog opened.
      for (const dialog of screen.getAllByRole('dialog', { hidden: true })) expect(dialog).not.toHaveAttribute('open');
    });

    describe('with projects', () => {
      const BASE = { core: '13.351', system: { id: 'dnd5e', version: '5.2.4' }, modules: [] };
      const PROJECT: Project = {
        id: 1,
        name: 'Saturday table',
        base: BASE,
        hypotheticals: [{ id: 11, name: 'Up to 14', setup: { ...BASE, core: '14.360' }, plan: null }],
      };

      /** A fetch that answers each request as the catalogue would, by its method and path. */
      function catalogue() {
        return vi.fn<typeof globalThis.fetch>((url, init) => {
          const path = url instanceof Request ? url.url : url.toString();
          if (path.startsWith('/browse/requires'))
            return Promise.resolve(Response.json([{ id: 'lib-wrapper', title: 'libWrapper', version: '1.12.0' }]));
          if (path.startsWith('/browse/versions'))
            return Promise.resolve(Response.json({ title: 'D&D', versions: ['5.2.4'] }));
          if (path === '/projects' && init?.method === 'POST')
            return Promise.resolve(Response.json(PROJECT, { status: 201 }));
          if (path === '/hypotheticals/11/plan' && init?.method === 'POST')
            return Promise.resolve(
              Response.json({
                plannedAt: '2026-11-30T12:00:00.000Z',
                base: PROJECT.base,
                setup: PROJECT.base,
                outcome: { kind: 'pending', packages: [] },
              }),
            );
          if (path === '/projects/1/hypotheticals')
            return Promise.resolve(Response.json(PROJECT.hypotheticals[0], { status: 201 }));
          return Promise.resolve(new Response(null, { status: 204 }));
        });
      }

      const workspace = () => screen.getByRole('region', { name: /^Saturday table/, hidden: true });

      it('opens a project, keeps its base changed, and adds packages to it from the list', async () => {
        const fetch = catalogue();
        vi.stubGlobal('fetch', fetch);
        home(USER, SAVED, [], [PROJECT]);
        await choose('Saturday table', en.project_open);
        expect(workspace()).toHaveTextContent('Saturday table · Base');
        // Changed in the panel itself.
        await userEvent.selectOptions(
          within(workspace()).getByRole('combobox', { name: en.setup_core, hidden: true }),
          '14.360',
        );
        // A module from the list, at the version chosen.
        await userEvent.click(
          screen.getByRole('button', { name: /^Add to project.*Dice So Nice! 5\.2\.1/, hidden: true }),
        );
        expect(
          await screen.findByText(
            en.project_added_with
              .replace('{title}', 'Dice So Nice!')
              .replace('{name}', 'Saturday table')
              .replace('{count}', '1'),
          ),
        ).toBeInTheDocument();
        // What it needs, taken in with it, shown apart.
        expect(within(workspace()).getByText(`(${en.setup_module_needed})`)).toBeInTheDocument();
        await userEvent.click(within(workspace()).getByRole('button', { name: en.project_save, hidden: true }));
        expect(fetch).toHaveBeenLastCalledWith('/projects/1', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            base: {
              ...BASE,
              core: '14.360',
              modules: [
                { id: 'dice-so-nice', version: '5.2.1' },
                { id: 'lib-wrapper', version: '1.12.0' },
              ],
            },
          }),
        });
        expect(await screen.findByText(en.project_saved.replace('{name}', 'Saturday table'))).toBeInTheDocument();
        await userEvent.click(within(workspace()).getByRole('button', { name: en.project_close, hidden: true }));
        expect(screen.queryByRole('region', { name: /^Saturday table/, hidden: true })).not.toBeInTheDocument();
        vi.unstubAllGlobals();
      });

      it('plans a hypothetical, shows its plan and what it changes, and resets it', async () => {
        const fetch = catalogue();
        vi.stubGlobal('fetch', fetch);
        const setup = hypotheticalSetup(BASE, { ...BASE, core: '14.360', pinned: ['core'] });
        const plan: Plan = {
          plannedAt: '2026-11-30T12:00:00.000Z',
          base: BASE,
          setup,
          outcome: {
            kind: 'ready',
            steps: [
              { key: 'core', title: 'Foundry VTT', base: '13.351', planned: '14.360', why: 'pinned', manifest: null },
            ],
            versions: { core: '14.360', system: '5.2.5' },
          },
        };
        home(USER, SAVED, [], [{ ...PROJECT, hypotheticals: [{ id: 11, name: 'Up to 14', setup, plan }] }]);
        await choose('Up to 14', en.project_open);
        const panel = within(workspace());
        expect(panel.getByRole('table', { name: en.plan_caption, hidden: true })).toBeInTheDocument();
        // The game system, not pinned, at the version planned, apart.
        expect(panel.getByRole('combobox', { name: /^Version of/, hidden: true })).toHaveValue('5.2.5');
        await userEvent.click(panel.getByRole('button', { name: en.plan_again, hidden: true }));
        expect(fetch).toHaveBeenCalledWith('/hypotheticals/11/plan', { method: 'POST' });
        await userEvent.click(panel.getByRole('button', { name: en.plan_reset_button, hidden: true }));
        expect(fetch).toHaveBeenLastCalledWith('/hypotheticals/11/plan', { method: 'DELETE' });
        vi.unstubAllGlobals();
      });

      it('makes projects and hypotheticals, opening them, and keeps a hypothetical changed', async () => {
        const fetch = catalogue();
        vi.stubGlobal('fetch', fetch);
        home(USER, SAVED, [], [PROJECT]);
        await choose('Projects', en.projects_new);
        expect(fetch).toHaveBeenCalledWith('/projects', { method: 'POST' });
        expect(await screen.findByRole('region', { name: /^Saturday table/, hidden: true })).toHaveTextContent(
          '· Base',
        );
        await choose('Saturday table', en.project_new_hypothetical);
        expect(fetch).toHaveBeenCalledWith('/projects/1/hypotheticals', { method: 'POST' });
        await waitFor(() => {
          expect(workspace()).toHaveTextContent('Saturday table · Up to 14');
        });
        // A hypothetical's version changed is pinned; a module from the list is added to it, and kept.
        await userEvent.selectOptions(
          within(workspace()).getByRole('combobox', { name: en.setup_core, hidden: true }),
          '14.360',
        );
        await userEvent.click(screen.getByRole('button', { name: /^Add to hypothetical.*Dice/, hidden: true }));
        await userEvent.click(within(workspace()).getByRole('button', { name: en.project_save, hidden: true }));
        expect(fetch).toHaveBeenLastCalledWith('/hypotheticals/11', expect.objectContaining({ method: 'PATCH' }));
        const [, kept] = fetch.mock.lastCall ?? [];
        expect(JSON.parse(typeof kept?.body === 'string' ? kept.body : '{}')).toMatchObject({
          setup: { core: '14.360', pinned: ['core', 'module:dice-so-nice'] },
        });
        vi.unstubAllGlobals();
      });

      it('renames, deletes and restores projects and their hypotheticals', async () => {
        const fetch = catalogue();
        vi.stubGlobal('fetch', fetch);
        home(USER, SAVED, [], [PROJECT]);
        await choose('Up to 14', en.project_open);
        await choose('Up to 14', en.project_rename);
        await userEvent.keyboard('Up to 14, soon{Enter}');
        expect(fetch).toHaveBeenLastCalledWith('/hypotheticals/11', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Up to 14, soon' }),
        });
        await choose('Saturday table', en.project_rename);
        await userEvent.keyboard('Table{Enter}');
        expect(fetch).toHaveBeenLastCalledWith('/projects/1', expect.objectContaining({ method: 'PATCH' }));
        // Deleting what is open closes it, and offers to undo it.
        await choose('Up to 14', en.project_delete);
        expect(fetch).toHaveBeenLastCalledWith('/hypotheticals/11', { method: 'DELETE' });
        await userEvent.click(await screen.findByRole('button', { name: en.saved_filter_undo }));
        expect(fetch).toHaveBeenLastCalledWith('/hypotheticals/11/restore', { method: 'POST' });
        await choose('Saturday table', en.project_delete);
        expect(fetch).toHaveBeenLastCalledWith('/projects/1', { method: 'DELETE' });
        await userEvent.click(await screen.findByRole('button', { name: en.saved_filter_undo }));
        expect(fetch).toHaveBeenLastCalledWith('/projects/1/restore', { method: 'POST' });
        vi.unstubAllGlobals();
      });

      it('restores a project deleted in the last day, from the dialog', async () => {
        const fetch = catalogue();
        vi.stubGlobal('fetch', fetch);
        render(Home, {
          data: {
            ...homeData(USER),
            projects: [],
            deletedProjects: [{ id: 4, name: 'Old table', deletedAt: '2026-11-29T20:00:00.000Z' }],
          },
        });
        await choose('Projects', en.projects_restore);
        await userEvent.click(
          await screen.findByRole('button', {
            name: en.restore_button_label.replace('{name}', 'Old table'),
            hidden: true,
          }),
        );
        expect(fetch).toHaveBeenLastCalledWith('/projects/4/restore', { method: 'POST' });
        expect(await screen.findByText(en.project_restored.replace('{name}', 'Old table'))).toBeInTheDocument();
        vi.unstubAllGlobals();
      });

      it('restores a hypothetical deleted in the last day, from its project’s dialog', async () => {
        const fetch = catalogue();
        vi.stubGlobal('fetch', fetch);
        render(Home, {
          data: {
            ...homeData(USER, SAVED, [], [PROJECT]),
            deletedHypotheticals: [
              { id: 12, name: 'Up to 15', deletedAt: '2026-11-29T20:00:00.000Z', projectId: 1 },
              { id: 13, name: 'Another’s', deletedAt: '2026-11-29T20:00:00.000Z', projectId: 2 },
            ],
          },
        });
        await choose('Saturday table', en.project_restore_hypothetical);
        // Only this project's are offered.
        expect(
          screen.queryByRole('button', { name: en.restore_button_label.replace('{name}', 'Another’s'), hidden: true }),
        ).not.toBeInTheDocument();
        await userEvent.click(
          await screen.findByRole('button', {
            name: en.restore_button_label.replace('{name}', 'Up to 15'),
            hidden: true,
          }),
        );
        expect(fetch).toHaveBeenLastCalledWith('/hypotheticals/12/restore', { method: 'POST' });
        expect(await screen.findByText(en.project_restored.replace('{name}', 'Up to 15'))).toBeInTheDocument();
        vi.unstubAllGlobals();
      });

      it('shows a lapsed subscriber’s projects, read-only, adding nothing to them', async () => {
        vi.stubGlobal('fetch', catalogue());
        home({ ...USER, subscription: 'lapsed' }, SAVED, [], [PROJECT]);
        await choose('Saturday table', en.project_open);
        expect(within(workspace()).getByText(en.project_readonly)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Add to project/, hidden: true })).not.toBeInTheDocument();
        vi.unstubAllGlobals();
      });

      it('says when that could not be done', async () => {
        vi.stubGlobal(
          'fetch',
          vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(null, { status: 500 }))),
        );
        home(USER, SAVED, [], [PROJECT]);
        await choose('Projects', en.projects_new);
        expect(await screen.findByText(en.saved_filter_failed)).toBeInTheDocument();
        vi.unstubAllGlobals();
      });
    });

    it('tells someone whose subscription lapsed that their projects are read-only, with the way to renew', () => {
      state.page.url = new URL('https://catalogue.example.org/?q=dice');
      home({ ...USER, subscription: 'lapsed' }, SAVED);
      expect(screen.getByText(en.projects_lapsed)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: en.projects_renew_link, hidden: true })).toHaveAttribute(
        'href',
        `${SITE}/subscription?next=${encodeURIComponent('https://catalogue.example.org/?q=dice')}&from=catalogue`,
      );
      state.page.url = new URL('https://catalogue.example.org/');
    });

    it('says when that could not be done', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(null, { status: 500 }))),
      );
      home(USER, SAVED);
      await choose('Everything', en.saved_filter_delete);
      expect(await screen.findByText(en.saved_filter_failed)).toBeInTheDocument();
      vi.unstubAllGlobals();
    });
  });

  it('says when the details could not be had', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(null, { status: 404 }))),
    );
    home();
    await userEvent.click(screen.getByRole('button', { name: 'Dice So Nice!' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.browse_load_failed);
    vi.unstubAllGlobals();
  });
});

describe('the API page', () => {
  it('introduces the catalogue and lists every endpoint', () => {
    render(Developers);
    expect(screen.getByRole('heading', { level: 1, name: en.developers_heading })).toBeInTheDocument();
    expect(screen.getByText(en.home_lede)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(ENDPOINTS.length);
    expect(screen.getByText(en.endpoint_lookup_summary)).toBeInTheDocument();
  });

  it('is in Spanish for a Spanish visitor', () => {
    inLocale('es');
    render(Developers);
    expect(screen.getByRole('heading', { level: 1, name: es.developers_heading })).toBeInTheDocument();
    expect(screen.getByText(es.endpoint_status_summary)).toBeInTheDocument();
  });
});

describe('the layout', () => {
  const children = createRawSnippet(() => ({ render: () => '<p>Page content</p>' }));
  const layout = (signedIn: typeof USER | null) =>
    render(Layout, { children, params: {}, data: { signedIn, accountsSite: SITE } });

  it('renders the page in its main landmark, with a language picker and no notice in English', () => {
    layout(null);
    expect(screen.getByRole('main')).toHaveTextContent('Page content');
    expect(screen.getByRole('link', { name: en.home_link })).toHaveAttribute('href', '/');
    expect(screen.getByRole('combobox', { name: en.language_label })).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('offers a visitor to sign in or register, at the accounts, which send them back here', () => {
    layout(null);
    const bar = screen.getByRole('navigation', { name: en.workspace_label });
    const signIn = screen.getByRole('link', { name: en.sign_in_register });
    expect(signIn).toHaveAttribute('href', `${SITE}/?next=${encodeURIComponent('https://catalogue.example.org/')}`);
    expect(bar.lastElementChild).toBe(signIn);
  });

  it("links the Terms and what is stored, the accounts', at the foot of every page, with the way back here", () => {
    layout(null);
    const foot = screen.getByRole('contentinfo');
    const back = `?next=${encodeURIComponent('https://catalogue.example.org/')}&from=catalogue`;
    expect(within(foot).getByRole('link', { name: en.terms_link })).toHaveAttribute('href', `${SITE}/terms${back}`);
    expect(within(foot).getByRole('link', { name: en.privacy_link })).toHaveAttribute('href', `${SITE}/privacy${back}`);
  });

  it("puts the home page's drawer's toggle at the bar's start, there only", async () => {
    state.page.route.id = '/';
    const { unmount } = layout(null);
    const toggle = screen.getByRole('button', { name: en.browse_drawer_label });
    expect(toggle).toHaveAttribute('aria-controls', 'browse-drawer');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('navigation', { name: en.workspace_label }).firstElementChild).toContainElement(toggle);
    unmount();
    state.page.route.id = '/developers';
    layout(null);
    expect(screen.queryByRole('button', { name: en.browse_drawer_label })).not.toBeInTheDocument();
  });

  it("links the API, for developers, at the foot of every page, with the catalogue's version", () => {
    layout(null);
    const foot = screen.getByRole('contentinfo');
    expect(within(foot).getByRole('link', { name: en.developers_link })).toHaveAttribute('href', '/developers');
    expect(within(foot).getByText(`v${manifest.version}`)).toBeInTheDocument();
    expect(within(foot).getByText(en.footer_version.replace('{version}', manifest.version))).toBeInTheDocument();
  });

  it('says a machine translated page was translated by machine', () => {
    inLocale('es');
    layout(null);
    expect(screen.getByRole('note')).toHaveTextContent(es.machine_translation_notice);
  });

  it("puts the profile menu in the bar once signed in: the accounts' pages, and signing out here", () => {
    layout(USER);
    const bar = screen.getByRole('navigation', { name: en.workspace_label });
    const profile = screen.getByLabelText(en.profile_button_label.replace('{name}', 'Ulenar'));
    expect(profile).toHaveAccessibleName(en.profile_button_label.replace('{name}', 'Ulenar'));
    expect(bar.lastElementChild).toBe(profile.closest('details'));
    const link = (name: string) => screen.getByRole('link', { name, hidden: true });
    // The accounts' pages, with the way back to this one; not the admin pages, gone to on purpose.
    const back = `?next=${encodeURIComponent('https://catalogue.example.org/')}&from=catalogue`;
    expect(link(en.profile_link)).toHaveAttribute('href', `${SITE}/profile${back}`);
    expect(link(en.subscription_link)).toHaveAttribute('href', `${SITE}/subscription${back}`);
    expect(screen.queryByRole('link', { name: en.admin_link, hidden: true })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: en.admin_packages_link, hidden: true })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.sign_out, hidden: true }).closest('form')).toHaveAttribute(
      'action',
      '/sign-out',
    );
    expect(screen.queryByRole('link', { name: en.sign_in_register })).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('links the admin pages for an admin, and says whom an admin views the site as, stopped at the accounts', () => {
    layout({ ...USER, admin: true, impersonated: true });
    expect(screen.getByRole('link', { name: en.admin_link, hidden: true })).toHaveAttribute('href', `${SITE}/admin`);
    // The catalogue's own admin page, here.
    expect(screen.getByRole('link', { name: en.admin_packages_link, hidden: true })).toHaveAttribute(
      'href',
      '/admin/packages',
    );
    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent(en.impersonation_banner.replace('{name}', 'Ulenar'));
    expect(screen.getByRole('link', { name: en.impersonation_stop_at_accounts })).toHaveAttribute('href', SITE);
  });
});

describe('the error page', () => {
  it('says there is no page for a 404, and apologises for anything else', () => {
    state.page.status = 404;
    render(Error);
    expect(screen.getByText(en.error_not_found)).toBeInTheDocument();
    state.page.status = 500;
    render(Error);
    expect(screen.getByText(en.error_other)).toBeInTheDocument();
  });
});
