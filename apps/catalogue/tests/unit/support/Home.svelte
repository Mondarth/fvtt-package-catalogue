<!-- The home page, as the layout gives it its drawer's state, for its tests. -->
<script lang="ts">
  import { setBrowseDrawer } from '../../../src/lib/browse-drawer.js';
  import Page from '../../../src/routes/+page.svelte';

  import type { PageProps } from '../../../src/routes/$types.js';

  let { data }: { data: PageProps['data'] } = $props();

  setBrowseDrawer({ open: true });
</script>

<Page {data} params={{}} form={undefined} />
