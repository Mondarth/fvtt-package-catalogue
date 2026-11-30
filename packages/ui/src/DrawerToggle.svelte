<!--
  The button that shows or hides a `DrawerLayout`'s drawer, which it names by the drawer's id: in the top bar, at its
  start. It says whether the drawer is open (`aria-expanded`), and what the drawer is, in the application's words.
-->
<script lang="ts">
  interface Props {
    /** The id of the drawer it shows and hides. */
    controls: string;
    /** Whether the drawer is open. */
    open: boolean;
    /** What the drawer is, as its name and tooltip, such as "Search and filters". */
    label: string;
  }

  let { controls, open = $bindable(), label }: Props = $props();
</script>

<button
  type="button"
  class="toggle"
  aria-controls={controls}
  aria-expanded={open}
  aria-label={label}
  data-tooltip={label}
  title={label}
  onclick={() => {
    open = !open;
  }}>
  <!-- A panel at the start of a window: shaded while the drawer is open. -->
  <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
    <rect x="1.5" y="3" width="17" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.5" />
    <rect class="panel" x="2.25" y="3.75" width="5.25" height="12.5" fill="currentColor" />
    <line x1="7.5" y1="3" x2="7.5" y2="17" stroke="currentColor" stroke-width="1.5" />
  </svg>
</button>

<style>
  .toggle {
    display: inline-grid;
    place-items: center;
    padding: var(--mdr-space-1);
    border: var(--mdr-border-width-thin) solid transparent;
    border-radius: var(--mdr-radius-small);
    background: none;
    color: var(--mdr-color-text);
    cursor: pointer;
  }

  .toggle:hover {
    border-color: var(--mdr-color-border);
    color: var(--mdr-color-accent);
  }

  .toggle:focus-visible {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: var(--mdr-border-width-thin);
  }

  .panel {
    opacity: 0;
  }

  .toggle[aria-expanded='true'] .panel {
    opacity: 0.35;
  }
</style>
