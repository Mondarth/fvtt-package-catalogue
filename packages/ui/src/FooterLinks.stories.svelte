<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect } from 'storybook/test';

  import FooterLinks from './FooterLinks.svelte';

  /**
   * The links at the foot of every page, the same on every Mondarth site: the Terms, and what is stored; and, at the far
   * right, the site's version.
   */
  const { Story } = defineMeta({
    title: 'Layout/FooterLinks',
    component: FooterLinks,
    tags: ['autodocs'],
    args: {
      links: [
        { href: '#terms', label: 'Terms' },
        { href: '#privacy', label: 'What we store' },
      ],
    },
  });
</script>

<Story
  name="Terms and privacy"
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '#terms');
    await expect(canvas.getByRole('link', { name: 'What we store' })).toHaveAttribute('href', '#privacy');
    await expect(canvas.queryByText(/^v\d/)).toBeNull();
  }} />

<Story
  name="With the version"
  args={{ version: { number: '0.17.0', label: 'Version 0.17.0' } }}
  play={async ({ canvas, canvasElement }) => {
    // Shown as v0.17.0 at the far right, and heard in the site's words.
    const shown = canvas.getByText('v0.17.0');
    await expect(shown).toHaveAttribute('aria-hidden', 'true');
    await expect(canvas.getByText('Version 0.17.0')).toHaveClass('mdr-visually-hidden');
    const foot = canvasElement.querySelector('.foot');
    await expect(Math.round(shown.getBoundingClientRect().right)).toBe(
      Math.round(foot?.getBoundingClientRect().right ?? 0),
    );
  }} />
