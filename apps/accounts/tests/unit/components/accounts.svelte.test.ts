import { CATALOGUE_STORED } from '@mondarth/catalogue-internal-contract';
import { render, screen, within } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';

import { STORED } from '../../../src/lib/stored.js';
import Privacy from '../../../src/routes/privacy/+page.svelte';
import Profile from '../../../src/routes/profile/+page.svelte';
import { inLocale } from '../support/locale.js';
import { messagesOf } from '../support/messages.js';

const en = messagesOf('en');

/** The value a description list gives for a term. */
const valueOf = (term: string) => screen.getByText(term, { selector: 'dt' }).nextElementSibling;
const es = messagesOf('es');

describe('the "What we store" page', () => {
  /** Every row of the page's tables, its header rows left out. */
  const allRows = () => screen.getAllByRole('table').flatMap(table => within(table).getAllByRole('row').slice(1));

  it('lists everything signing in stores, by where it comes from, what it is for, and how long it is kept', () => {
    render(Privacy);
    expect(screen.getByRole('heading', { level: 1, name: en.privacy_heading })).toBeInTheDocument();
    expect(screen.getByText(en.privacy_intro)).toBeInTheDocument();
    expect(allRows()).toHaveLength(STORED.length + CATALOGUE_STORED.length);

    // Provided by the visitor: directly, through the provider they sign in with, and through their browser; then what
    // we create. Each a table of what, and what for.
    const provided = screen.getByRole('region', { name: en.privacy_provided_heading });
    const places = [
      ['you', en.privacy_provided_you],
      ['provider', en.privacy_provided_provider],
      ['browser', en.privacy_provided_browser],
    ] as const;
    for (const [from, heading] of places) {
      const place = within(provided).getByRole('region', { name: heading });
      expect(within(place).getByRole('heading', { level: 3, name: heading })).toBeInTheDocument();
      const ids = within(place)
        .getAllByRole('row')
        .slice(1)
        .map(row => row.dataset.stored);
      expect(ids, from).toEqual(STORED.filter(item => item.from === from).map(item => item.id));
    }
    const created = screen.getByRole('region', { name: en.privacy_created_heading });
    const ids = within(created)
      .getAllByRole('row')
      .slice(1)
      .map(row => row.dataset.stored);
    expect(ids).toEqual(STORED.filter(item => item.from === 'us').map(item => item.id));

    // Two columns: what, and what it is used for.
    for (const table of screen.getAllByRole('table')) {
      expect(
        within(table)
          .getAllByRole('columnheader')
          .map(cell => cell.textContent),
      ).toEqual([en.privacy_column_what, en.privacy_column_why]);
    }
    // What the catalogue keeps of them, apart.
    const catalogue = screen.getByRole('region', { name: en.privacy_catalogue_heading });
    expect(catalogue).toHaveTextContent(en.privacy_catalogue_intro);
    expect(
      within(catalogue)
        .getAllByRole('row')
        .slice(1)
        .map(row => row.dataset.catalogueStored),
    ).toEqual(CATALOGUE_STORED.map(item => item.id));
    const email = allRows().find(row => row.dataset.stored === 'email');
    expect(email).toHaveTextContent(en.privacy_email_what);
    expect(email).toHaveTextContent(en.privacy_email_why);
    expect(screen.getByRole('region', { name: en.privacy_kept_heading })).toHaveTextContent(en.privacy_kept);
    expect(screen.getByRole('region', { name: en.privacy_cookies_heading })).toHaveTextContent(en.privacy_cookies);
  });

  // Regression: the rows added with the admin pages (role, ban, impersonation, audit log) had no text, as the page's
  // own map of messages lacked them, though the messages were there.
  it('says what each row is, and why it is kept, in its own words', () => {
    render(Privacy);
    const messages: Record<string, string> = en;
    const rows = allRows();
    for (const { id } of STORED) {
      const row = rows.find(candidate => candidate.dataset.stored === id);
      expect(row, id).toHaveTextContent(messages[`privacy_${id}_what`] ?? `no privacy_${id}_what`);
      expect(row, id).toHaveTextContent(messages[`privacy_${id}_why`] ?? `no privacy_${id}_why`);
    }
    for (const { id } of CATALOGUE_STORED) {
      const row = rows.find(candidate => candidate.dataset.catalogueStored === id);
      const key = `privacy_catalogue_${id}`;
      expect(row, id).toHaveTextContent(messages[`${key}_what`] ?? `no ${key}_what`);
      expect(row, id).toHaveTextContent(messages[`${key}_why`] ?? `no ${key}_why`);
    }
  });

  it('is in Spanish for a Spanish visitor', () => {
    inLocale('es');
    render(Privacy);
    expect(screen.getByRole('heading', { level: 1, name: es.privacy_heading })).toBeInTheDocument();
  });
});

