<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent, waitFor } from 'storybook/test';

  import { loadSample, sampleDetails, sample } from '../../../../tests/support/browse-samples.js';
  import PackageEntry from './PackageEntry.svelte';

  import type { BrowseEntry } from '#lib/browse.js';

  const dice = sample('dice-so-nice');
  const tokenBar = sample('monks-tokenbar');

  /**
   * A package in the catalogue's list. Its title opens and closes its details; its versions that meet the filters are
   * offered newest first, and choosing one shows that release's details, asked for as they are first needed.
   */
  /** Told of each package added to a project. */
  const added = fn();

  const { Story } = defineMeta({
    title: 'Browse/PackageEntry',
    component: PackageEntry,
    tags: ['autodocs'],
    args: { entry: dice, loadDetails: fn(loadSample()) },
  });

  /** A loader whose package is crawled until it has been asked `times` times. */
  function crawledFor(times: number) {
    let calls = 0;
    return (entry: BrowseEntry, version: string) =>
      Promise.resolve({ ...sampleDetails(entry, version), crawling: ++calls < times });
  }

  /** A loader that fails the first time it is asked, and answers after. */
  function failingOnce() {
    let calls = 0;
    return (entry: BrowseEntry, version: string) =>
      ++calls === 1 ? Promise.reject(new Error('Unreachable')) : Promise.resolve(sampleDetails(entry, version));
  }
</script>

<Story
  name="Closed"
  play={async ({ canvas, args }) => {
    const toggle = canvas.getByRole('button', { name: 'Dice So Nice!' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(canvas.getByRole('heading', { level: 3 })).toContainElement(toggle);
    await expect(canvas.getByText('dice-so-nice')).toBeVisible();
    await expect(canvas.getByText('Module')).toBeVisible();
    await expect(canvas.getByText('by JDW')).toBeVisible();
    await expect(canvas.getByRole('list', { name: 'Tags' })).toHaveTextContent(/Dice\s*Visuals/);
    // The newest version that meets the filters is chosen; nothing is asked for while it is closed.
    await expect(canvas.getByRole('combobox', { name: 'Version of Dice So Nice!' })).toHaveValue('5.2.1');
    await expect(canvas.queryByRole('region')).toBeNull();
    await expect(args.loadDetails).not.toHaveBeenCalled();
  }} />

<Story
  name="Opened, choosing a version"
  play={async ({ canvas, args }) => {
    const toggle = canvas.getByRole('button', { name: 'Dice So Nice!' });
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    // While they are asked for, it says so; then the newest's details show.
    await expect(canvas.getByRole('status')).toHaveTextContent('Loading the details…');
    const details = await canvas.findByRole('region', { name: 'Dice So Nice! 5.2.1' });
    await expect(toggle).toHaveAttribute('aria-controls', details.id);
    await waitFor(() => expect(details).toHaveTextContent('13 or later, verified on 14.360'));
    // Another version shows its own, and going back asks for nothing more.
    const versions = canvas.getByRole('combobox', { name: 'Version of Dice So Nice!' });
    await userEvent.selectOptions(versions, '5.0.4');
    await waitFor(() => expect(details).toHaveTextContent('12 or later, verified on 13.351'));
    await expect(details).toHaveAccessibleName('Dice So Nice! 5.0.4');
    await userEvent.selectOptions(versions, '5.2.1');
    await expect(details).toHaveTextContent('13 or later, verified on 14.360');
    await expect(args.loadDetails).toHaveBeenCalledTimes(2);
    // Closed, they are hidden.
    await userEvent.click(toggle);
    await expect(details).not.toBeVisible();
  }} />

<Story
  name="Overtaken"
  args={{ loadDetails: fn(loadSample(400)) }}
  play={async ({ canvas }) => {
    // A version chosen while another's details are on their way: the earlier answer is not shown over it.
    await userEvent.click(canvas.getByRole('button', { name: 'Dice So Nice!' }));
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: 'Version of Dice So Nice!' }), '5.0.4');
    const details = await canvas.findByRole('region', { name: 'Dice So Nice! 5.0.4' });
    await waitFor(() => expect(details).toHaveTextContent('12 or later'), { timeout: 2000 });
    await new Promise(resolve => setTimeout(resolve, 500));
    await expect(details).toHaveTextContent('12 or later');
  }} />

