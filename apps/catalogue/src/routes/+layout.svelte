<script lang="ts">
  // Mondarth's theme, which every application shares.
  import '@mondarth/ui/theme.css';
  import { AppShell, Brand, DrawerToggle, FooterLinks } from '@mondarth/ui';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { BROWSE_DRAWER_ID, setBrowseDrawer } from '#lib/browse-drawer.js';
  import MachineTranslationNotice from '#lib/components/MachineTranslationNotice.svelte';
  import TopBar from '#lib/components/TopBar.svelte';
  import { m } from '#lib/paraglide/messages.js';

  import type { LayoutProps } from './$types';

  let { children, data }: LayoutProps = $props();

  /** The way back from the accounts' pages the footer links, to this page, as the profile menu's links say it. */
  const back = $derived(`?next=${encodeURIComponent(page.url.href)}&from=catalogue`);

  /** The home page is the catalogue's web app: it fills the window, its drawer's toggle at the top bar's start. */
  const home = $derived(page.route.id === '/');
  const drawer = $state({ open: true });
  setBrowseDrawer(drawer);
</script>

{#snippet drawerToggle()}
  <DrawerToggle controls={BROWSE_DRAWER_ID} bind:open={drawer.open} label={m.browse_drawer_label()} />
{/snippet}

<svelte:head>
  <title>{m.site_title()}</title>
  <meta name="description" content={m.site_description()} />
</svelte:head>

<AppShell skipLabel={m.skip_link()} fill={home}>
  {#snippet header()}
    <Brand href={resolve('/')} site="catalogue" name={m.site_name()} label={m.home_link()} />
    <div class="bar">
      <TopBar
        user={data.signedIn === null ? null : { name: data.signedIn.name, admin: data.signedIn.admin }}
        accounts={data.accountsSite}
        start={home ? drawerToggle : undefined} />
    </div>
  {/snippet}

  {#if data.signedIn?.impersonated === true}
    <!-- At the top of every page while an admin views the site as someone, so that it is never forgotten: stopped at
      the accounts. -->
    <div class="impersonating" role="status">
      <span>{m.impersonation_banner({ name: data.signedIn.name })}</span>
      <a href={data.accountsSite} rel="external">{m.impersonation_stop_at_accounts()}</a>
    </div>
  {/if}
  <MachineTranslationNotice />
  {@render children()}

  {#snippet footer()}
    <!-- The Terms, and what is stored, which are the accounts': the same on every Mondarth site. -->
    <FooterLinks
      links={[
        { href: resolve('/developers'), label: m.developers_link() },
        { href: `${data.accountsSite}/terms${back}`, label: m.terms_link() },
        { href: `${data.accountsSite}/privacy${back}`, label: m.privacy_link() },
      ]}
      version={{ number: __CATALOGUE_VERSION__, label: m.footer_version({ version: __CATALOGUE_VERSION__ }) }} />
  {/snippet}
</AppShell>

<style>
  /* The top bar takes the header's width, its profile button at the far right. */
  .bar {
    flex: 1;
  }

  .impersonating {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-2) var(--mdr-space-4);
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--mdr-space-5);
    padding: var(--mdr-space-3) var(--mdr-space-4);
    border-inline-start: var(--mdr-border-width-rule) solid var(--mdr-color-warning);
    background: var(--mdr-color-subtle);
  }
</style>
