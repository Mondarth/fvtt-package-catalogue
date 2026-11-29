import { render, screen, within } from '@testing-library/svelte';
import { userEvent } from '@testing-library/user-event';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';

import manifest from '../../../package.json';
import { NO_FILTERS } from '../../../src/lib/browse.js';
import { ENDPOINTS } from '../../../src/lib/endpoints.js';
import Error from '../../../src/routes/+error.svelte';
import Layout from '../../../src/routes/+layout.svelte';
import Developers from '../../../src/routes/developers/+page.svelte';
import Home from '../support/Home.svelte';
import { inLocale } from '../support/locale.js';
import { messagesOf } from '../support/messages.js';

const state = vi.hoisted(() => {
  const route: { id: string | null } = { id: '/developers' };
  return { page: { status: 404, url: new URL('https://catalogue.example.org/'), route } };
});
vi.mock('$app/state', () => state);

const en = messagesOf('en');
const es = messagesOf('es');
const SITE = 'https://accounts.example.org';
const USER = { name: 'Ulenar', admin: false, impersonated: false };

describe('the home page', () => {
  const DICE = {
    type: 'module',
    id: 'dice-so-nice',
    title: 'Dice So Nice!',
    author: 'JDW',
    summary: null,
    tags: ['dice'],
    premium: false,
    versions: ['5.2.1', '5.0.4'],
  } as const;
  const home = (signedIn: typeof USER | null = null) =>
    render(Home, {
      data: {
        signedIn,
        accountsSite: SITE,
        filters: { ...NO_FILTERS, query: 'dice' },
        options: { generations: [13], systems: [], tags: [{ id: 'dice', count: 1 }] },
        results: {
          entries: [DICE, { ...DICE, id: 'unversioned', title: 'Unversioned', versions: [] }],
          total: 26,
          page: 1,
          pages: 2,
        },
      },
    });

  it('is the catalogue, browsed: its search and filters in the drawer, and the packages they find', () => {
    home();
    expect(screen.getByRole('heading', { level: 1, name: en.site_title })).toBeInTheDocument();
    // Narrow, as a test's page is, the drawer starts closed over the content.
    const drawer = screen.getByLabelText(en.browse_drawer_label, { selector: 'aside' });
    expect(drawer).toHaveAttribute('id', 'browse-drawer');
    expect(within(drawer).getByRole('searchbox', { name: en.browse_search, hidden: true })).toHaveValue('dice');
    const list = screen.getByRole('region', { name: en.browse_list_heading });
    expect(within(list).getByRole('button', { name: 'Dice So Nice!' })).toBeInTheDocument();
    // The next page keeps the search.
    expect(within(list).getByRole('link', { name: en.browse_more })).toHaveAttribute('href', '/?q=dice&page=2');
  });

  it('tells a visitor what signing in gives, signing them in for the free month, and not a user signed in', () => {
    state.page.url = new URL('https://catalogue.example.org/?q=dice');
    const { unmount } = home();
    const banner = screen.getByRole('region', { name: en.sign_in_banner_heading });
    const back = encodeURIComponent('https://catalogue.example.org/?q=dice');
    expect(within(banner).getByRole('link', { name: en.sign_in_banner_claim })).toHaveAttribute(
      'href',
      `${SITE}/?next=${encodeURIComponent(`/subscription?next=${back}&from=catalogue`)}`,
    );
    unmount();
    state.page.url = new URL('https://catalogue.example.org/');
    home(USER);
    expect(screen.queryByRole('region', { name: en.sign_in_banner_heading })).not.toBeInTheDocument();
  });

  it("asks the catalogue for a release's details as its entry is opened", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(
        Response.json({
          version: '5.2.1',
          compatibility: { minimum: '13', verified: null, maximum: null },
          systems: [],
          requires: [],
          manifest: 'https://example.com/module.json',
          download: null,
          notes: null,
          url: null,
          declared: false,
          crawling: true,
        }),
      ),
    );
    vi.stubGlobal('fetch', fetch);
    home();
    await userEvent.click(screen.getByRole('button', { name: 'Dice So Nice!' }));
    expect(await screen.findByText('13 or later')).toBeInTheDocument();
    // While the catalogue crawls it, the details say so.
    expect(screen.getByText(en.details_crawling)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: en.details_manifest })).toBeInTheDocument();
    // An entry with no version that meets the filters asks for nothing.
    await userEvent.click(screen.getByRole('button', { name: 'Unversioned' }));
    expect(screen.getByText(en.browse_no_version)).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('/browse/details?type=module&id=dice-so-nice&version=5.2.1');
    vi.unstubAllGlobals();
  });

  it('adds the next page of the search, from the catalogue, as the list scrolls on, saying when it could not', async () => {
    let answer: (response: Response) => void = () => undefined;
    const fetch = vi.fn<typeof globalThis.fetch>(
      () =>
        new Promise(resolve => {
          answer = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetch);
    home();
    await userEvent.click(screen.getByRole('link', { name: en.browse_more }));
    expect(fetch).toHaveBeenCalledWith('/browse/results?q=dice&page=2');
    expect(await screen.findByText(en.browse_loading_more)).toBeInTheDocument();
    answer(
      Response.json({ entries: [{ ...DICE, id: 'more-dice', title: 'More dice' }], total: 26, page: 2, pages: 2 }),
    );
    expect(await screen.findByRole('button', { name: 'More dice' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: en.browse_more })).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('says when the next page could not be had', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(null, { status: 500 }))),
    );
    home();
    await userEvent.click(screen.getByRole('link', { name: en.browse_more }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.browse_more_failed);
    vi.unstubAllGlobals();
  });

  it('says when the details could not be had', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(null, { status: 404 }))),
    );
    home();
    await userEvent.click(screen.getByRole('button', { name: 'Dice So Nice!' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.browse_load_failed);
    vi.unstubAllGlobals();
  });
});

