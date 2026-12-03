import { isHttpError, isRedirect } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';

import { load as layoutLoad } from '../../../src/routes/admin/+layout.server.js';
import { actions, load } from '../../../src/routes/admin/packages/+page.server.js';
import { fakeEvent } from '../support/event.js';
import { mockStore } from '../support/store.js';

import type { Accounts, AccountUser } from '@mondarth/accounts-contract';
import type { LayoutServerLoadEvent } from '../../../src/routes/admin/$types.js';
import type { PageServerLoadEvent } from '../../../src/routes/admin/packages/$types.js';

const ADA: AccountUser = { id: 'user-ada', handle: 'ada', nickname: null, role: 'admin', impersonated: false };

/** Accounts that say this user, or none, is signed in by the cookie. */
const accountsOf = (user: AccountUser | null) =>
  ({
    userOfSession: vi.fn<Accounts['userOfSession']>(() => Promise.resolve(user ?? undefined)),
  }) as unknown as Accounts;

const SIGNED_IN = { Cookie: 'session=c1' };

/** What SvelteKit's `error` or `redirect` threw, or what the function gave. */
async function outcome(run: () => unknown): Promise<unknown> {
  try {
    return await run();
  } catch (thrown) {
    if (isHttpError(thrown)) return { status: thrown.status };
    if (isRedirect(thrown)) return { status: thrown.status, location: thrown.location };
    throw thrown;
  }
}

describe('the admin pages', () => {
  it('are for admins, as themselves, alone: anyone else is told there is nothing here', async () => {
    const as = (accounts: Accounts | undefined, headers: Record<string, string> = SIGNED_IN) =>
      outcome(() =>
        layoutLoad(fakeEvent<LayoutServerLoadEvent>({ headers, locals: accounts === undefined ? {} : { accounts } })),
      );
    expect(await as(undefined)).toEqual({ status: 404 });
    expect(await as(accountsOf(ADA), {})).toEqual({ status: 404 });
    expect(await as(accountsOf(null))).toEqual({ status: 404 });
    expect(await as(accountsOf({ ...ADA, role: 'user' }))).toEqual({ status: 404 });
    // An admin viewing the site as someone is that someone here.
    expect(await as(accountsOf({ ...ADA, impersonated: true }))).toEqual({ status: 404 });
    expect(await as(accountsOf(ADA))).toEqual({});
  });
});

describe('the admin packages page', () => {
  it('finds the packages the search and filters in its URL ask for, a page at a time, and the latest changes', async () => {
    const store = mockStore();
    store.adminPackages.mockResolvedValue({
      packages: [
        {
          ref: { type: 'module', id: 'emma' },
          title: 'EMMA',
          listing: 'absent',
          ownManifestUrl: 'https://raw.githubusercontent.com/Mondarth/EMMA/main/packages/module/module.json',
          visibility: null,
          effective: 'public',
        },
      ],
      total: 51,
    });
    const at = new Date('2026-12-03T09:00:00.000Z');
    store.adminAudit.mockResolvedValue([
      {
        id: 1,
        at,
        actorId: 'user-ada',
        action: 'package.set-visibility',
        subject: 'module:emma',
        before: { visibility: null },
        after: { visibility: 'public' },
        note: null,
        requestId: 'r',
      },
    ]);
    const result = await load(
      fakeEvent<PageServerLoadEvent>({
        url: 'http://catalogue.test/admin/packages?q=+emma+&visibility=public&set=default&page=2&done=1',
        locals: { store },
      }),
    );
    expect(store.adminPackages).toHaveBeenCalledWith({
      search: 'emma',
      visibility: 'public',
      set: false,
      limit: 50,
      offset: 50,
    });
    expect(store.adminAudit).toHaveBeenCalledWith({ limit: 20 });
    expect(result).toEqual({
      search: 'emma',
      visibility: 'public',
      set: 'default',
      page: 2,
      pages: 2,
      total: 51,
      done: true,
      packages: [
        {
          type: 'module',
          id: 'emma',
          key: 'module:emma',
          title: 'EMMA',
          listing: 'absent',
          ownManifestHost: 'raw.githubusercontent.com',
          visibility: null,
          effective: 'public',
        },
      ],
      changes: [
        {
          id: 1,
          at: at.toISOString(),
          actorId: 'user-ada',
          subject: 'module:emma',
          before: null,
          after: 'public',
          note: null,
        },
      ],
    });
  });

  it('takes what it does not understand in its URL as no filter, and the first page', async () => {
    const store = mockStore();
    const result = await load(
      fakeEvent<PageServerLoadEvent>({
        url: 'http://catalogue.test/admin/packages?visibility=hidden&set=maybe&page=-3',
        locals: { store },
      }),
    );
    expect(store.adminPackages).toHaveBeenCalledWith({ search: '', limit: 50, offset: 0 });
    expect(result).toMatchObject({ search: '', visibility: '', set: '', page: 1, pages: 1, done: false });
    // A page that is no number: the first.
    await load(
      fakeEvent<PageServerLoadEvent>({
        url: 'http://catalogue.test/admin/packages?set=set&page=many',
        locals: { store },
      }),
    );
    expect(store.adminPackages).toHaveBeenLastCalledWith({ search: '', set: true, limit: 50, offset: 0 });
  });

  it('reads a malformed own manifest address as no host, and a change the log holds of another shape as none', async () => {
    const store = mockStore();
    store.adminPackages.mockResolvedValue({
      packages: [
        {
          ref: { type: 'system', id: 'odd' },
          title: null,
          listing: 'absent',
          ownManifestUrl: 'not a url',
          visibility: null,
          effective: 'protected',
        },
        {
          ref: { type: 'system', id: 'plain' },
          title: 'Plain',
          listing: 'offered',
          ownManifestUrl: null,
          visibility: null,
          effective: 'public',
        },
      ],
      total: 2,
    });
    store.adminAudit.mockResolvedValue([
      {
        id: 2,
        at: new Date(0),
        actorId: 'user-ada',
        action: 'package.set-visibility',
        subject: null,
        before: null,
        after: { visibility: 'secret' },
        note: null,
        requestId: null,
      },
    ]);
    const result = await load(
      fakeEvent<PageServerLoadEvent>({ url: 'http://catalogue.test/admin/packages', locals: { store } }),
    );
    expect(result).toMatchObject({
      packages: [
        { key: 'system:odd', ownManifestHost: null },
        { key: 'system:plain', ownManifestHost: null },
      ],
      changes: [{ subject: null, before: null, after: null }],
    });
  });
});

