<!--
  What signing in gives, for a visitor who is not signed in, where the signed-in user's own workspace goes: a month's
  subscription free, to be claimed once signed in, and what it brings. The benefits are listed here, in the order
  shown: add one as a feature comes, with its message in every locale.
-->
<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';

  interface Props {
    /** Where signing in starts: the accounts, which go on to the page the free month is claimed on. */
    href: string;
  }

  let { href }: Props = $props();

  /** What signing in gives, in the order shown. */
  const BENEFITS = [m.sign_in_benefit_emma, m.sign_in_benefit_workspace] as const;

  const id = $props.id();
</script>

<section class="banner" aria-labelledby="{id}-heading">
  <div class="text">
    <h2 id="{id}-heading">{m.sign_in_banner_heading()}</h2>
    <p class="lede">{m.sign_in_banner_lede()}</p>
    <ul>
      {#each BENEFITS as benefit (benefit)}<li>{benefit()}</li>{/each}
    </ul>
    <p class="note">{m.sign_in_banner_note()}</p>
  </div>
  <a class="claim" {href} rel="external">{m.sign_in_banner_claim()}</a>
</section>

<style>
  .banner {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-3) var(--mdr-space-5);
    align-items: center;
    padding: var(--mdr-space-4);
    border-block-end: var(--mdr-border-width-thin) solid var(--mdr-color-border);
    border-inline-start: var(--mdr-border-width-rule) solid var(--mdr-color-site);
    background: var(--mdr-color-surface);
  }

  .text {
    flex: 1 1 24rem;
    min-width: 0;
  }

  h2 {
    margin: 0 0 var(--mdr-space-1);
    font-size: var(--mdr-font-size-large);
    line-height: var(--mdr-font-line-height-tight);
  }

  p,
  ul {
    margin: 0;
  }

  .lede {
    margin-block-end: var(--mdr-space-1);
  }

  ul {
    padding-inline-start: var(--mdr-space-5);
  }

  .note {
    margin-block-start: var(--mdr-space-2);
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }

  /* The theme's primary action, as a link: it goes to the accounts. */
  .claim {
    flex: none;
    padding: var(--mdr-space-2) var(--mdr-space-4);
    border-radius: var(--mdr-radius-pill);
    background: var(--mdr-color-action);
    color: var(--mdr-color-text-on-action);
    font-weight: var(--mdr-font-weight-strong);
    text-decoration: none;
  }

  .claim:hover {
    text-decoration: underline;
  }

  .claim:focus-visible {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: var(--mdr-border-width-thin);
  }
</style>
