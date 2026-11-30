<!--
  A warning beside what it is about: a triangle with `!`, which, pointed at, focused or pressed, shows its callout, what
  is wrong. The callout describes the mark for a screen reader, so the warning is heard where it is seen. Escape hides
  it again. A `CalloutMark` in the warning's tone.
-->
<script lang="ts">
  import CalloutMark from './CalloutMark.svelte';

  import type { Snippet } from 'svelte';

  interface Props {
    /** What the mark is called, such as "Warning", in the application's words. */
    label: string;
    /** What is wrong. */
    children: Snippet;
  }

  let { label, children }: Props = $props();
</script>

<CalloutMark {label} tone="warning" {children}>
  {#snippet icon()}
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M12 3 2 20h20z M12 10v4 M12 17h.01"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round" />
    </svg>
  {/snippet}
</CalloutMark>
