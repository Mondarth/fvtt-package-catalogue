import { E2E_ADMIN, FAKE_PROVIDER_URL } from '../environment.js';
import { expect, test } from '../fixtures.js';
import { messagesOf } from '../messages.js';
import { profileButton, signOut } from '../profile-menu.js';

import type { Page, TestInfo } from '@playwright/test';

const en = messagesOf('en');
const fill = (message: string, values: Record<string, string>) =>
  Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), message);

/** A user's name with the providers, unique to the test and the browser, as every browser runs every test at once. */
const nameFor = (who: string, info: TestInfo) =>
  `${who}-${info.project.name}-${String(info.workerIndex)}-${String(Date.now())}`;

/**
 * Has the Patreon stand-in say a user pledges so much to the catalogue's campaign.
 *
 * @param page - The page, whose request context reaches the stand-in
 * @param name - The user, as the stand-in knows them
 * @param cents - What they pledge, in pence
 * @param status - Their status
 */
async function pledge(page: Page, name: string, cents: number, status = 'active_patron', tiers?: string) {
  const asked = new URLSearchParams({ status, cents: String(cents), ...(tiers !== undefined && { tiers }) });
  await page.request.get(`${FAKE_PROVIDER_URL}/patreon/${name}?${asked.toString()}`);
}

/** What a pledge of a tier the seed maps says it gives. */
const GIVES_APPS = fill(en.subscription_patreon_subscribed, { services: 'Apps' });

/**
 * Signs in, through the test provider, as a user it knows by name, who is the same name with the Patreon stand-in.
 *
 * @param page - The page
 * @param name - The user
 * @param provider - The provider to sign in with
 */
async function signInAs(page: Page, name: string, provider = 'Test provider') {
  await page.goto(`${FAKE_PROVIDER_URL}/as/${name}`);
  await page.goto('/');
  await page.getByRole('button', { name: en.sign_in_with.replace('{provider}', provider) }).click();
  await expect(profileButton(page)).toBeVisible();
}

const patreonOf = (page: Page) => page.getByRole('region', { name: en.subscription_patreon_heading });

test('a patron links Patreon, is subscribed by their pledge, sees it change, and unlinks it', async ({
  page,
}, info) => {
  const name = nameFor('pat', info);
  await pledge(page, name, 500);
  await signInAs(page, name);
  await page.goto('/subscription');
  const patreon = patreonOf(page);
  await expect(patreon).toContainText(en.subscription_patreon_intro);
  await expect(patreon).toContainText(fill(en.subscription_patreon_tier, { tier: 'Supporter', services: 'Apps' }));
  await expect(page.getByText(en.subscription_none)).toBeVisible();

  await patreon.getByRole('button', { name: en.subscription_patreon_link }).click();
  await expect(patreon.getByRole('status')).toHaveText(en.subscription_patreon_done_linked);
  await expect(patreon).toContainText(GIVES_APPS);
  await expect(page.getByText(en.subscription_by_patreon)).toBeVisible();

  // A pledge of no tier counts as the lowest it reaches.
  await pledge(page, name, 350, 'active_patron', '');
  await patreon.getByRole('button', { name: en.subscription_patreon_check }).click();
  await expect(patreon.getByRole('status')).toHaveText(en.subscription_patreon_done_checked);
  await expect(patreon).toContainText(GIVES_APPS);

  // A pledge cut below every tier is seen once Patreon is asked again.
  await pledge(page, name, 200);
  await patreon.getByRole('button', { name: en.subscription_patreon_check }).click();
  await expect(patreon.getByRole('status')).toHaveText(en.subscription_patreon_done_checked);
  await expect(patreon).toContainText(en.subscription_patreon_no_services);
  await expect(page.getByText(en.subscription_none)).toBeVisible();

  await patreon.getByRole('button', { name: en.subscription_patreon_unlink }).click();
  await expect(patreon.getByRole('status')).toHaveText(en.subscription_patreon_done_unlinked);
  await expect(patreon.getByRole('button', { name: en.subscription_patreon_link })).toBeVisible();
});

