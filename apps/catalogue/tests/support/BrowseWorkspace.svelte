<!--
  The catalogue's web app as a visitor who is not signed in sees it, on sample data, for its story: the frame filling
  the window, the drawer's toggle at the top bar's start, the search and filters in the drawer, and the list beside it.
  The upper pane, the signed-in user's own, comes with the signed-in parts.
-->
<script lang="ts">
  import { AppShell, Brand, DrawerLayout, DrawerToggle, SplitPanes, TopBar } from '@mondarth/ui';

  import { NO_FILTERS } from '../../src/lib/browse.js';
  import PackageList from '../../src/lib/components/browse/PackageList.svelte';
  import SearchFilters from '../../src/lib/components/browse/SearchFilters.svelte';
  import SignInBanner from '../../src/lib/components/browse/SignInBanner.svelte';
  import { ENTRIES, loadSample, OPTIONS } from './browse-samples.js';

  let open = $state(true);
</script>

<AppShell skipLabel="Skip to the content" fill>
  {#snippet header()}
    <Brand href="#home" site="catalogue" name="Catalogue" label="Mondarth Catalogue: home" />
    <TopBar label="Catalogue" account={null} signIn={{ href: '#sign-in', label: 'Sign in/register' }}>
      {#snippet start()}
        <DrawerToggle controls="browse-drawer" bind:open label="Search and filters" />
      {/snippet}
    </TopBar>
  {/snippet}
  <DrawerLayout id="browse-drawer" label="Search and filters" resizeLabel="Resize the search and filters" bind:open>
    {#snippet drawer()}
      <SearchFilters filters={NO_FILTERS} options={OPTIONS} />
    {/snippet}
    <SplitPanes direction="rows" label="Resize your projects">
      {#snippet second()}
        <SignInBanner href="#claim" />
        <PackageList entries={ENTRIES} total={7786} loadDetails={loadSample()} />
      {/snippet}
    </SplitPanes>
  </DrawerLayout>
</AppShell>
