<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, userEvent } from 'storybook/test';

  import CalloutMark from './CalloutMark.svelte';

  /**
   * A mark beside what it is about, whose callout, what it means, shows as it is pointed at, focused or pressed, and
   * describes it for a screen reader. Escape hides the callout again. Its icon is the application's; its tone a
   * warning's or a quieter note's. `WarningMark` is one, with a triangle.
   */
  const { Story } = defineMeta({
    title: 'Feedback/CalloutMark',
    component: CalloutMark,
    tags: ['autodocs'],
  });
</script>

{#snippet flask()}
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path
      d="M6 1.5h4M6.5 1.5v4.2L2.6 12.6A1.3 1.3 0 0 0 3.7 14.5h8.6a1.3 1.3 0 0 0 1.1-1.9L9.5 5.7V1.5M4.6 10h6.8"
      fill="none"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linecap="round"
      stroke-linejoin="round" />
  </svg>
{/snippet}

<Story
  name="A note"
  play={async ({ canvas }) => {
    const mark = canvas.getByRole('button', { name: 'Unlisted' });
    await expect(mark).toHaveAccessibleDescription('Published ahead of the listing.');
    const callout = canvas.getByRole('tooltip', { hidden: true });
    await expect(callout).not.toBeVisible();
    await userEvent.click(mark);
    await expect(callout).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect(mark).toHaveAttribute('aria-expanded', 'false');
  }}>
  {#snippet template()}
    <p style="padding-block-start:4rem">
      tidy5e-sheet
      <CalloutMark label="Unlisted" icon={flask}>Published ahead of the listing.</CalloutMark>
    </p>
  {/snippet}
</Story>
