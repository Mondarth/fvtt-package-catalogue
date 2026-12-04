<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent } from 'storybook/test';

  import PackageStars from './PackageStars.svelte';

  import type { ComponentProps } from 'svelte';

  /**
   * A package's stars: how many users starred it. Signed in, a button that gives the user's star or takes it back, the
   * star filled while theirs is given; signed out, a mark whose callout says to sign in to give one.
   */
  const { Story } = defineMeta({
    title: 'Browse/PackageStars',
    component: PackageStars,
    tags: ['autodocs'],
    args: { title: 'Dice So Nice!', count: 1234, starred: false, onToggle: fn() },
  });
</script>

<!-- Room above the mark for its callout, which opens above it: a docs page shows each story in a box that clips it. -->
{#snippet framed(args: ComponentProps<typeof PackageStars>)}
  <div style:padding-block-start="3rem"><PackageStars {...args} /></div>
{/snippet}

<Story
  name="Signed in, not starred"
  template={framed}
  play={async ({ canvas, args }) => {
    const button = canvas.getByRole('button', { name: 'Star Dice So Nice!, 1,234 stars' });
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    await expect(button).toHaveTextContent('1,234');
    // An outline: the star is not the user's.
    await expect(button.querySelector('path')).toHaveAttribute('fill', 'none');
    await userEvent.click(button);
    await expect(args.onToggle).toHaveBeenCalledOnce();
  }} />

<Story
  name="Signed in, starred"
  template={framed}
  args={{ starred: true, count: 1235 }}
  play={async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Star Dice So Nice!, 1,235 stars' });
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(button.querySelector('path')).toHaveAttribute('fill', 'currentColor');
  }} />

<Story
  name="Signed out"
  template={framed}
  args={{ starred: null, count: 3 }}
  play={async ({ canvas, args }) => {
    // A mark, not a toggle: its callout says how to give a star, the star filled.
    const mark = canvas.getByRole('button', { name: '3 stars' });
    await expect(mark).not.toHaveAttribute('aria-pressed');
    await expect(mark).toHaveAccessibleDescription('Sign in to award a star.');
    await expect(mark.querySelector('path')).toHaveAttribute('fill', 'currentColor');
    await userEvent.click(mark);
    await expect(canvas.getByRole('tooltip')).toBeVisible();
    await expect(args.onToggle).not.toHaveBeenCalled();
  }} />