describe('the profile page', () => {
  const PROFILE = {
    handle: 'amber-fox-oak-01',
    nickname: null as string | null,
    name: 'Test One',
    email: 'one@example.test',
    image: null as string | null,
    providers: ['github'],
  };

  const profile = (
    data: Partial<{
      profile: typeof PROFILE;
      problem: 'stale' | 'unconfirmed' | 'refund' | 'catalogue' | null;
      saved: boolean;
      deletionBlock: 'dispute' | 'refund' | null;
    }> = {},
    form: unknown = null,
  ) =>
    render(Profile, {
      data: {
        profile: PROFILE,
        problem: null,
        saved: false,
        devices: [],
        signedOut: null,
        impersonated: false,
        deletionBlock: null,
        ...data,
      },
      form,
      params: {},
    } as never);

  it('lets no one delete their profile while a refund is still to be made, or a payment disputed, saying why', () => {
    for (const [block, said] of [
      ['refund', en.delete_blocked_refund],
      ['dispute', en.delete_blocked_dispute],
    ] as const) {
      const { unmount } = profile({ deletionBlock: block });
      const button = screen.getByRole('button', { name: en.delete_button });
      expect(button).toBeDisabled();
      expect(button).toHaveAccessibleDescription(said);
      expect(screen.getByRole('checkbox', { name: en.delete_confirm })).toBeDisabled();
      unmount();
    }
    // Refused by the server too: the reason is said once, beside the button.
    profile({ deletionBlock: 'refund', problem: 'refund' });
    expect(screen.getAllByText(en.delete_blocked_refund)).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('lets them delete it otherwise', () => {
    profile();
    expect(screen.getByRole('button', { name: en.delete_button })).toBeEnabled();
    expect(screen.getByRole('button', { name: en.delete_button })).not.toHaveAccessibleDescription();
  });

  it('shows the user id, the nickname field, and what is stored about them', () => {
    profile();
    expect(screen.getByRole('heading', { level: 1, name: en.profile_heading })).toBeInTheDocument();
    expect(screen.getByText(PROFILE.handle)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: en.nickname_label })).toHaveValue('');
    const stored = screen.getByRole('region', { name: en.profile_stored_heading });
    expect(stored).toHaveTextContent(PROFILE.email);
    expect(stored).toHaveTextContent('GitHub');
    expect(valueOf(en.profile_picture)).toHaveTextContent(en.profile_none);
    expect(within(stored).getByRole('link', { name: en.privacy_link })).toHaveAttribute('href', '/privacy');
    // Signing out is the profile menu's, in the bar, no longer the page's.
    expect(screen.queryByRole('button', { name: en.sign_out })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the nickname set, the picture, and none for no provider', () => {
    profile({ profile: { ...PROFILE, nickname: 'Ulenar', image: 'https://img.test/a.png', providers: [] } });
    expect(screen.getByRole('textbox', { name: en.nickname_label })).toHaveValue('Ulenar');
    const stored = screen.getByRole('region', { name: en.profile_stored_heading });
    expect(stored).toHaveTextContent('https://img.test/a.png');
    expect(valueOf(en.profile_providers)).toHaveTextContent(en.profile_none);
  });

  it('says the nickname was saved', () => {
    profile({ saved: true });
    expect(screen.getByRole('status')).toHaveTextContent(en.nickname_saved);
  });

  it.each([
    ['length', en.nickname_problem_length],
    ['characters', en.nickname_problem_characters],
    ['reserved', en.nickname_problem_reserved],
    ['taken', en.nickname_problem_taken],
  ])('says why a nickname could not be kept: %s, keeping what was typed', (problem, message) => {
    profile({ saved: true }, { given: 'ab', problem });
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('textbox', { name: en.nickname_label })).toHaveValue('ab');
    expect(screen.getByRole('textbox', { name: en.nickname_label })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('asks to confirm deleting the profile, and says why it could not be', () => {
    profile({ problem: 'stale' });
    const deletion = screen.getByRole('region', { name: en.delete_heading });
    expect(within(deletion).getByRole('checkbox', { name: en.delete_confirm })).toBeRequired();
    expect(within(deletion).getByRole('button', { name: en.delete_button }).closest('form')).toHaveAttribute(
      'action',
      '/profile/delete',
    );
    expect(within(deletion).getByRole('alert')).toHaveTextContent(en.delete_stale);
  });

  it('says the profile was kept when the catalogue could not be reached, to try again', () => {
    profile({ problem: 'catalogue' });
    expect(screen.getByRole('alert')).toHaveTextContent(en.delete_catalogue);
  });

  it('asks for the box to be ticked', () => {
    profile({ problem: 'unconfirmed' });
    expect(screen.getByRole('alert')).toHaveTextContent(en.delete_unconfirmed);
  });
});