<Story
  name="Crawled while open"
  args={{ loadDetails: fn(crawledFor(3)), pollEvery: 50 }}
  play={async ({ canvas, args }) => {
    // While the catalogue crawls it, it says so, and asks again until the details come.
    await userEvent.click(canvas.getByRole('button', { name: 'Dice So Nice!' }));
    await expect(await canvas.findByText('Crawling')).toBeVisible();
    await waitFor(() => expect(canvas.queryByText('Crawling')).toBeNull(), { timeout: 2000 });
    await expect(args.loadDetails).toHaveBeenCalledTimes(3);
    // What it had then is kept: closed and opened again, it asks no more.
    await userEvent.click(canvas.getByRole('button', { name: 'Dice So Nice!' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Dice So Nice!' }));
    await expect(args.loadDetails).toHaveBeenCalledTimes(3);
  }} />

<Story
  name="Closed while crawled"
  args={{ loadDetails: fn(crawledFor(99)), pollEvery: 50 }}
  play={async ({ canvas, args }) => {
    // Closed, it stops asking.
    const toggle = canvas.getByRole('button', { name: 'Dice So Nice!' });
    await userEvent.click(toggle);
    await expect(await canvas.findByText('Crawling')).toBeVisible();
    await userEvent.click(toggle);
    const asked = (args.loadDetails as unknown as ReturnType<typeof fn>).mock.calls.length;
    await new Promise(resolve => setTimeout(resolve, 300));
    await expect(args.loadDetails).toHaveBeenCalledTimes(asked);
  }} />

<Story
  name="Failing, then tried again"
  args={{ loadDetails: failingOnce() }}
  play={async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Dice So Nice!' }));
    await expect(await canvas.findByRole('alert')).toHaveTextContent('The details could not be loaded.');
    await userEvent.click(canvas.getByRole('button', { name: 'Try again' }));
    await expect(await canvas.findByText('13 or later, verified on 14.360')).toBeVisible();
    await expect(canvas.queryByRole('alert')).toBeNull();
  }} />

<Story
  name="Premium, with little said"
  args={{ entry: tokenBar }}
  play={async ({ canvas }) => {
    await expect(canvas.getByText('Premium')).toBeVisible();
    await expect(canvas.queryByText(/^by /)).toBeNull();
    await expect(canvas.getByRole('combobox', { name: "Version of Monk's TokenBar" })).toHaveValue('13.0.2');
  }} />

<Story
  name="No version"
  args={{ entry: { ...dice, versions: [] } }}
  play={async ({ canvas, args }) => {
    await expect(canvas.queryByRole('combobox')).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Dice So Nice!' }));
    await expect(canvas.getByText('No version meets the filters.')).toBeVisible();
    await expect(args.loadDetails).not.toHaveBeenCalled();
  }} />

<Story
  name="Added to a project"
  args={{ addTo: { name: 'Saturday table', onAdd: added } }}
  play={async ({ canvas }) => {
    // With a project open, at the version chosen.
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: 'Version of Dice So Nice!' }), '5.0.4');
    await userEvent.click(canvas.getByRole('button', { name: /Dice So Nice! 5\.0\.4 to Saturday table$/ }));
    await expect(added).toHaveBeenCalledWith(dice, '5.0.4');
  }} />

<Story
  name="Added to a hypothetical"
  args={{ addTo: { name: 'Up to 14', hypothetical: true, onAdd: added } }}
  play={async ({ canvas }) => {
    // Named for what it is added to.
    await expect(
      canvas.getByRole('button', { name: /^Add to hypothetical.*Dice So Nice!.* to Up to 14$/ }),
    ).toBeVisible();
  }} />

<Story
  name="A game system, for a project"
  args={{ entry: sample('dnd5e'), addTo: { name: 'Saturday table', onAdd: added } }}
  play={async ({ canvas }) => {
    // A game system is the project's system.
    const use = canvas.getByRole('button', {
      name: /Dungeons & Dragons Fifth Edition 5\.2\.4 for Saturday table$/,
    });
    await expect(use).toHaveTextContent(/^Use as game system/);
    await userEvent.click(use);
    await expect(added).toHaveBeenLastCalledWith(sample('dnd5e'), '5.2.4');
  }} />
