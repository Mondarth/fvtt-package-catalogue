import { readFileSync } from 'node:fs';

import { expect, test } from '../fixtures.js';
import { ACCOUNTS_URL, E2E_URL, FAKE_PROVIDER_URL } from '../environment.js';
import { messagesOf } from '../messages.js';

import type accountsEn from '../../../../accounts/messages/en.json';
import type { Page } from '@playwright/test';

const en = messagesOf('en');
const accounts = JSON.parse(
  readFileSync(new URL('../../../../accounts/messages/en.json', import.meta.url), 'utf8'),
) as typeof accountsEn;

/**
 * Chooses an entry of a saved filter's menu, from the keyboard.
 * @param page - The page
 * @param name - The filter's name
 * @param choice - The entry
 */
async function choose(page: Page, name: string, choice: string): Promise<void> {
  await page.getByRole('treeitem', { name: new RegExp(`^${name}`) }).focus();
  await page.keyboard.press('Shift+F10');
  await page.getByRole('menuitem', { name: choice }).click();
}

test('someone signed in saves a filter, renames it, applies it, deletes it, undoably, and restores it', async ({
  page,
}, info) => {
  const name = `filters-${info.project.name}-${String(info.workerIndex)}-${String(Date.now())}`;
  await page.goto(`${FAKE_PROVIDER_URL}/as/${name}`);
  await page.goto(`${ACCOUNTS_URL}/?next=${encodeURIComponent(`${E2E_URL}/`)}`);
  await page.getByRole('button', { name: accounts.sign_in_with.replace('{provider}', 'Test provider') }).click();
  await expect(page).toHaveURL(`${E2E_URL}/`);

  // Their own part of the catalogue, above the filters; without a subscription, projects say they are a subscriber's.
  const yours = page.getByRole('tree', { name: en.your_panel_label });
  await expect(yours).toBeVisible();
  await expect(page.getByText(en.projects_subscribe)).toBeVisible();

  // What is entered is saved, applied or not.
  const drawer = page.getByRole('complementary', { name: en.browse_drawer_label });
  await drawer.getByRole('searchbox', { name: en.browse_search }).fill('e2e');
  await drawer.getByRole('button', { name: en.browse_save, exact: true }).click();
  await expect(page.getByText(en.saved_filter_saved.replace('{name}', 'Saved Filter 1'))).toBeVisible();
  await expect(page.getByRole('treeitem', { name: /^Saved Filter 1/ })).toBeVisible();

  // Renamed in place.
  await choose(page, 'Saved Filter 1', en.saved_filter_rename);
  await page.keyboard.type('Mine');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('treeitem', { name: /^Mine/ })).toBeVisible();

  // Applied, from elsewhere: its search entered and applied.
  await page.goto(`${E2E_URL}/?type=system`);
  await choose(page, 'Mine', en.saved_filter_apply);
  await expect(page).toHaveURL(`${E2E_URL}/?q=e2e`);
  await expect(drawer.getByRole('searchbox', { name: en.browse_search })).toHaveValue('e2e');
  await expect(
    page.getByRole('region', { name: en.browse_list_heading }).getByRole('heading', { level: 3 }),
  ).toHaveText(['E2E module']);

  // Deleted, then undone; deleted again, and kept so on reloading.
  await choose(page, 'Mine', en.saved_filter_delete);
  await expect(page.getByRole('treeitem', { name: /^Mine/ })).toHaveCount(0);
  await page.getByRole('button', { name: en.saved_filter_undo }).click();
  await expect(page.getByRole('treeitem', { name: /^Mine/ })).toBeVisible();
  await choose(page, 'Mine', en.saved_filter_delete);
  await expect(page.getByRole('treeitem', { name: /^Mine/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('treeitem', { name: /^Saved filters/ })).toContainText(en.saved_filters_none);

  // Deleted in the last day, it is offered to restore, from the saved filters' own menu.
  await choose(page, 'Saved filters', en.saved_filters_restore);
  const dialog = page.getByRole('dialog', { name: en.restore_heading });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: en.restore_button_label.replace('{name}', 'Mine') }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('treeitem', { name: /^Mine/ })).toBeVisible();
  await expect(page.getByText(en.saved_filter_restored.replace('{name}', 'Mine'))).toBeVisible();
});

test('a visitor not signed in cannot save a filter, and is told why', async ({ page }) => {
  await page.goto('/');
  const save = page.getByRole('button', { name: en.browse_save, exact: true });
  await expect(save).toBeDisabled();
  await expect(save).toHaveAccessibleDescription(en.browse_save_sign_in);
  await expect(page.getByRole('tree', { name: en.your_panel_label })).toHaveCount(0);
});
