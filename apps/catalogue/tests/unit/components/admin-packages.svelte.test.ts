import { render, screen, within } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';

import AdminPackages from '../../../src/routes/admin/packages/+page.svelte';
import { messagesOf } from '../support/messages.js';

import type { ActionData, PageData } from '../../../src/routes/admin/packages/$types.js';

const en = messagesOf('en');

type Data = PageData;
type Pkg = Data['packages'][number];

const pkg = (id: string, change: Partial<Pkg> = {}): Pkg => ({
  type: 'module',
  id,
  key: `module:${id}`,
  title: id.toUpperCase(),
  listing: 'offered',
  ownManifestHost: null,
  visibility: null,
  effective: 'public',
  ...change,
});

const DATA: Data = {
  // The layout's.
  signedIn: null,
  accountsSite: 'https://accounts.example.org',
  search: '',
  visibility: '',
  set: '',
  page: 1,
  pages: 1,
  total: 5,
  done: false,
  packages: [
    pkg('midi-qol'),
    pkg('babonus', { listing: 'archived', effective: 'protected' }),
    pkg('gone', { listing: 'delisted', effective: 'protected' }),
    pkg('emma', { title: null, listing: 'absent', ownManifestHost: 'raw.githubusercontent.com' }),
    pkg('home-brew', { listing: 'absent', ownManifestHost: 'foundry.example.org', effective: 'protected' }),
  ],
  changes: [],
};

const show = (data: Partial<Data> = {}, form: ActionData = null) =>
  render(AdminPackages, { data: { ...DATA, ...data }, form, params: {} });

const row = (title: string) => {
  const cell = screen.getByRole('rowheader', { name: new RegExp(`^${title}`) });
  const found = cell.closest('tr');
  if (found === null) throw new Error(`No row for ${title}`);
  return within(found);
};

describe('the admin packages page', () => {
  it('shows each package, where the listing has it, its own manifest, and why it has its visibility', () => {
    show();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(en.admin_packages_heading);
    expect(screen.getByText(en.admin_packages_count.replace('{total}', '5'))).toBeInTheDocument();
    expect(row('MIDI-QOL').getByText(en.admin_listing_offered)).toBeInTheDocument();
    expect(row('MIDI-QOL').getByText(en.admin_default_listed)).toBeInTheDocument();
    expect(row('BABONUS').getByText(en.admin_default_archived)).toBeInTheDocument();
    expect(row('GONE').getByText(en.admin_default_delisted)).toBeInTheDocument();
    // No title: its ID.
    expect(row('emma').getByText(en.admin_default_forge)).toBeInTheDocument();
    expect(row('emma').getByText('raw.githubusercontent.com')).toBeInTheDocument();
    expect(row('HOME-BREW').getByText(en.admin_default_other)).toBeInTheDocument();
    // Its visibility, apart from the choices of a change to it.
    expect(row('HOME-BREW').getAllByRole('cell')[2]).toHaveTextContent(
      `${en.admin_visibility_protected} ${en.admin_default_other}`,
    );
    expect(row('MIDI-QOL').getByText('—')).toBeInTheDocument();
    expect(screen.getByText(en.admin_changes_none)).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('offers each a change of visibility, with a note, coming back to the search it was made from', () => {
    show({
      search: 'emma',
      visibility: 'private',
      set: 'set',
      page: 2,
      pages: 3,
      packages: [pkg('emma', { visibility: 'private', effective: 'private' })],
    });
    const emma = row('EMMA');
    expect(emma.getByText(en.admin_visibility_set)).toBeInTheDocument();
    const choice = emma.getByRole('combobox', { name: en.admin_change_label.replace('{title}', 'EMMA') });
    expect(choice).toHaveValue('private');
    expect(emma.getByRole('textbox', { name: en.admin_note_label.replace('{title}', 'EMMA') })).toHaveAttribute(
      'name',
      'note',
    );
    const form = choice.closest('form');
    expect(form).toHaveAttribute('action', '?/visibility');
    expect(form?.querySelector('input[name="back"]')).toHaveValue('q=emma&visibility=private&set=set&page=2');
    expect(form?.querySelector('input[name="type"]')).toHaveValue('module');
    expect(form?.querySelector('input[name="id"]')).toHaveValue('emma');
    // The search's own fields keep it.
    expect(screen.getByRole('searchbox')).toHaveValue('emma');
    // From page to page, keeping the search.
    const pages = within(screen.getByRole('navigation'));
    const previous = pages.getByRole('button', { name: en.admin_page_previous });
    expect(previous).toHaveAttribute('value', '1');
    const kept = [...(previous.closest('form')?.querySelectorAll('input[type="hidden"]') ?? [])].map(input =>
      [input.getAttribute('name'), input.getAttribute('value')].join('='),
    );
    expect(kept).toEqual(['q=emma', 'visibility=private', 'set=set']);
    expect(pages.getByRole('button', { name: en.admin_page_next })).toHaveAttribute('value', '3');
    expect(pages.getByText(en.admin_page_of.replace('{page}', '2').replace('{pages}', '3'))).toBeInTheDocument();
  });

  it('on the first page, comes back to it, with no link to one before, nor after the last', () => {
    show({ pages: 2, packages: [pkg('emma')] });
    expect(document.querySelector('input[name="back"]')).toHaveValue('');
    const pages = within(screen.getByRole('navigation'));
    expect(pages.queryByRole('button', { name: en.admin_page_previous })).not.toBeInTheDocument();
    expect(pages.getByRole('button', { name: en.admin_page_next })).toHaveAttribute('value', '2');
  });

  it('says when none matches, when a change was saved, and when one was refused', () => {
    const { unmount } = show({ packages: [], total: 0, done: true });
    expect(screen.getByText(en.admin_packages_none)).toBeInTheDocument();
    expect(screen.getByText(en.admin_done)).toBeInTheDocument();
    unmount();
    const refused = show({}, { problem: 'invalid' });
    expect(screen.getByText(en.admin_problem_invalid)).toBeInTheDocument();
    refused.unmount();
    show({ done: true }, { problem: 'unknown', key: 'module:nobody' });
    expect(screen.getByText(en.admin_problem_unknown.replace('{key}', 'module:nobody'))).toBeInTheDocument();
    expect(screen.queryByText(en.admin_done)).not.toBeInTheDocument();
  });

  it('lists the latest changes: when, by whom, to what, from what, and why', () => {
    show({
      changes: [
        {
          id: 2,
          at: '2026-12-03T09:00:00.000Z',
          actorId: 'user-ada',
          subject: 'module:emma',
          before: 'protected',
          after: null,
          note: 'Back to its default',
        },
        {
          id: 1,
          at: '2026-12-03T08:00:00.000Z',
          actorId: 'user-ada',
          subject: null,
          before: null,
          after: 'public',
          note: null,
        },
      ],
    });
    const changes = within(screen.getAllByRole('table')[1] ?? document.body);
    const [, newest, oldest] = changes.getAllByRole('row');
    expect(newest).toHaveTextContent('user-ada');
    expect(newest).toHaveTextContent('module:emma');
    expect(newest).toHaveTextContent(
      `${en.admin_visibility_protected}${en.admin_visibility_default}Back to its default`,
    );
    expect(oldest).toHaveTextContent(`—${en.admin_visibility_default}${en.admin_visibility_public}`);
  });
});
