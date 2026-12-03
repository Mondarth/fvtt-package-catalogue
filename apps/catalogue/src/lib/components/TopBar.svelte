<!--
  The bar along the top of every page: the language picker, and, at the far right, the way to sign in or register, at
  the accounts, which send the visitor back to this page; or, once signed in, the button showing the name the user is
  shown by, which opens their menu: their profile, their subscription and, for an admin, the admin pages, all at the
  accounts; for an admin, the catalogue's own admin page, of its packages; and signing out, here.
-->
<script lang="ts">
  import { TopBar } from '@mondarth/ui';

  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import LanguagePicker from '#lib/components/LanguagePicker.svelte';
  import { m } from '#lib/paraglide/messages.js';

  import type { Snippet } from 'svelte';

  interface Props {
    /** The signed-in user: the name they are shown by, and whether they are an admin; none while signed out. */
    user: { readonly name: string; readonly admin: boolean } | null;
    /** The accounts' address, as visitors reach it. */
    accounts: string;
    /** What goes at the bar's start, as the home page's drawer's toggle. */
    start?: Snippet | undefined;
  }

  let { user, accounts, start }: Props = $props();

  /**
   * The way back from the accounts' pages the menu opens, to this page: the accounts offer it while the visitor is
   * there (`?next=`, the page; `?from=`, which application). Not for the admin pages, which an admin goes to on purpose.
   */
  const back = $derived(`?next=${encodeURIComponent(page.url.href)}&from=catalogue`);

  const account = $derived(
    user === null
      ? null
      : {
          name: user.name,
          label: m.profile_button_label({ name: user.name }),
          items: [
            { href: `${accounts}/profile${back}`, label: m.profile_link() },
            { href: `${accounts}/subscription${back}`, label: m.subscription_link() },
            ...(user.admin
              ? [
                  { href: `${accounts}/admin`, label: m.admin_link() },
                  // The catalogue's own admin page, here.
                  { href: resolve('/admin/packages'), label: m.admin_packages_link() },
                ]
              : []),
            { action: '/sign-out', label: m.sign_out() },
          ],
        },
  );
  const signIn = $derived({
    href: `${accounts}/?next=${encodeURIComponent(page.url.href)}`,
    label: m.sign_in_register(),
  });
</script>

<TopBar label={m.workspace_label()} {account} {signIn} {start}>
  <LanguagePicker />
</TopBar>
