import { isActionFailure } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';

import { actions } from '../../../src/routes/admin/forget/+page.server.js';
import { FORGET_NOTE_MAX } from '../../../src/lib/admin.js';
import { accountIdentity, emailIdentity } from '../../../src/lib/server/accounts/identities.js';
import { fakeEvent, noIdentities } from '../support/event.js';

import type { AuditStore } from '../../../src/lib/server/accounts/audit.js';
import type { Forgetting } from '../../../src/lib/server/accounts/identities.js';

const ADMIN = { id: 'admin', handle: 'admin-handle', nickname: null, role: 'admin' };
const REFUSED = new Date('2026-11-20T00:00:00Z');

/**
 * Runs the forget action with a form, the identities answering as given for each kind.
 *
 * @param form - What the form sends
 * @param answers - What forgetting an address, and an account, comes to
 */
async function forget(form: Record<string, string>, answers: { email?: Forgetting; account?: Forgetting } = {}) {
  const identities = noIdentities();
  identities.forget.mockImplementation(identity =>
    Promise.resolve((identity.kind === 'email' ? answers.email : answers.account) ?? { outcome: 'unknown', hash: 'h' }),
  );
  const record = vi.fn<AuditStore['record']>(() => Promise.resolve());
  const run = actions.forget;
  if (run === undefined) throw new Error('No forget action');
  const result = await run(
    fakeEvent<Parameters<typeof run>[0]>({
      url: 'http://accounts.test/admin/forget?/forget',
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
      locals: { user: ADMIN as never, audit: { record } as unknown as AuditStore, identities, requestId: 'r1' },
    }),
  );
  return { result, identities, record };
}

describe("forgetting a deleted profile's identities", () => {
  it('forgets an address and a sign-in account, recording each forgotten, with the note, but not the address', async () => {
    const { result, identities, record } = await forget(
      { email: ' One@Example.test ', provider: 'github', accountId: '42', note: 'Asked by email', confirm: 'on' },
      {
        email: { outcome: 'forgotten', hash: 'h-email', introductoryClaimed: ['catalogue'] },
        account: { outcome: 'forgotten', hash: 'h-account', introductoryClaimed: [] },
      },
    );
    expect(identities.forget.mock.calls.map(([identity]) => identity)).toEqual([
      emailIdentity('one@example.test'),
      accountIdentity('github', '42'),
    ]);
    expect(result).toEqual({
      results: [
        { detail: 'one@example.test', kind: 'email', outcome: 'forgotten', introductoryClaimed: ['catalogue'] },
        { detail: '42', kind: 'account', provider: 'github', outcome: 'forgotten', introductoryClaimed: [] },
      ],
    });
    expect(record.mock.calls.map(([entry]) => entry)).toEqual([
      {
        actorId: 'admin',
        action: 'identity.forget',
        before: { kind: 'email', hash: 'h-email', introductoryClaimed: ['catalogue'] },
        after: { forgotten: true, note: 'Asked by email' },
        requestId: 'r1',
      },
      {
        actorId: 'admin',
        action: 'identity.forget',
        before: { kind: 'account', hash: 'h-account', introductoryClaimed: [] },
        after: { forgotten: true, note: 'Asked by email' },
        requestId: 'r1',
      },
    ]);
    expect(JSON.stringify(record.mock.calls)).not.toContain('example.test');
  });

  it('says what it found of one it did not forget, recording nothing', async () => {
    const { result, record } = await forget(
      { email: 'two@example.test', provider: 'discord', accountId: '7', confirm: 'on' },
      {
        email: { outcome: 'in-use', hash: 'h1' },
        account: { outcome: 'purchases-refused', hash: 'h2', purchasesRefusedAt: REFUSED },
      },
    );
    expect(result).toEqual({
      results: [
        { detail: 'two@example.test', kind: 'email', outcome: 'in-use', introductoryClaimed: [] },
        {
          detail: '7',
          kind: 'account',
          provider: 'discord',
          outcome: 'purchases-refused',
          introductoryClaimed: [],
          purchasesRefusedAt: REFUSED.toISOString(),
        },
      ],
    });
    expect(record).not.toHaveBeenCalled();
  });

  it('forgets an address alone, or an account alone, recording no note when none is given', async () => {
    const forgotten = { outcome: 'forgotten', hash: 'h', introductoryClaimed: [] } as const;
    const byAddress = await forget({ email: 'one@example.test', confirm: 'on' }, { email: forgotten });
    expect(byAddress.identities.forget.mock.calls.map(([identity]) => identity)).toEqual([
      emailIdentity('one@example.test'),
    ]);
    expect(byAddress.record).toHaveBeenCalledWith(expect.objectContaining({ after: { forgotten: true } }));
    const byAccount = await forget({ provider: 'google', accountId: '9', confirm: 'on' }, { account: forgotten });
    expect(byAccount.identities.forget.mock.calls.map(([identity]) => identity)).toEqual([
      accountIdentity('google', '9'),
    ]);
  });

  it.each([
    ['nothing to forget', { confirm: 'on' }, 'nothing'],
    ['an address that is not one', { email: 'nobody', confirm: 'on' }, 'email'],
    ['an account with no provider', { accountId: '42', confirm: 'on' }, 'provider'],
    ['a provider there is not', { provider: 'myspace', accountId: '42', confirm: 'on' }, 'provider'],
    ['a provider with no account', { provider: 'github', confirm: 'on' }, 'accountId'],
    ['an account id too long', { provider: 'github', accountId: '9'.repeat(201), confirm: 'on' }, 'accountId'],
    ['an address too long', { email: `${'a'.repeat(320)}@b.test`, confirm: 'on' }, 'email'],
    ['a note too long', { email: 'a@b.test', note: 'x'.repeat(FORGET_NOTE_MAX + 1), confirm: 'on' }, 'note'],
    ['without the box ticked', { email: 'a@b.test' }, 'confirm'],
  ] as const)('refuses %s, forgetting nothing, keeping what was given', async (_, form, problem) => {
    const { result, identities } = await forget(form);
    expect(isActionFailure(result) && result.status).toBe(400);
    expect(isActionFailure(result) && result.data).toMatchObject({ problem, email: 'email' in form ? form.email : '' });
    expect(identities.forget).not.toHaveBeenCalled();
  });
});
