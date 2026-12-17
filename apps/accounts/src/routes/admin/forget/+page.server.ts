import { fail } from '@sveltejs/kit';

import { FORGET_ACCOUNT_ID_MAX, FORGET_EMAIL_MAX, FORGET_NOTE_MAX } from '#lib/admin.js';
import { PROVIDER_NAMES } from '#lib/providers.js';
import { actorOf } from '#lib/server/accounts/actor.js';
import { accountIdentity, emailIdentity } from '#lib/server/accounts/identities.js';
import { field } from '#lib/server/form.js';

import type { Forgetting, Identity } from '#lib/server/accounts/identities.js';
import type { Actions } from './$types';

/** What forgetting one detail came to, as the page shows it. */
export interface ForgetResult {
  /** The detail, as the admin gave it: the address, or the account's id. */
  readonly detail: string;
  readonly kind: Identity['kind'];
  /** The account's provider. */
  readonly provider?: string;
  readonly outcome: Forgetting['outcome'];
  /** The services an introductory offer had been claimed to by it, now to be claimed again. */
  readonly introductoryClaimed: readonly string[];
  /** When its purchases were refused, if they are. */
  readonly purchasesRefusedAt?: string;
}

/**
 * Forgetting a deleted profile, at its owner's request: what is known of an email address, and of a sign-in account,
 * once the profile that used them is deleted (`known_identities`), so that a profile made again with them stands as
 * anyone new. The profile itself is gone, so it is found by what it was known by, which the admin gives.
 */
export const actions: Actions = {
  /**
   * Forgets an address, an account, or both, as the identities allow: never one a profile still uses, nor one whose
   * purchases are refused. Each forgotten is recorded in the audit log, by its hash, never the address itself.
   */
  forget: async ({ locals, request }) => {
    const admin = actorOf(locals);
    const form = await request.formData();
    const email = field(form, 'email').trim().toLowerCase();
    const provider = field(form, 'provider');
    const accountId = field(form, 'accountId').trim();
    const note = field(form, 'note').trim();
    const given = { email, provider, accountId, note };
    if (email === '' && provider === '' && accountId === '')
      return fail(400, { ...given, problem: 'nothing' as const });
    if (email !== '' && (email.length > FORGET_EMAIL_MAX || !/^[^\s@]+@[^\s@]+$/.test(email))) {
      return fail(400, { ...given, problem: 'email' as const });
    }
    if (accountId !== '' && !(provider in PROVIDER_NAMES)) return fail(400, { ...given, problem: 'provider' as const });
    if (provider !== '' && (accountId === '' || accountId.length > FORGET_ACCOUNT_ID_MAX)) {
      return fail(400, { ...given, problem: 'accountId' as const });
    }
    if (note.length > FORGET_NOTE_MAX) return fail(400, { ...given, problem: 'note' as const });
    if (form.get('confirm') !== 'on') return fail(400, { ...given, problem: 'confirm' as const });

    const details = [
      ...(email === '' ? [] : [{ detail: email, identity: emailIdentity(email) }]),
      ...(accountId === '' ? [] : [{ detail: accountId, provider, identity: accountIdentity(provider, accountId) }]),
    ];
    const results: ForgetResult[] = [];
    for (const { detail, identity, ...rest } of details) {
      const forgot = await locals.identities.forget(identity);
      if (forgot.outcome === 'forgotten') {
        await locals.audit.record({
          actorId: admin,
          action: 'identity.forget',
          before: { kind: identity.kind, hash: forgot.hash, introductoryClaimed: forgot.introductoryClaimed },
          after: { forgotten: true, ...(note !== '' && { note }) },
          requestId: locals.requestId,
        });
      }
      results.push({
        detail,
        kind: identity.kind,
        ...rest,
        outcome: forgot.outcome,
        introductoryClaimed: forgot.outcome === 'forgotten' ? forgot.introductoryClaimed : [],
        ...(forgot.outcome === 'purchases-refused' && {
          purchasesRefusedAt: forgot.purchasesRefusedAt.toISOString(),
        }),
      });
    }
    return { results };
  },
};
