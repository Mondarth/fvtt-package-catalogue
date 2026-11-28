import { error, fail, redirect } from '@sveltejs/kit';

import { BAN_DAYS_MAX, BAN_REASON_MAX } from '#lib/admin.js';
import { actorOf } from '#lib/server/accounts/actor.js';
import { refusalOf } from '#lib/server/accounts/admin-hooks.js';
import { dayOf, field, periodOf } from '#lib/server/form.js';
import { isRole } from '#lib/server/accounts/permissions.js';
import { isPeriod } from '#lib/server/subscriptions/period.js';
import { chosenServices } from '#lib/server/subscriptions/services.js';
import { stripeDashboardUrl } from '#lib/server/subscriptions/stripe.js';

import type { Actions, PageServerLoad } from './$types';

/** How many of the audit log's entries about the user the page shows. */
const AUDIT_SHOWN = 20;

/**
 * A user's admin page: what is held of them, what admins did about them, and what an admin may do. Each credit a
 * payment made links to the payment in its provider's dashboard, which keeps its invoice: the catalogue keeps none.
 */
export const load: PageServerLoad = async ({ locals, params, url }) => {
  const user = await locals.accounts.userDetail(params.id);
  if (user === undefined) error(404);
  const configured = locals.adminUserIds.includes(user.id);
  const [access, services, credits, patreon, standing] = await Promise.all([
    locals.subscriptions.access(user.id),
    locals.subscriptions.services(),
    locals.subscriptions.history(user.id),
    // What was kept of their Patreon, without asking it: only the user's own use of the site asks Patreon.
    locals.patreon?.kept(user.id),
    locals.identities.standing(user.id),
  ]);
  return {
    // When their access to each service ends, or ended; and the services, to name them and to grant time on.
    access,
    services: services.map(({ id, name, parentId, retiredAt }) => ({
      id,
      name,
      parentId,
      retired: retiredAt !== null,
    })),
    credits: credits.map(credit => ({
      ...credit,
      dashboard:
        credit.provider === 'stripe' && credit.externalRef !== null
          ? stripeDashboardUrl(credit.providerAccount, credit.externalRef)
          : null,
    })),
    patreon: patreon ?? null,
    // Since when purchases are refused, by an identity the user is known by, after a dispute lost (Terms, B.IV.5).
    purchasesRefusedAt: standing.purchasesRefusedAt,
    user: {
      ...user,
      providers: user.providers.map(({ providerId }) => providerId),
      admin: configured || user.role === 'admin',
      configured,
      self: user.id === locals.user?.id,
    },
    audit: await locals.audit.recent({ limit: AUDIT_SHOWN, userId: user.id }),
    done: url.searchParams.get('done'),
    refused: url.searchParams.get('refused'),
  };
};

/**
 * What Better Auth answered an admin endpoint with, as the page's form result: done, or why not.
 *
 * @param response - Its answer
 * @param action - Which action
 * @param userId - The user
 * @returns A redirect back to the page when done; else the failure
 */
async function outcome(response: Response, action: string, userId: string) {
  if (response.ok) redirect(303, `/admin/users/${encodeURIComponent(userId)}?done=${action}`);
  const { code } = (await response.json().catch(() => ({}))) as { code?: string };
  return fail(response.status, { action, refusal: refusalOf(code) ?? null });
}

/** The longest an admin's note on a subscription may be. */
const NOTE_MAX = 200;

/** When access to each of some services ends, as the audit log records it. */
type Ends = Readonly<Record<string, Date | null>>;

/** The same, in ISO 8601. */
const isoOf = (ends: Ends) =>
  Object.fromEntries(Object.entries(ends).map(([service, end]) => [service, end?.toISOString() ?? null]));

/**
 * When the user's access to some services ends.
 * @returns Each's end, or none for one never had
 */
async function endsOf(locals: App.Locals, userId: string, services: readonly string[]): Promise<Ends> {
  const access = await locals.subscriptions.access(userId);
  return Object.fromEntries(services.map(service => [service, access[service] ?? null]));
}

/**
 * The open service a form names, as its `service` field.
 * @returns Its id, or none if it names none that is open
 */
async function serviceOf(locals: App.Locals, form: FormData): Promise<string | null> {
  return chosenServices(form, await locals.subscriptions.services())?.[0] ?? null;
}

/** A change to the user's access, recorded with how it was and is, service by service, and the page come back to. */
async function subscriptionChanged(
  locals: App.Locals,
  userId: string,
  action: 'subscription.grant' | 'subscription.set-end' | 'subscription.revoke',
  before: Ends,
  after: Ends,
  note: string | null,
  done: string,
): Promise<never> {
  await locals.audit.record({
    actorId: actorOf(locals),
    action,
    subjectId: userId,
    before: { access: isoOf(before) },
    after: { access: isoOf(after), ...(note !== null && { note }) },
    requestId: locals.requestId,
  });
  redirect(303, `/admin/users/${encodeURIComponent(userId)}?done=${done}`);
}

