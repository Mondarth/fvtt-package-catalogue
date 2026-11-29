<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect } from 'storybook/test';

  import SignInBanner from './SignInBanner.svelte';

  /**
   * What signing in gives, for a visitor not signed in, above the list, where the signed-in user's own workspace goes:
   * a month free, and what it brings. Its link signs the visitor in at the accounts, then goes on to the page the month
   * is claimed on.
   */
  const { Story } = defineMeta({
    title: 'Browse/SignInBanner',
    component: SignInBanner,
    tags: ['autodocs'],
    args: { href: 'https://accounts.example.org/?next=%2Fsubscription' },
  });
</script>

<Story
  name="Signed out"
  play={async ({ canvas }) => {
    const banner = canvas.getByRole('region', { name: 'Sign in, and your first month is free' });
    await expect(banner).toBeVisible();
    await expect(canvas.getAllByRole('listitem')).toHaveLength(2);
    await expect(canvas.getByRole('link', { name: 'Sign in and claim your free month' })).toHaveAttribute(
      'href',
      'https://accounts.example.org/?next=%2Fsubscription',
    );
  }} />

<Story
  name="Narrow"
  play={async ({ canvas }) => {
    // Narrow, as on a phone, the link goes below what it says.
    const link = canvas.getByRole('link', { name: 'Sign in and claim your free month' });
    const list = canvas.getByRole('list');
    await expect(link.getBoundingClientRect().top).toBeGreaterThan(list.getBoundingClientRect().bottom);
  }}>
  {#snippet template(args)}
    <div style:width="320px"><SignInBanner {...args} /></div>
  {/snippet}
</Story>
