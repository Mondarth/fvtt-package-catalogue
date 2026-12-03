import { packageKey } from '@mondarth/fvtt-package-catalogue-contract';
import { error, fail, redirect } from '@sveltejs/kit';

import { adminBy } from '#lib/server/admin.js';

import type { Visibility } from '#lib/server/store/types.js';
import type { Actions, PageServerLoad } from './$types';

/** How many packages a page shows. */
export const PACKAGES_PER_PAGE = 50;

/** How many of the latest changes the page shows. */
export const CHANGES_SHOWN = 20;

const VISIBILITIES: readonly Visibility[] = ['public', 'protected', 'private'];

const visibilityOf = (value: unknown): Visibility | null =>
  VISIBILITIES.find(visibility => visibility === value) ?? null;

/** The visibility a change in the audit log set, before or after, or none if it holds another shape. */
const recorded = (value: unknown): Visibility | null =>
  typeof value === 'object' && value !== null && 'visibility' in value ? visibilityOf(value.visibility) : null;

/** The host of an address, or null if it is none. */
function hostOf(url: string | null): string | null {
  if (url === null) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

/**
 * Every module and game system the catalogue knows, whatever its visibility, that the search and filters in the URL
 * find, a page at a time; and the latest changes admins made. The layout has made sure an admin is asking.
 */
export const load: PageServerLoad = async ({ locals, url }) => {
  const search = url.searchParams.get('q')?.trim() ?? '';
  const visibility = visibilityOf(url.searchParams.get('visibility'));
  const setParam = url.searchParams.get('set');
  const set = setParam === 'set' || setParam === 'default' ? setParam : '';
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
  const [found, changes] = await Promise.all([
    locals.store.adminPackages({
      search,
      ...(visibility !== null && { visibility }),
      ...(set !== '' && { set: set === 'set' }),
      limit: PACKAGES_PER_PAGE,
      offset: (page - 1) * PACKAGES_PER_PAGE,
    }),
    locals.store.adminAudit({ limit: CHANGES_SHOWN }),
  ]);
  return {
    search,
    visibility: visibility ?? '',
    set,
    page,
    pages: Math.max(1, Math.ceil(found.total / PACKAGES_PER_PAGE)),
    total: found.total,
    done: url.searchParams.has('done'),
    packages: found.packages.map(pkg => ({
      type: pkg.ref.type,
      id: pkg.ref.id,
      key: packageKey(pkg.ref),
      title: pkg.title,
      listing: pkg.listing,
      ownManifestHost: hostOf(pkg.ownManifestUrl),
      visibility: pkg.visibility,
      effective: pkg.effective,
    })),
    changes: changes.map(change => ({
      id: change.id,
      at: change.at.toISOString(),
      actorId: change.actorId,
      subject: change.subject,
      before: recorded(change.before),
      after: recorded(change.after),
      note: change.note,
    })),
  };
};

export const actions = {
  /**
   * Sets who a package is shown to, or clears it for its default, recorded in the admin audit log with the admin's
   * note, if any; then back to the page as it was, saying it was done.
   */
  visibility: async event => {
    const admin = await adminBy(event);
    if (admin === null) error(404);
    const form = await event.request.formData();
    const type = form.get('type');
    const id = form.get('id');
    const chosen = form.get('visibility');
    const visibility = chosen === 'default' ? null : visibilityOf(chosen);
    if (
      (type !== 'module' && type !== 'system') ||
      typeof id !== 'string' ||
      id === '' ||
      (visibility === null && chosen !== 'default')
    )
      return fail(400, { problem: 'invalid' as const });
    const note = form.get('note');
    const ref = { type, id } as const;
    const set = await event.locals.store.setVisibility(ref, visibility, {
      actorId: admin.id,
      note: typeof note === 'string' && note.trim() !== '' ? note.trim() : null,
      requestId: event.locals.requestId,
    });
    if (set === undefined) return fail(404, { problem: 'unknown' as const, key: packageKey(ref) });
    // Back to the search, filters and page it was made from, which the form keeps.
    const kept = form.get('back');
    const back = new URLSearchParams(typeof kept === 'string' ? kept : '');
    back.delete('done');
    back.set('done', '1');
    redirect(303, `/admin/packages?${back.toString()}`);
  },
} satisfies Actions;
