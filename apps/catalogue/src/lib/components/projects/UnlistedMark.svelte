<!--
  A flask, beside a version not on Foundry's package listing, as EMMA marks one: its author has published it elsewhere,
  such as on GitLab, ahead of the listing. Its words are in its tooltip, and read out by screen readers.
-->
<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
</script>

<span class="unlisted" title={m.plan_unlisted()}>
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path
      d="M6 1.5h4M6.5 1.5v4.2L2.6 12.6A1.3 1.3 0 0 0 3.7 14.5h8.6a1.3 1.3 0 0 0 1.1-1.9L9.5 5.7V1.5M4.6 10h6.8"
      fill="none"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linecap="round"
      stroke-linejoin="round" />
  </svg>
  <span class="mdr-visually-hidden">{m.plan_unlisted()}</span>
</span>

<style>
  .unlisted {
    display: inline-grid;
    place-items: center;
    margin-inline-start: var(--mdr-space-1);
    color: var(--mdr-color-text-muted);
    vertical-align: middle;
    cursor: help;
  }
</style>
