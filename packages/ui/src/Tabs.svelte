<!--
  Tabs: views of one place, one shown at a time, chosen from a row of tabs above them. The arrow keys move between
  the tabs, Home and End to the first and last, and the tab moved to shows at once (tabs.ts). Each tab's words, and
  what the row is for, are the application's.

  Until it runs in the browser, every panel shows, each under its tab's label, so that a page rendered on the server
  reads in full without JavaScript; Mondarth's documentation, which no Svelte runs on, gives its tabs the same
  behaviour with `enhanceTabs` (`@mondarth/ui/tabs`), from the markup rendered here.
-->
<script lang="ts" generics="T">
  import { onMount } from 'svelte';

  import { tabMovedTo } from './tabs.js';

  import type { Snippet } from 'svelte';

  interface Props {
    /** The tabs, in order. */
    tabs: readonly T[];
    /** A tab's key, unique among them. */
    key: (tab: T) => string;
    /** A tab's label. */
    label: (tab: T) => string;
    /** The key of the tab shown; the first's, if none. */
    selected?: string | undefined;
    /** What the tabs are for, for assistive technology, if what is around them does not say. */
    name?: string | undefined;
    /** The level of the heading each panel has while every panel shows, under the heading the tabs are in. */
    level?: 2 | 3 | 4 | 5 | 6;
    /** A tab's panel. */
    panel: Snippet<[T]>;
  }

  let { tabs, key, label, selected = $bindable(), name, level = 3, panel }: Props = $props();

  const id = $props.id();
  /** Whether it runs in the browser: until it does, every panel shows. */
  let enhanced = $state(false);
  onMount(() => {
    enhanced = true;
  });

  const shown = $derived(tabs.find(tab => key(tab) === selected) ?? tabs[0]);
  const buttons: HTMLButtonElement[] = $state([]);

  /**
   * Shows a tab's panel.
   * @param index - The tab's index
   * @param focus - Whether to focus its tab, as a key moving to it does
   */
  function show(index: number, focus: boolean): void {
    const tab = tabs[index];
    if (tab !== undefined) selected = key(tab);
    if (focus) buttons[index]?.focus();
  }

  /**
   * Moves between the tabs, as the key says.
   * @param event - The key pressed on a tab
   * @param index - The tab's index
   */
  function onKeydown(event: KeyboardEvent, index: number): void {
    const to = tabMovedTo(event.key, index, tabs.length);
    if (to === undefined) return;
    event.preventDefault();
    show(to, true);
  }
</script>

<div class="tabs" data-mdr-tabs data-enhanced={enhanced ? '' : undefined}>
  <div class="tablist" role="tablist" aria-label={name}>
    {#each tabs as tab, i (key(tab))}
      {@const current = tab === shown}
      <button
        bind:this={buttons[i]}
        type="button"
        role="tab"
        class="tab"
        id={`${id}-tab-${String(i)}`}
        aria-selected={current}
        aria-controls={`${id}-panel-${String(i)}`}
        tabindex={current ? 0 : -1}
        onclick={() => {
          show(i, false);
        }}
        onkeydown={event => {
          onKeydown(event, i);
        }}>
        {label(tab)}
      </button>
    {/each}
  </div>
  {#each tabs as tab, i (key(tab))}
    <div
      class="panel"
      role="tabpanel"
      id={`${id}-panel-${String(i)}`}
      aria-labelledby={`${id}-tab-${String(i)}`}
      tabindex="0"
      hidden={enhanced && tab !== shown}>
      <svelte:element this={`h${String(level)}`} class="panel-heading">{label(tab)}</svelte:element>
      {@render panel(tab)}
    </div>
  {/each}
</div>

<style>
  .tabs {
    margin-block: var(--mdr-space-4);
  }

  /* Until it runs, the row of tabs is not shown: every panel is, under its heading. */
  .tablist {
    display: none;
    gap: var(--mdr-space-1);
    overflow-x: auto;
    border-bottom: var(--mdr-border-width-thin) solid var(--mdr-color-border);
  }

  .tabs[data-enhanced] > .tablist {
    display: flex;
  }

  .tabs[data-enhanced] > .panel > .panel-heading {
    display: none;
  }

  .tab {
    flex: none;
    margin-bottom: calc(-1 * var(--mdr-border-width-thin));
    padding: var(--mdr-space-2) var(--mdr-space-3);
    border: 0;
    border-bottom: var(--mdr-border-width-rule) solid transparent;
    background: none;
    color: var(--mdr-color-text-muted);
    font: inherit;
    cursor: pointer;
  }

  .tab:hover {
    color: var(--mdr-color-text);
  }

  .tab[aria-selected='true'] {
    border-bottom-color: var(--mdr-color-accent);
    color: var(--mdr-color-text);
    font-weight: var(--mdr-font-weight-strong);
  }

  .tab:focus-visible,
  .panel:focus-visible {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: 2px;
  }

  .panel {
    padding-block: var(--mdr-space-3);
  }

  .panel[hidden] {
    display: none;
  }

  .panel-heading {
    margin: 0 0 var(--mdr-space-2);
    font-size: var(--mdr-font-size-body);
  }

  .panel > :global(:last-child) {
    margin-bottom: 0;
  }
</style>
