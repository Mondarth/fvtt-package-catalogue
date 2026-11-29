<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect } from 'storybook/test';

  import { sampleDetails, sample } from '../../../../tests/support/browse-samples.js';
  import ReleaseDetails from './ReleaseDetails.svelte';

  const dice = sample('dice-so-nice');
  const system = sample('dnd5e');

  /**
   * A release of a package in full, as its entry's details show it: the versions of Foundry VTT and the game systems
   * it works with, what it needs, and its links.
   */
  const { Story } = defineMeta({
    title: 'Browse/ReleaseDetails',
    component: ReleaseDetails,
    tags: ['autodocs'],
    args: { details: sampleDetails(dice, '5.2.1') },
  });
</script>

<Story
  name="A module"
  play={async ({ canvas }) => {
    await expect(canvas.getByText('13 or later, verified on 14.360')).toBeVisible();
    await expect(canvas.getByText('Dungeons & Dragons Fifth Edition')).toBeVisible();
    await expect(canvas.getByText('5.0.0 to 5.x, verified on 5.2.4')).toBeVisible();
    // A package with no title in the catalogue is named by its ID, once.
    await expect(canvas.getByText('lib-wrapper')).toBeVisible();
    await expect(canvas.getByText('1.12.0 or later')).toBeVisible();
    await expect(canvas.getByRole('link', { name: 'Manifest' })).toHaveAttribute(
      'href',
      'https://example.com/dice-so-nice/5.2.1/module.json',
    );
    await expect(canvas.getAllByRole('link')).toHaveLength(4);
  }} />

<Story
  name="A game system"
  args={{ details: sampleDetails(system, '4.4.4') }}
  play={async ({ canvas }) => {
    await expect(canvas.getByText('12 or later, verified on 13.351')).toBeVisible();
    await expect(canvas.getByText('Any')).toBeVisible();
    await expect(canvas.getByText('Nothing else')).toBeVisible();
    await expect(canvas.queryByRole('link', { name: 'Release notes' })).toBeNull();
  }} />

<Story
  name="Being crawled"
  args={{ details: { ...sampleDetails(dice, '5.2.1'), declared: false, crawling: true, requires: [] } }}
  play={async ({ canvas }) => {
    // Until its manifest is read, it is as the listing gives it, and says what is not known yet.
    await expect(canvas.getByRole('status')).toHaveTextContent(
      "Crawling The catalogue is reading this release's manifest; its full details will follow.",
    );
    await expect(canvas.getByText('versions not known yet')).toBeVisible();
    await expect(canvas.getByText('Not known yet')).toBeVisible();
  }} />

<Story
  name="From the listing alone"
  args={{ details: { ...sampleDetails(dice, '5.2.1'), declared: false, requires: [] } }}
  play={async ({ canvas }) => {
    // A version a crawl could not read: nothing is waited for.
    await expect(canvas.queryByRole('status')).toBeNull();
    await expect(canvas.getByText('Not known yet')).toBeVisible();
  }} />

<Story
  name="Declaring nothing"
  args={{
    details: {
      version: '0.1.0',
      compatibility: { minimum: null, verified: null, maximum: '11' },
      systems: [{ type: 'system', id: 'pf2e', title: null, minimum: null, verified: null, maximum: null }],
      requires: [],
      manifest: null,
      download: null,
      notes: null,
      url: null,
      declared: true,
      crawling: false,
    },
  }}
  play={async ({ canvas }) => {
    await expect(canvas.getByText('up to 11')).toBeVisible();
    await expect(canvas.getByText('any version')).toBeVisible();
    await expect(canvas.queryByText('Links')).toBeNull();
  }} />
