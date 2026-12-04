<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent } from 'storybook/test';

  import PackageFavourite from './PackageFavourite.svelte';

  /**
   * A heart, for a subscriber: pressed, it makes the package one of their favourites, or takes it back, the heart
   * filled while it is one.
   */
  const { Story } = defineMeta({
    title: 'Browse/PackageFavourite',
    component: PackageFavourite,
    tags: ['autodocs'],
    args: { title: 'Dice So Nice!', favourite: false, onToggle: fn() },
  });
</script>

<Story
  name="Not a favourite"
  play={async ({ canvas, args }) => {
    const heart = canvas.getByRole('button', { name: 'Favourite Dice So Nice!' });
    await expect(heart).toHaveAttribute('aria-pressed', 'false');
    await expect(heart.querySelector('path')).toHaveAttribute('fill', 'none');
    await userEvent.click(heart);
    await expect(args.onToggle).toHaveBeenCalledOnce();
  }} />

<Story
  name="A favourite"
  args={{ favourite: true }}
  play={async ({ canvas }) => {
    const heart = canvas.getByRole('button', { name: 'Favourite Dice So Nice!' });
    await expect(heart).toHaveAttribute('aria-pressed', 'true');
    await expect(heart.querySelector('path')).toHaveAttribute('fill', 'currentColor');
  }} />