test.describe('Patreon refusing', () => {
  // The browser reports the form's 400, for unlinking the only way to sign in, as an error.
  test.use({ allowedConsoleErrors: [/status of 400/] });

  test("one Patreon account is one user's alone", async ({ page }, info) => {
    const patron = nameFor('owner', info);
    await pledge(page, patron, 500);
    await signInAs(page, patron, 'Patreon');
    await signOut(page);

    // Another user, signed in another way, tries to link the same Patreon account.
    await signInAs(page, nameFor('other', info));
    await page.goto(`${FAKE_PROVIDER_URL}/as/${patron}`);
    await page.goto('/subscription');
    await patreonOf(page).getByRole('button', { name: en.subscription_patreon_link }).click();
    await expect(patreonOf(page).getByRole('alert')).toHaveText(en.subscription_patreon_error_taken);
  });

  test('signing in with Patreon links it, and a patron is subscribed at once', async ({ page }, info) => {
    const name = nameFor('patsign', info);
    await pledge(page, name, 300);
    await signInAs(page, name, 'Patreon');
    await page.goto('/subscription');
    await expect(patreonOf(page)).toContainText(GIVES_APPS);
    // It is how they sign in alone, so it cannot be unlinked.
    await patreonOf(page).getByRole('button', { name: en.subscription_patreon_unlink }).click();
    await expect(patreonOf(page).getByRole('alert')).toHaveText(en.subscription_patreon_error_only);
  });
});

test('what Patreon last said still counts while it cannot be asked', async ({ page }, info) => {
  const name = nameFor('outage', info);
  await pledge(page, name, 500);
  await signInAs(page, name, 'Patreon');
  // Patreon answers once, and then cannot be asked.
  await page.goto('/subscription');
  await expect(patreonOf(page)).toContainText(GIVES_APPS);
  await page.request.get(`${FAKE_PROVIDER_URL}/patreon-down/${name}`);
  await patreonOf(page).getByRole('button', { name: en.subscription_patreon_check }).click();
  await expect(patreonOf(page)).toContainText(GIVES_APPS);
  await expect(patreonOf(page)).toContainText(en.subscription_patreon_unreachable);
});

test('an admin lists the tiers, sets what one gives, and sees what Patreon said of a patron', async ({
  page,
}, info) => {
  const name = nameFor('seen', info);
  await pledge(page, name, 500);
  await signInAs(page, name, 'Patreon');
  // Their own use of the site asks Patreon; the admin's page shows what was kept.
  await page.goto('/subscription');
  await expect(patreonOf(page)).toContainText(GIVES_APPS);
  await page.goto('/profile');
  const handle = (await page.locator('code').first().textContent())?.trim() ?? '';
  await signOut(page);

  await signInAs(page, E2E_ADMIN);
  await page.goto('/admin/subscriptions');
  const tiers = page.getByRole('region', { name: en.admin_patreon_heading });
  // Listed with the creator's token, which Patreon first refreshes.
  await tiers.getByRole('button', { name: en.admin_patreon_tiers_fetch }).click();
  await expect(page.getByRole('status')).toHaveText(en.admin_done_patreon);
  await expect(tiers.getByRole('row')).toHaveCount(4);
  // The tier no patron can choose now, which no other test counts on.
  const founder = tiers.getByRole('row').filter({ hasText: 'Founder' });
  await expect(founder).toContainText(en.admin_patreon_tier_unpublished);
  await founder.getByRole('checkbox', { name: 'AIDE', exact: true }).check();
  await founder.getByRole('button', { name: fill(en.admin_patreon_tier_save_named, { tier: 'Founder' }) }).click();
  await expect(page.getByRole('status')).toHaveText(en.admin_done_patreon_tier);
  await expect(
    page
      .getByRole('region', { name: en.admin_patreon_heading })
      .getByRole('row')
      .filter({ hasText: 'Founder' })
      .getByRole('checkbox', { name: 'AIDE', exact: true }),
  ).toBeChecked();

  await page.goto('/admin/users');
  await page.getByRole('searchbox', { name: en.admin_search_label }).fill(handle);
  await page.getByRole('button', { name: en.admin_search_button }).click();
  await page.getByRole('table').getByRole('link', { name: handle, exact: true }).click();
  await expect(page.getByRole('region', { name: en.admin_subscription_heading })).toContainText(
    fill(en.admin_patreon_subscribes, { services: 'Apps' }),
  );
});
