import { expect, test } from '../fixtures.js';
import { ACCOUNTS_URL, E2E_URL } from '../environment.js';
import { messagesOf } from '../messages.js';

const en = messagesOf('en');

test('the home page is the catalogue, browsed, and the bar sends a visitor to sign in at the accounts', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveTitle(en.site_title);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  // Its site's colour, among the design tokens', is the catalogue's.
  await expect(page.locator('html')).toHaveAttribute('data-site', 'catalogue');
  await expect(page.getByRole('heading', { level: 1, name: en.site_title })).toBeAttached();
  await expect(page.getByRole('note')).toHaveCount(0);
  await expect(page.getByRole('link', { name: en.sign_in_register })).toHaveAttribute(
    'href',
    `${ACCOUNTS_URL}/?next=${encodeURIComponent(`${E2E_URL}/`)}`,
  );
  // The search and filters in the drawer, its toggle at the bar's start, and the packages beside it.
  const drawer = page.getByRole('complementary', { name: en.browse_drawer_label });
  await expect(drawer.getByRole('search', { name: en.browse_form_label })).toBeVisible();
  await page.getByRole('button', { name: en.browse_drawer_label }).click();
  await expect(drawer).toBeHidden();
  await page.getByRole('button', { name: en.browse_drawer_label }).click();
  const list = page.getByRole('region', { name: en.browse_list_heading });
  await expect(list.getByRole('heading', { level: 3 })).toHaveText(['Dungeons & Dragons Fifth Edition', 'E2E module']);
  // What signing in gives, above the list: its link signs in, then goes on to claim the free month.
  const banner = page.getByRole('region', { name: en.sign_in_banner_heading });
  await expect(banner.getByRole('link', { name: en.sign_in_banner_claim })).toHaveAttribute(
    'href',
    `${ACCOUNTS_URL}/?next=${encodeURIComponent(`/subscription?next=${encodeURIComponent(`${E2E_URL}/`)}&from=catalogue`)}`,
  );
  // The Terms, what is stored, and the API, at the foot of the page, the accounts' with the way back here.
  const foot = page.getByRole('contentinfo');
  const back = `?next=${encodeURIComponent(`${E2E_URL}/`)}&from=catalogue`;
  await expect(foot.getByRole('link', { name: en.privacy_link })).toHaveAttribute(
    'href',
    `${ACCOUNTS_URL}/privacy${back}`,
  );
  await expect(foot.getByRole('link', { name: en.terms_link })).toHaveAttribute('href', `${ACCOUNTS_URL}/terms${back}`);
  await expect(foot.getByRole('link', { name: en.developers_link })).toHaveAttribute('href', '/developers');
});

test('a search finds packages, and a package opened shows the version chosen', async ({ page }) => {
  await page.goto('/');
  const drawer = page.getByRole('complementary', { name: en.browse_drawer_label });
  await drawer.getByRole('searchbox', { name: en.browse_search }).fill('e2e');
  await drawer.getByRole('button', { name: en.browse_apply }).click();
  await expect(page).toHaveURL(/\?q=e2e/);
  const list = page.getByRole('region', { name: en.browse_list_heading });
  await expect(list.getByRole('heading', { level: 3 })).toHaveText(['E2E module']);
  // The newest version, as the listing gives it: the catalogue could not read its manifest.
  await list.getByRole('button', { name: 'E2E module' }).click();
  const details = list.getByRole('region', { name: 'E2E module 1.1.0' });
  await expect(details).toContainText('14 or later');
  await expect(details).toContainText(en.details_requires_unknown);
  // The one read from its manifest, with what it needs.
  await list
    .getByRole('combobox', { name: en.browse_version_label.replace('{title}', 'E2E module') })
    .selectOption('1.0.0');
  await expect(list.getByRole('region', { name: 'E2E module 1.0.0' })).toContainText('13 or later, verified on 14');
  await expect(list.getByRole('region', { name: 'E2E module 1.0.0' })).toContainText('lib-wrapper');
  // A search that finds nothing says so, with the way back to everything.
  await drawer.getByRole('searchbox', { name: en.browse_search }).fill('nothing at all');
  await drawer.getByRole('button', { name: en.browse_apply }).click();
  await expect(list.getByText(en.browse_none)).toBeVisible();
  await list.getByRole('link', { name: en.browse_clear }).click();
  await expect(page).toHaveURL(`${E2E_URL}/`);
  await expect(list.getByRole('heading', { level: 3 })).toHaveCount(2);
});

test('every page has the logo, linking home, and the icons', async ({ page, request }) => {
  await page.goto('/developers');
  await page.getByRole('link', { name: en.home_link }).click();
  await expect(page.getByRole('search', { name: en.browse_form_label })).toBeVisible();
  for (const icon of await page.locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]').all()) {
    const href = (await icon.getAttribute('href')) ?? '';
    expect((await request.get(href)).status(), href).toBe(200);
  }
});

test('the API page introduces the catalogue and lists its endpoints, from the foot of the home page', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('link', { name: en.developers_link }).click();
  await expect(page).toHaveURL(/\/developers$/);
  await expect(page.getByRole('heading', { level: 1, name: en.developers_heading })).toBeVisible();
  const endpoints = page.getByRole('region', { name: en.endpoints_heading }).getByRole('listitem');
  await expect(endpoints).toHaveCount(7);
  await expect(endpoints.first()).toContainText('POST');
  await expect(endpoints.first()).toContainText('/api/v2/lookup');
  await expect(endpoints.first()).toContainText(en.endpoint_callers_module);
  await expect(endpoints.nth(1)).toContainText('GET');
  await expect(endpoints.last()).toContainText('/api/v2/me');
  await expect(page.getByText(en.developers_auth)).toBeVisible();
});

test('the pages that moved to the accounts are sent there, with their query', async ({ request }) => {
  for (const path of ['/profile', '/subscription?checkout=done', '/privacy', '/admin/users', '/device?user_code=X']) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(308);
    expect(response.headers().location).toBe(`${ACCOUNTS_URL}${path}`);
  }
});

test.describe('a page that does not exist', () => {
  // The browser reports the page's own 404 as an error.
  test.use({ allowedConsoleErrors: [/status of 404/] });

  test('says so', async ({ page }) => {
    const response = await page.goto('/no-such-page');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Error 404' })).toBeVisible();
    await expect(page.getByText(en.error_not_found)).toBeVisible();
  });
});