describe('the API page', () => {
  it('introduces the catalogue and lists every endpoint', () => {
    render(Developers);
    expect(screen.getByRole('heading', { level: 1, name: en.developers_heading })).toBeInTheDocument();
    expect(screen.getByText(en.home_lede)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(ENDPOINTS.length);
    expect(screen.getByText(en.endpoint_lookup_summary)).toBeInTheDocument();
  });

  it('is in Spanish for a Spanish visitor', () => {
    inLocale('es');
    render(Developers);
    expect(screen.getByRole('heading', { level: 1, name: es.developers_heading })).toBeInTheDocument();
    expect(screen.getByText(es.endpoint_status_summary)).toBeInTheDocument();
  });
});

describe('the layout', () => {
  const children = createRawSnippet(() => ({ render: () => '<p>Page content</p>' }));
  const layout = (signedIn: typeof USER | null) =>
    render(Layout, { children, params: {}, data: { signedIn, accountsSite: SITE } });

  it('renders the page in its main landmark, with a language picker and no notice in English', () => {
    layout(null);
    expect(screen.getByRole('main')).toHaveTextContent('Page content');
    expect(screen.getByRole('link', { name: en.home_link })).toHaveAttribute('href', '/');
    expect(screen.getByRole('combobox', { name: en.language_label })).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('offers a visitor to sign in or register, at the accounts, which send them back here', () => {
    layout(null);
    const bar = screen.getByRole('navigation', { name: en.workspace_label });
    const signIn = screen.getByRole('link', { name: en.sign_in_register });
    expect(signIn).toHaveAttribute('href', `${SITE}/?next=${encodeURIComponent('https://catalogue.example.org/')}`);
    expect(bar.lastElementChild).toBe(signIn);
  });

  it("links the Terms and what is stored, the accounts', at the foot of every page, with the way back here", () => {
    layout(null);
    const foot = screen.getByRole('contentinfo');
    const back = `?next=${encodeURIComponent('https://catalogue.example.org/')}&from=catalogue`;
    expect(within(foot).getByRole('link', { name: en.terms_link })).toHaveAttribute('href', `${SITE}/terms${back}`);
    expect(within(foot).getByRole('link', { name: en.privacy_link })).toHaveAttribute('href', `${SITE}/privacy${back}`);
  });

  it("puts the home page's drawer's toggle at the bar's start, there only", async () => {
    state.page.route.id = '/';
    const { unmount } = layout(null);
    const toggle = screen.getByRole('button', { name: en.browse_drawer_label });
    expect(toggle).toHaveAttribute('aria-controls', 'browse-drawer');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('navigation', { name: en.workspace_label }).firstElementChild).toContainElement(toggle);
    unmount();
    state.page.route.id = '/developers';
    layout(null);
    expect(screen.queryByRole('button', { name: en.browse_drawer_label })).not.toBeInTheDocument();
  });

  it("links the API, for developers, at the foot of every page, with the catalogue's version", () => {
    layout(null);
    const foot = screen.getByRole('contentinfo');
    expect(within(foot).getByRole('link', { name: en.developers_link })).toHaveAttribute('href', '/developers');
    expect(within(foot).getByText(`v${manifest.version}`)).toBeInTheDocument();
    expect(within(foot).getByText(en.footer_version.replace('{version}', manifest.version))).toBeInTheDocument();
  });

  it('says a machine translated page was translated by machine', () => {
    inLocale('es');
    layout(null);
    expect(screen.getByRole('note')).toHaveTextContent(es.machine_translation_notice);
  });

  it("puts the profile menu in the bar once signed in: the accounts' pages, and signing out here", () => {
    layout(USER);
    const bar = screen.getByRole('navigation', { name: en.workspace_label });
    const profile = screen.getByLabelText(en.profile_button_label.replace('{name}', 'Ulenar'));
    expect(profile).toHaveAccessibleName(en.profile_button_label.replace('{name}', 'Ulenar'));
    expect(bar.lastElementChild).toBe(profile.closest('details'));
    const link = (name: string) => screen.getByRole('link', { name, hidden: true });
    // The accounts' pages, with the way back to this one; not the admin pages, gone to on purpose.
    const back = `?next=${encodeURIComponent('https://catalogue.example.org/')}&from=catalogue`;
    expect(link(en.profile_link)).toHaveAttribute('href', `${SITE}/profile${back}`);
    expect(link(en.subscription_link)).toHaveAttribute('href', `${SITE}/subscription${back}`);
    expect(screen.queryByRole('link', { name: en.admin_link, hidden: true })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.sign_out, hidden: true }).closest('form')).toHaveAttribute(
      'action',
      '/sign-out',
    );
    expect(screen.queryByRole('link', { name: en.sign_in_register })).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('links the admin pages for an admin, and says whom an admin views the site as, stopped at the accounts', () => {
    layout({ name: 'Ulenar', admin: true, impersonated: true });
    expect(screen.getByRole('link', { name: en.admin_link, hidden: true })).toHaveAttribute('href', `${SITE}/admin`);
    const banner = screen.getByRole('status');
    expect(banner).toHaveTextContent(en.impersonation_banner.replace('{name}', 'Ulenar'));
    expect(screen.getByRole('link', { name: en.impersonation_stop_at_accounts })).toHaveAttribute('href', SITE);
  });
});

describe('the error page', () => {
  it('says there is no page for a 404, and apologises for anything else', () => {
    state.page.status = 404;
    render(Error);
    expect(screen.getByText(en.error_not_found)).toBeInTheDocument();
    state.page.status = 500;
    render(Error);
    expect(screen.getByText(en.error_other)).toBeInTheDocument();
  });
});
