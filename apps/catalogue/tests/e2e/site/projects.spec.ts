import { readFileSync } from 'node:fs';

import { E2E_ADMIN } from '../../../../accounts/tests/e2e/environment.js';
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
 * Chooses an entry of a node's menu, from the keyboard.
 * @param page - The page
 * @param name - The node's name, as it starts
 * @param choice - The entry
 */
async function choose(page: Page, name: string | RegExp, choice: string): Promise<void> {
  await page
    .getByRole('treeitem', { name: typeof name === 'string' ? new RegExp(`^${name}`) : name })
    .first()
    .focus();
  await page.keyboard.press('Shift+F10');
  await page.getByRole('menuitem', { name: choice }).click();
}

test('a subscriber makes a project, sets up its base from the catalogue, and keeps it', async ({ page }, info) => {
  // The admin, whom the accounts give the catalogue as a subscription does.
  await page.goto(`${FAKE_PROVIDER_URL}/as/${E2E_ADMIN}`);
  await page.goto(`${ACCOUNTS_URL}/?next=${encodeURIComponent(`${E2E_URL}/`)}`);
  await page.getByRole('button', { name: accounts.sign_in_with.replace('{provider}', 'Test provider') }).click();
  await expect(page).toHaveURL(`${E2E_URL}/`);

  // Made, it opens above the list; renamed, it is this run's own.
  await choose(page, en.projects_heading, en.projects_new);
  const panel = page.getByRole('region', { name: /^Project \d+/ });
  await expect(panel).toContainText(`· ${en.project_base}`);
  const name = `Table ${info.project.name} ${String(Date.now())}`;
  const made = (await panel.getByRole('heading', { level: 2 }).textContent())?.replace(/·.*/, '').trim() ?? '';
  await choose(page, made, en.project_rename);
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  const project = page.getByRole('region', { name: new RegExp(`^${name}`) });
  await expect(project).toBeVisible();

  // Its base: a Foundry VTT build, the game system and a module from the list, at the versions chosen.
  await project.getByRole('combobox', { name: en.setup_core }).selectOption('14.368');
  const list = page.getByRole('region', { name: en.browse_list_heading });
  await list.getByRole('button', { name: /^Use as game system.*Dungeons & Dragons/ }).click();
  await list.getByRole('button', { name: /^Add to project.*E2E module/ }).click();
  await expect(project.getByRole('heading', { name: en.setup_modules.replace('{count}', '1') })).toBeVisible();
  await project.getByRole('button', { name: en.project_save }).click();
  await expect(page.getByText(en.project_saved.replace('{name}', name))).toBeVisible();

  // Kept: opened again after reloading, as it was saved.
  await page.reload();
  await choose(page, name, en.project_open);
  await expect(project.getByRole('combobox', { name: en.setup_core })).toHaveValue('14.368');
  await expect(project.getByRole('combobox', { name: 'Version of Dungeons & Dragons Fifth Edition' })).toHaveValue(
    '5.2.4',
  );
  await expect(project.getByRole('combobox', { name: 'Version of E2E module' })).toBeVisible();

  // A hypothetical starts as the base, and opens.
  await choose(page, name, en.project_new_hypothetical);
  await expect(project).toContainText(/· Hypothetical \d+/);
  await expect(project.getByRole('combobox', { name: en.setup_core })).toHaveValue('14.368');

  // Planned: the best available fit found, whatever the catalogue holds, then reset.
  const hypothetical =
    (await project.getByRole('heading', { level: 2 }).textContent())?.replace(/.*·/, '').trim() ?? '';
  await project.getByRole('button', { name: en.plan_find }).click();
  await expect(page.getByText(en.plan_made.replace('{name}', hypothetical))).toBeVisible();
  await expect(project.getByRole('button', { name: en.plan_again })).toBeVisible();
  await project.getByRole('button', { name: en.plan_reset_button }).click();
  await expect(page.getByText(en.plan_reset.replace('{name}', hypothetical))).toBeVisible();
  await expect(project.getByRole('button', { name: en.plan_find })).toBeVisible();

  // Deleted, it is gone, and back again on Undo.
  await choose(page, name, en.project_delete);
  await expect(page.getByRole('treeitem', { name: new RegExp(`^${name}`) })).toHaveCount(0);
  await page.getByRole('button', { name: en.saved_filter_undo }).click();
  await expect(page.getByRole('treeitem', { name: new RegExp(`^${name}`) })).toBeVisible();
});

test('someone without a subscription is told projects are a subscriber’s, and cannot make one', async ({
  page,
}, info) => {
  await page.goto(`${FAKE_PROVIDER_URL}/as/projects-${info.project.name}-${String(Date.now())}`);
  await page.goto(`${ACCOUNTS_URL}/?next=${encodeURIComponent(`${E2E_URL}/`)}`);
  await page.getByRole('button', { name: accounts.sign_in_with.replace('{provider}', 'Test provider') }).click();
  await expect(page.getByText(en.projects_subscribe)).toBeVisible();
  await page.getByRole('treeitem', { name: new RegExp(`^${en.projects_heading}`) }).focus();
  await page.keyboard.press('Shift+F10');
  await expect(page.getByRole('menuitem', { name: en.projects_new })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Add to project/ })).toHaveCount(0);
});
