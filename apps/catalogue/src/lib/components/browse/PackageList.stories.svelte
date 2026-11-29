<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect } from 'storybook/test';

  import { ENTRIES, loadSample } from '../../../../tests/support/browse-samples.js';
  import PackageList from './PackageList.svelte';

  /** The catalogue's list: the packages that meet the search and filters, and how many do. */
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
  name="A page of several"
  args={{ page: 2, pages: 3, query: 'q=dice&tag=dice' }}
  play={async ({ canvas }) => {
    const pages = canvas.getByRole('navigation', { name: 'Pages' });
    await expect(pages).toHaveTextContent('Page 2 of 3');
    await expect(canvas.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '/?q=dice&tag=dice');
    await expect(canvas.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '/?q=dice&tag=dice&page=3');
  }} />

<Story
  name="The last page"
  args={{ page: 2, pages: 2 }}
  play={async ({ canvas }) => {
    // The first page's address is the home page's own; there is no next.
    await expect(canvas.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '/');
    await expect(canvas.queryByRole('link', { name: 'Next' })).toBeNull();
  }} />

<Story
  name="None found"
  args={{ entries: [], total: 0 }}
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('0 found');
    await expect(canvas.getByText('No package meets the search and filters.')).toBeVisible();
    await expect(canvas.getByRole('link', { name: 'Clear all' })).toHaveAttribute('href', '/');
  }} />
