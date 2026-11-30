<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, userEvent } from 'storybook/test';

  import WarningMark from './WarningMark.svelte';

  /**
   * A warning beside what it is about: a triangle with `!`, whose callout, what is wrong, shows as it is pointed at,
   * focused or pressed, and describes it for a screen reader. Escape hides the callout again.
   */
  const { Story } = defineMeta({
    title: 'Feedback/WarningMark',
    component: WarningMark,
    tags: ['autodocs'],
  });
</script>

<Story
  name="Beside what it is about"
  play={async ({ canvas }) => {
    const mark = canvas.getByRole('button', { name: 'Warning' });
    // Described by its callout, which is hidden until wanted.
    await expect(mark).toHaveAccessibleDescription('Midi QOL is not made for Pathfinder 2e.');
    const callout = canvas.getByRole('tooltip', { hidden: true });
    await expect(callout).not.toBeVisible();
    // Focused from the keyboard, it shows; Escape hides it, as pressing it again does.
    await userEvent.tab();
    await expect(mark).toHaveFocus();
    await expect(callout).toBeVisible();
    await userEvent.click(mark);
    await expect(mark).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    await expect(mark).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(mark);
    await userEvent.click(mark);
    await expect(mark).toHaveAttribute('aria-expanded', 'false');
    // Gone from, it is closed.
    await userEvent.click(mark);
    await userEvent.tab();
    await expect(mark).toHaveAttribute('aria-expanded', 'false');
  }}>
  {#snippet template()}
    <p style="padding-block-start:4rem">
      Midi QOL 13.0.53
      <WarningMark label="Warning">Midi QOL is not made for Pathfinder 2e.</WarningMark>
    </p>
  {/snippet}
</Story>