describe('setting a package’s visibility', () => {
  const post = (fields: Record<string, string>, accounts: Accounts = accountsOf(ADA)) => {
    const store = mockStore();
    store.setVisibility.mockResolvedValue({ before: null, after: 'protected' });
    const event = fakeEvent({
      url: 'http://catalogue.test/admin/packages?/visibility',
      method: 'POST',
      headers: { ...SIGNED_IN, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields).toString(),
      locals: { store, accounts },
    });
    return { store, run: () => outcome(() => actions.visibility(event as Parameters<typeof actions.visibility>[0])) };
  };
  const EMMA = { type: 'module', id: 'emma' };

  it('sets it, recording who and why, and goes back to the page as it was, saying it was done', async () => {
    const { store, run } = post({ ...EMMA, visibility: 'protected', note: 'Not yet', back: '?q=emma&page=2' });
    expect(await run()).toEqual({ status: 303, location: '/admin/packages?q=emma&page=2&done=1' });
    expect(store.setVisibility).toHaveBeenCalledWith({ type: 'module', id: 'emma' }, 'protected', {
      actorId: 'user-ada',
      note: 'Not yet',
      requestId: 'request-1',
    });
  });

  it('clears it, for its default, with no note given, and goes back to the first page', async () => {
    const { store, run } = post({ ...EMMA, type: 'system', visibility: 'default' });
    expect(await run()).toEqual({ status: 303, location: '/admin/packages?done=1' });
    expect(store.setVisibility).toHaveBeenCalledWith({ type: 'system', id: 'emma' }, null, {
      actorId: 'user-ada',
      note: null,
      requestId: 'request-1',
    });
  });

  it('is for admins alone, as the page is', async () => {
    const { store, run } = post({ ...EMMA, visibility: 'public' }, accountsOf({ ...ADA, role: 'user' }));
    expect(await run()).toEqual({ status: 404 });
    expect(store.setVisibility).not.toHaveBeenCalled();
  });

  it('refuses what is not a package and a visibility, and a package the catalogue does not know', async () => {
    for (const fields of [
      { ...EMMA, type: 'world', visibility: 'public' },
      { ...EMMA, id: '', visibility: 'public' },
      { ...EMMA, visibility: 'hidden' },
      { type: 'module', visibility: 'public' },
    ]) {
      const { store, run } = post(fields);
      expect(await run()).toMatchObject({ status: 400, data: { problem: 'invalid' } });
      expect(store.setVisibility).not.toHaveBeenCalled();
    }
    const { store, run } = post({ ...EMMA, visibility: 'public' });
    store.setVisibility.mockResolvedValue(undefined);
    expect(await run()).toMatchObject({ status: 404, data: { problem: 'unknown', key: 'module:emma' } });
  });
});
