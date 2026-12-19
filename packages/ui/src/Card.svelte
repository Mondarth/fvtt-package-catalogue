<!--
  A card: a short piece set apart on a surface, among others like it, in a Grid: its title, what it holds, and a header
  and footer if it has them. Given a link, the whole card leads there, through its title, so that a screen reader reads
  one link, named by the title, and the keyboard reaches it once.

  Its title is a heading only where the page's headings call for one (`level`); otherwise it is strong text, so that a
  card never breaks the order of a page's headings.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Its title. */
    title?: string | undefined;
    /** Where it leads, its title the link. */
    href?: string | undefined;
    /** The heading level of its title, where the page's headings call for one; none, and it is strong text. */
    level?: 2 | 3 | 4 | 5 | 6 | undefined;
    /** What comes above its title, as a card's kind or date. */
    header?: Snippet | undefined;
    /** What comes after what it holds, as its source. */
    footer?: Snippet | undefined;
    /** What it holds. */
    children?: Snippet | undefined;
  }

  let { title, href, level, header, footer, children }: Props = $props();
</script>

{#snippet named()}{#if href !== undefined}<a class="link" {href}>{title ?? href}</a>{:else}{title}{/if}{/snippet}

<div class="card" class:linked={href !== undefined}>
  {#if header !== undefined}<div class="header">{@render header()}</div>{/if}
  {#if title !== undefined || href !== undefined}
    {#if level !== undefined}<svelte:element this={`h${String(level)}`} class="title">{@render named()}</svelte:element>
    {:else}<p class="title">{@render named()}</p>{/if}
  {/if}
  {#if children !== undefined}<div class="body">{@render children()}</div>{/if}
  {#if footer !== undefined}<div class="footer">{@render footer()}</div>{/if}
</div>

<style>
  /* As tall as the room it is given, as a grid's row, its padding and border within that height, not added to it. */
  .card {
    position: relative;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--mdr-space-2);
    height: 100%;
    padding: var(--mdr-space-4);
    border: var(--mdr-border-width-thin) solid var(--mdr-color-border);
    border-radius: var(--mdr-radius-small);
    background: var(--mdr-color-surface);
  }

  .title {
    margin: 0;
    font-size: var(--mdr-font-size-large);
    font-weight: var(--mdr-font-weight-strong);
    line-height: var(--mdr-font-line-height-tight);
  }

  .header,
  .footer {
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }

  .footer {
    margin-top: auto;
    padding-top: var(--mdr-space-2);
    border-top: var(--mdr-border-width-thin) solid var(--mdr-color-border);
  }

  .body > :global(:first-child) {
    margin-top: 0;
  }

  .body > :global(:last-child) {
    margin-bottom: 0;
  }

  /* A linked card: its title's link stretched over the whole card, which it outlines when focused. */
  .link {
    color: inherit;
    text-decoration: none;
  }

  .link::after {
    position: absolute;
    inset: 0;
    border-radius: var(--mdr-radius-small);
    content: '';
  }

  .linked:hover {
    border-color: var(--mdr-color-accent);
  }

  .linked:hover .link {
    text-decoration: underline;
  }

  .link:focus-visible {
    outline: none;
  }

  .link:focus-visible::after {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: 2px;
  }

  /* Links within a linked card stay reachable, above the card's own. */
  .linked .body :global(a),
  .linked .footer :global(a),
  .linked .header :global(a) {
    position: relative;
    z-index: 1;
  }
</style>
