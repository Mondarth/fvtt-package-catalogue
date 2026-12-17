import { render, screen, within } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';

import Forget from '../../../src/routes/admin/forget/+page.svelte';
import { messagesOf } from '../support/messages.js';

const en = messagesOf('en');
const fill = (message: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, String(value)), message);

/**
 * Renders the page, with what the form gave back.
 *
 * @param form - What forgetting came to, or why it was refused
 */
function show(form: unknown = null) {
  render(Forget, { data: {}, form, params: {} } as never);
}

describe('the forget page', () => {
  it('asks for an address, or a provider and an account, a note, and to confirm, to forget them', () => {
    show();
    expect(screen.getByRole('heading', { level: 1, name: en.admin_forget_heading })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: en.admin_forget_email })).toHaveAttribute('type', 'email');
    const providers = screen.getByRole('combobox', { name: en.admin_forget_provider });
    expect(
      within(providers)
        .getAllByRole('option')
        .map(option => option.textContent),
    ).toEqual(expect.arrayContaining([en.admin_forget_provider_none, 'GitHub', 'Google', 'Discord', 'Patreon']));
    expect(screen.getByRole('textbox', { name: en.admin_forget_account })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: en.admin_forget_note })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: en.admin_forget_confirm })).toBeRequired();
    const button = screen.getByRole('button', { name: en.admin_forget_button });
    expect(button.closest('form')).toHaveAttribute('action', '?/forget');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('says what each detail came to', () => {
    show({
      results: [
        { detail: 'one@example.test', kind: 'email', outcome: 'forgotten', introductoryClaimed: ['catalogue'] },
        { detail: '42', kind: 'account', provider: 'github', outcome: 'forgotten', introductoryClaimed: [] },
        { detail: 'two@example.test', kind: 'email', outcome: 'in-use', introductoryClaimed: [] },
        { detail: 'three@example.test', kind: 'email', outcome: 'unknown', introductoryClaimed: [] },
        {
          detail: '7',
          kind: 'account',
          provider: 'discord',
          outcome: 'purchases-refused',
          introductoryClaimed: [],
          purchasesRefusedAt: '2026-11-20T00:00:00.000Z',
        },
      ],
    });
    const found = screen.getByRole('status');
    const items = within(found).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent(fill(en.admin_forget_outcome_forgotten_claims, { services: 'catalogue' }));
    expect(items[1]).toHaveTextContent('GitHub: 42');
    expect(items[1]).toHaveTextContent(en.admin_forget_outcome_forgotten);
    expect(items[2]).toHaveTextContent(en.admin_forget_outcome_in_use);
    expect(items[3]).toHaveTextContent(en.admin_forget_outcome_unknown);
    expect(items[4]).toHaveTextContent('Discord: 7');
    expect(items[4]).toHaveTextContent(en.admin_forget_outcome_purchases_refused.split('{date}')[0] ?? '');
  });

  it('says why it was refused, by the field, keeping what was given', () => {
    show({ problem: 'email', email: 'nobody', provider: 'github', accountId: '42', note: 'Asked' });
    expect(screen.getByRole('textbox', { name: en.admin_forget_email })).toHaveValue('nobody');
    expect(screen.getByRole('textbox', { name: en.admin_forget_email })).toHaveAccessibleDescription(
      en.admin_forget_problem_email,
    );
    expect(screen.getByRole('combobox', { name: en.admin_forget_provider })).toHaveValue('github');
    expect(screen.getByRole('textbox', { name: en.admin_forget_account })).toHaveValue('42');
    expect(screen.getByRole('textbox', { name: en.admin_forget_note })).toHaveValue('Asked');
  });

  it.each([
    ['provider', 'admin_forget_provider', 'combobox', en.admin_forget_problem_provider],
    ['accountId', 'admin_forget_account', 'textbox', en.admin_forget_problem_account],
    ['note', 'admin_forget_note', 'textbox', fill(en.admin_forget_problem_note, { max: 500 })],
  ] as const)('says what is wrong with the %s, on its field', (problem, label, role, said) => {
    show({ problem, email: '', provider: '', accountId: '', note: '' });
    expect(screen.getByRole(role, { name: en[label] })).toHaveAccessibleDescription(said);
  });

  it.each([
    ['nothing', 'admin_forget_problem_nothing'],
    ['confirm', 'admin_forget_problem_confirm'],
  ] as const)('says so for %s, above the form', (problem, key) => {
    show({ problem, email: '', provider: '', accountId: '', note: '' });
    expect(screen.getByText(en[key])).toBeInTheDocument();
  });
});
