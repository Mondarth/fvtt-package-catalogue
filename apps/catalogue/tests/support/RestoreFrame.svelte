<!-- The restore dialog, opened by a button, as the saved filters' menu opens it, for the stories. -->
<script lang="ts">
  import RestoreFilters from '../../src/lib/components/browse/RestoreFilters.svelte';

  import type { DeletedFilter } from '../../src/lib/browse.js';

  interface Props {
    deleted: readonly DeletedFilter[];
    onRestore: (filter: DeletedFilter) => void;
  }

  let { deleted, onRestore }: Props = $props();
  let open = $state(false);
</script>

<button
  type="button"
  onclick={() => {
    open = true;
  }}>
  Restore…
</button>
<RestoreFilters bind:open {deleted} {onRestore} />