export const actions: Actions = {
  /**
   * Grants the user so many months and days on some services, each after what they have of it: added to where their
   * access to it ends, or from now.
   */
  grant: async ({ locals, params, request }) => {
    const form = await request.formData();
    const period = periodOf(form);
    const note = field(form, 'note') || null;
    const services = chosenServices(form, await locals.subscriptions.services());
    // What was chosen, kept for the form when it is refused.
    const chosen = form.getAll('service').filter(value => typeof value === 'string');
    if (services === null) {
      return fail(400, { action: 'grant', refusal: null, problem: 'services' as const, services: chosen });
    }
    if (!isPeriod(period)) {
      return fail(400, { action: 'grant', refusal: null, problem: 'period' as const, services: chosen });
    }
    if (note !== null && note.length > NOTE_MAX) {
      return fail(400, { action: 'grant', refusal: null, problem: 'note' as const, services: chosen });
    }
    if ((await locals.accounts.userDetail(params.id)) === undefined) error(404);
    const before = await endsOf(locals, params.id, services);
    await locals.subscriptions.credit({
      userId: params.id,
      services,
      source: 'grant',
      ...period,
      grantedBy: actorOf(locals),
      note,
    });
    const after = await endsOf(locals, params.id, services);
    return subscriptionChanged(locals, params.id, 'subscription.grant', before, after, note, 'grant');
  },

  /**
   * Sets the day the user's access to a service ends, at its start in UTC: later adds time, earlier cuts their own
   * time on it back. Time on a service above it is not touched.
   */
  setEnd: async ({ locals, params, request }) => {
    const form = await request.formData();
    const end = dayOf(field(form, 'end'));
    const note = field(form, 'note') || null;
    const service = await serviceOf(locals, form);
    if (service === null) return fail(400, { action: 'setEnd', refusal: null, problem: 'service' as const });
    if (end === null) {
      return fail(400, { action: 'setEnd', refusal: null, problem: 'date' as const });
    }
    if ((await locals.accounts.userDetail(params.id)) === undefined) error(404);
    const { before, after } = await locals.subscriptions.setEnd(params.id, service, end, actorOf(locals), note);
    return subscriptionChanged(
      locals,
      params.id,
      'subscription.set-end',
      { [service]: before },
      { [service]: after },
      note,
      'setEnd',
    );
  },

  /**
   * Allows purchases again by every identity the user is known by, refused after a dispute of theirs was lost: the
   * Terms say only that purchases may be refused, so an admin may decide they need not be.
   */
  allowPurchases: async ({ locals, params }) => {
    if ((await locals.accounts.userDetail(params.id)) === undefined) error(404);
    const { purchasesRefusedAt } = await locals.identities.standing(params.id);
    await locals.identities.allowPurchases(params.id);
    await locals.audit.record({
      actorId: actorOf(locals),
      action: 'purchases.allow',
      subjectId: params.id,
      before: { purchasesRefusedAt: purchasesRefusedAt?.toISOString() ?? null },
      after: { purchasesRefusedAt: null },
      requestId: locals.requestId,
    });
    redirect(303, `/admin/users/${encodeURIComponent(params.id)}?done=allowPurchases`);
  },

  /** Ends the user's own time on a service now. */
  revoke: async ({ locals, params, request }) => {
    const service = await serviceOf(locals, await request.formData());
    if (service === null) return fail(400, { action: 'revoke', refusal: null, problem: 'service' as const });
    if ((await locals.accounts.userDetail(params.id)) === undefined) error(404);
    const { before, after } = await locals.subscriptions.setEnd(params.id, service, new Date(), actorOf(locals), null);
    return subscriptionChanged(
      locals,
      params.id,
      'subscription.revoke',
      { [service]: before },
      { [service]: after },
      null,
      'revoke',
    );
  },

  /** Gives the user a role. */
  role: async ({ locals, params, request }) => {
    const role = (await request.formData()).get('role');
    if (!isRole(role)) return fail(400, { action: 'role', refusal: 'role' as const });
    const response = await locals.auth.api.setRole({
      body: { userId: params.id, role },
      headers: request.headers,
      asResponse: true,
    });
    return outcome(response, 'role', params.id);
  },

  /** Stops the user signing in, signing them out: for good, or for so many days. */
  ban: async ({ locals, params, request }) => {
    const form = await request.formData();
    const reason = field(form, 'reason');
    const given = field(form, 'days');
    const days = /^\d+$/.test(given) ? Number(given) : Number.NaN;
    if (reason.length > BAN_REASON_MAX) return fail(400, { action: 'ban', refusal: null, problem: 'reason' as const });
    // Whole days, from one to ten years; none is a ban until lifted.
    if (given !== '' && !(days >= 1 && days <= BAN_DAYS_MAX)) {
      return fail(400, { action: 'ban', refusal: null, problem: 'banDays' as const });
    }
    const response = await locals.auth.api.banUser({
      body: {
        userId: params.id,
        ...(reason !== '' && { banReason: reason }),
        ...(given !== '' && { banExpiresIn: days * 24 * 60 * 60 }),
      },
      headers: request.headers,
      asResponse: true,
    });
    return outcome(response, 'ban', params.id);
  },

  /** Lets the user sign in again. */
  unban: async ({ locals, params, request }) => {
    const response = await locals.auth.api.unbanUser({
      body: { userId: params.id },
      headers: request.headers,
      asResponse: true,
    });
    return outcome(response, 'unban', params.id);
  },

  /** Signs the user out of every browser. */
  signOut: async ({ locals, params, request }) => {
    const response = await locals.auth.api.revokeUserSessions({
      body: { userId: params.id },
      headers: request.headers,
      asResponse: true,
    });
    return outcome(response, 'signOut', params.id);
  },
};
