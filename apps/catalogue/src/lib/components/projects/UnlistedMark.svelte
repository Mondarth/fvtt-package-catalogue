<!--
  A flask, beside a version not on Foundry's package listing, as EMMA marks one: its author has published it elsewhere,
  such as on GitLab, ahead of the listing; or beside a package Foundry's listing does not have at all, which the
  catalogue shows as its own manifest is on a public forge. Pointed at, focused or pressed, its callout says so, and
  describes it for a screen reader.
-->
<script lang="ts">
  import { CalloutMark } from '@mondarth/ui';

  import { m } from '#lib/paraglide/messages.js';

  interface Props {
    /** What is not on the listing: a version of a package on it, or the package itself. */
    of?: 'version' | 'package';
  }

  let { of = 'version' }: Props = $props();
</script>

<CalloutMark label={m.plan_unlisted_label()}>
  {#snippet icon()}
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
  {of === 'package' ? m.browse_unlisted_package() : m.plan_unlisted()}
</CalloutMark>
