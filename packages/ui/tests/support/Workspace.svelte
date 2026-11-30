<!--
  An application's workspace, for the stories: the frame filling the window, the drawer's toggle at the top bar's
  start, the drawer, and the workspace beside it in two panes, the upper only for those signed in.
-->
<script lang="ts">
  import AppShell from '../../src/AppShell.svelte';
  import DrawerLayout from '../../src/DrawerLayout.svelte';
  import DrawerToggle from '../../src/DrawerToggle.svelte';
  import Brand from '../../src/Brand.svelte';
  import SplitPanes from '../../src/SplitPanes.svelte';
  import TopBar from '../../src/TopBar.svelte';

  interface Props {
    /** Whether someone is signed in, who has the upper pane. */
    signedIn: boolean;
  }

  let { signedIn }: Props = $props();
  let open = $state(true);
</script>

<AppShell skipLabel="Skip to the content" fill>
  {#snippet header()}
    <Brand href="#home" site="catalogue" name="Catalogue" label="Mondarth Catalogue: home" />
    <TopBar
      label="Workspace"
      account={signedIn ? { name: 'Ada', label: 'Ada’s menu', items: [] } : null}
      signIn={{ href: '#sign-in', label: 'Sign in/register' }}>
      {#snippet start()}
        <DrawerToggle controls="catalogue-drawer" bind:open label="Search and filters" />
      {/snippet}
    </TopBar>
  {/snippet}
  <DrawerLayout id="catalogue-drawer" label="Search and filters" resizeLabel="Resize the search and filters" bind:open>
    {#snippet drawer()}
      <div style:padding="var(--mdr-space-4)">
        <h2>Search</h2>
        <p>Filters: Foundry VTT's versions, the game system, tags.</p>
      </div>
    {/snippet}
    <SplitPanes direction="rows" share={0.35} label="Resize the projects" first={signedIn ? projects : undefined}>
      {#snippet second()}
        <section aria-label="The catalogue" style:padding="var(--mdr-space-4)">
          <h2>The catalogue</h2>
          <p>Each package that meets the search and filters.</p>
        </section>
      {/snippet}
    </SplitPanes>
  </DrawerLayout>
</AppShell>

{#snippet projects()}
  <section aria-label="Your projects" style:padding="var(--mdr-space-4)">
    <h2>Your projects</h2>
  </section>
{/snippet}
