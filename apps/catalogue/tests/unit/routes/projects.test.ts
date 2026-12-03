import { describe, expect, it, vi } from 'vitest';

import { POST as createHypothetical } from '../../../src/routes/projects/[id=id]/hypotheticals/+server.js';
import { DELETE as deleteProject, PATCH as changeProject } from '../../../src/routes/projects/[id=id]/+server.js';
import { POST as restoreProject } from '../../../src/routes/projects/[id=id]/restore/+server.js';
import { POST as createProject } from '../../../src/routes/projects/+server.js';
import {
  DELETE as deleteHypothetical,
  PATCH as changeHypothetical,
} from '../../../src/routes/hypotheticals/[id=id]/+server.js';
import { POST as restoreHypothetical } from '../../../src/routes/hypotheticals/[id=id]/restore/+server.js';
import { DELETE as resetPlan, POST as makePlan } from '../../../src/routes/hypotheticals/[id=id]/plan/+server.js';
import { EMPTY_SETUP } from '../../../src/lib/projects.js';
import { PlanFailed } from '../../../src/lib/server/plan-pool.js';
import { invoke } from '../support/event.js';
import { mockStore } from '../support/store.js';

import type { Accounts, AccountUser, Entitlement } from '@mondarth/accounts-contract';
import type { Project } from '../../../src/lib/projects.js';
import type { Planner } from '../../../src/lib/server/plan.js';

const ADA: AccountUser = { id: 'user-ada', handle: 'ada', nickname: 'Ada', role: 'user', impersonated: false };
const ENTITLED: Entitlement = { service: 'catalogue', paidUntil: null, active: false, patreon: false, entitled: true };
const BASE = {
  core: '13.351',
  system: { id: 'dnd5e', version: '5.2.4' },
  modules: [{ id: 'dice-so-nice', version: '5.2.1' }],
};

/**
 * The accounts, saying who the cookies are for, and what their subscription gives.
 * @param user - Whom, if anyone
 * @param entitlement - What it gives, or how asking fails
 */
const accountsOf = (user: AccountUser | undefined, entitlement: Promise<Entitlement> = Promise.resolve(ENTITLED)) =>
  ({
    userOfSession: vi.fn<Accounts['userOfSession']>(() => Promise.resolve(user)),
    entitlement: vi.fn<Accounts['entitlement']>(() => entitlement),
  }) as unknown as Accounts;

/** A request, from someone signed in or not, to the store given. */
function as(
  user: AccountUser | undefined,
  {
    method = 'POST',
    body,
    store = mockStore(),
    entitlement,
    accounts = accountsOf(user, entitlement),
    planner,
  }: {
    method?: string;
    body?: unknown;
    store?: ReturnType<typeof mockStore>;
    entitlement?: Promise<Entitlement>;
    accounts?: Accounts | null;
    planner?: Planner;
  } = {},
) {
  return {
    method,
    url: 'http://catalogue.test/projects',
    headers: { Cookie: 'session=c1', 'Content-Type': 'application/json' },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    params: { id: 7 },
    locals: { store, ...(accounts !== null && { accounts }), ...(planner !== undefined && { planner }) },
  };
}

/** A project of the user's. */
const project = (id: number, name: string, hypotheticals = 0): Project => ({
  id,
  name,
  base: BASE,
  hypotheticals: Array.from({ length: hypotheticals }, (_, n) => ({
    id: 100 + n,
    name: `Hypothetical ${String(n + 1)}`,
    setup: BASE,
    plan: null,
  })),
});

describe('changing projects', () => {
  it('is a subscriber’s alone, not while an admin views the site as them', async () => {
    expect((await invoke(createProject, as(undefined))).status).toBe(401);
    expect((await invoke(createProject, as(ADA, { accounts: null }))).status).toBe(401);
    expect((await invoke(createProject, as({ ...ADA, impersonated: true }))).status).toBe(403);
    const lapsed = await invoke(
      createProject,
      as(ADA, { entitlement: Promise.resolve({ ...ENTITLED, entitled: false }) }),
    );
    expect(lapsed.status).toBe(403);
    expect(await lapsed.json()).toEqual({ error: 'A subscription is needed' });
  });

  it('is refused while the accounts cannot say what the subscription gives', async () => {
    const response = await invoke(createProject, as(ADA, { entitlement: Promise.reject(new Error('down')) }));
    expect(response.status).toBe(503);
  });
});

describe('POST /projects', () => {
  it('makes the next "Project <n>", with nothing chosen yet', async () => {
    const store = mockStore();
    store.projects.mockResolvedValue([project(1, 'Project 1'), project(2, 'Table')]);
    const response = await invoke(createProject, as(ADA, { store }));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: 1, name: 'Project 2', base: EMPTY_SETUP, hypotheticals: [] });
    expect(store.createProject).toHaveBeenCalledWith('user-ada', { name: 'Project 2', base: EMPTY_SETUP });
  });

  it('keeps no more than its most', async () => {
    const store = mockStore();
    store.projects.mockResolvedValue(Array.from({ length: 50 }, (_, n) => project(n + 1, `Project ${String(n + 1)}`)));
    expect((await invoke(createProject, as(ADA, { store }))).status).toBe(409);
    expect(store.createProject).not.toHaveBeenCalled();
  });
});

describe('PATCH /projects/:id', () => {
  it('renames a project, or sets its base', async () => {
    const store = mockStore();
    expect((await invoke(changeProject, as(ADA, { method: 'PATCH', body: { name: ' Table ' }, store }))).status).toBe(
      204,
    );
    expect(store.updateProject).toHaveBeenLastCalledWith('user-ada', 7, { name: 'Table' });
    expect((await invoke(changeProject, as(ADA, { method: 'PATCH', body: { base: BASE }, store }))).status).toBe(204);
    expect(store.updateProject).toHaveBeenLastCalledWith('user-ada', 7, { base: BASE });
  });

  it('needs something to change, a setup that is one, and a project of theirs', async () => {
    for (const body of [
      {},
      { name: '' },
      { base: { ...BASE, modules: [BASE.modules[0], BASE.modules[0]] } },
      undefined,
    ])
      expect((await invoke(changeProject, as(ADA, { method: 'PATCH', body }))).status).toBe(400);
    const store = mockStore();
    store.updateProject.mockResolvedValue(false);
    expect((await invoke(changeProject, as(ADA, { method: 'PATCH', body: { name: 'X' }, store }))).status).toBe(404);
    expect((await invoke(changeProject, as(undefined, { method: 'PATCH', body: { name: 'X' } }))).status).toBe(401);
  });
});

describe('DELETE /projects/:id, and restoring it', () => {
  it('deletes a project, now, and restores it if deleted in the last day', async () => {
    const store = mockStore();
    expect((await invoke(deleteProject, as(ADA, { method: 'DELETE', store }))).status).toBe(204);
    expect(store.deleteProject).toHaveBeenCalledWith('user-ada', 7, expect.any(Date));
    expect((await invoke(restoreProject, as(ADA, { store }))).status).toBe(204);
    expect(store.restoreProject).toHaveBeenCalledWith('user-ada', 7, expect.any(Date));
    store.deleteProject.mockResolvedValue(false);
    store.restoreProject.mockResolvedValue(false);
    expect((await invoke(deleteProject, as(ADA, { method: 'DELETE', store }))).status).toBe(404);
    expect((await invoke(restoreProject, as(ADA, { store }))).status).toBe(404);
    expect((await invoke(deleteProject, as(undefined, { method: 'DELETE' }))).status).toBe(401);
    expect((await invoke(restoreProject, as(undefined))).status).toBe(401);
  });
});

describe('POST /projects/:id/hypotheticals', () => {
  it('makes the next "Hypothetical <n>" of a project, starting as its base', async () => {
    const store = mockStore();
    store.projects.mockResolvedValue([project(7, 'Project 1', 1)]);
    const response = await invoke(createHypothetical, as(ADA, { store }));
    expect(response.status).toBe(201);
    expect(store.createHypothetical).toHaveBeenCalledWith('user-ada', 7, { name: 'Hypothetical 2', setup: BASE });
  });

  it('needs a project of theirs, with room for another', async () => {
    const store = mockStore();
    expect((await invoke(createHypothetical, as(ADA, { store }))).status).toBe(404);
    store.projects.mockResolvedValue([project(7, 'Project 1', 20)]);
    expect((await invoke(createHypothetical, as(ADA, { store }))).status).toBe(409);
    store.projects.mockResolvedValue([project(7, 'Project 1')]);
    store.createHypothetical.mockResolvedValue(undefined);
    expect((await invoke(createHypothetical, as(ADA, { store }))).status).toBe(404);
    expect((await invoke(createHypothetical, as(undefined))).status).toBe(401);
  });
});

describe('hypotheticals', () => {
  it('are renamed, their setup changed, deleted, and restored', async () => {
    const store = mockStore();
    expect(
      (await invoke(changeHypothetical, as(ADA, { method: 'PATCH', body: { name: 'Up to 14' }, store }))).status,
    ).toBe(204);
    expect(store.updateHypothetical).toHaveBeenLastCalledWith('user-ada', 7, { name: 'Up to 14' });
    expect((await invoke(changeHypothetical, as(ADA, { method: 'PATCH', body: { setup: BASE }, store }))).status).toBe(
      204,
    );
    expect(store.updateHypothetical).toHaveBeenLastCalledWith('user-ada', 7, { setup: BASE });
    expect((await invoke(deleteHypothetical, as(ADA, { method: 'DELETE', store }))).status).toBe(204);
    expect(store.deleteHypothetical).toHaveBeenCalledWith('user-ada', 7, expect.any(Date));
    expect((await invoke(restoreHypothetical, as(ADA, { store }))).status).toBe(204);
    expect(store.restoreHypothetical).toHaveBeenCalledWith('user-ada', 7, expect.any(Date));
  });

  it('need something to change, and a hypothetical of theirs', async () => {
    expect((await invoke(changeHypothetical, as(ADA, { method: 'PATCH', body: {} }))).status).toBe(400);
    expect((await invoke(changeHypothetical, as(ADA, { method: 'PATCH' }))).status).toBe(400);
    const store = mockStore();
    store.updateHypothetical.mockResolvedValue(false);
    store.deleteHypothetical.mockResolvedValue(false);
    store.restoreHypothetical.mockResolvedValue(false);
    expect((await invoke(changeHypothetical, as(ADA, { method: 'PATCH', body: { name: 'X' }, store }))).status).toBe(
      404,
    );
    expect((await invoke(deleteHypothetical, as(ADA, { method: 'DELETE', store }))).status).toBe(404);
    expect((await invoke(restoreHypothetical, as(ADA, { store }))).status).toBe(404);
    expect((await invoke(changeHypothetical, as(undefined, { method: 'PATCH', body: { name: 'X' } }))).status).toBe(
      401,
    );
    expect((await invoke(deleteHypothetical, as(undefined, { method: 'DELETE' }))).status).toBe(401);
    expect((await invoke(restoreHypothetical, as(undefined))).status).toBe(401);
  });
});

describe('POST and DELETE /hypotheticals/{id}/plan', () => {
  it('plans a hypothetical of the subscriber’s, as kept, and keeps the plan', async () => {
    const store = mockStore();
    const mine = {
      ...project(1, 'Saturday table'),
      hypotheticals: [{ id: 7, name: 'Up to 14', setup: BASE, plan: null }],
    };
    store.projects.mockResolvedValue([project(2, 'Another'), mine]);
    const response = await invoke(makePlan, as(ADA, { store }));
    expect(response.status).toBe(200);
    const plan = (await response.json()) as { outcome: { kind: string } };
    // What the catalogue does not hold, it waits for.
    expect(plan.outcome.kind).toBe('pending');
    expect(store.updateHypothetical).toHaveBeenCalledWith('user-ada', 7, { plan });
  });

  /** A store holding each package it is asked for, at one version, so that a plan has all it needs. */
  function holdingAll() {
    const store = mockStore();
    store.projects.mockResolvedValue([
      { ...project(1, 'Saturday table'), hypotheticals: [{ id: 7, name: 'Up to 14', setup: BASE, plan: null }] },
    ]);
    store.releasesOfEach.mockImplementation(refs =>
      Promise.resolve(
        new Map(
          refs.map(ref => [
            `${ref.type}:${ref.id}`,
            {
              releases: [
                {
                  package: ref,
                  version: '1.0.0',
                  compatibility: {},
                  relationships: { requires: [], systems: [], conflicts: [], recommends: [] },
                  protected: false,
                  origin: 'https://example.com/manifest.json',
                  detail: 'loaded' as const,
                },
              ],
              asOf: new Date(0),
              unavailable: null,
            },
          ]),
        ),
      ),
    );
    return store;
  }

  it('has the server’s planner make the plan, off its main thread, from what it gathered', async () => {
    const store = holdingAll();
    const made = {
      plannedAt: '2026-12-03T09:00:00.000Z',
      base: BASE,
      setup: BASE,
      outcome: { kind: 'ready' as const, steps: [], versions: {} },
    };
    const planner = vi.fn<Planner>(() => Promise.resolve(made));
    const response = await invoke(makePlan, as(ADA, { store, planner }));
    expect(await response.json()).toEqual(made);
    const [given] = planner.mock.calls[0] ?? [];
    expect(given?.titles).toEqual({});
    expect(given?.universe.releases.map(release => release.package.id).sort()).toEqual(['dice-so-nice', 'dnd5e']);
    expect(given?.setup.system).toEqual(BASE.system);
    expect(store.updateHypothetical).toHaveBeenCalledWith('user-ada', 7, { plan: made });
  });

  it('says when the plan could not be made, keeping none', async () => {
    const store = holdingAll();
    const planner = vi.fn<Planner>(() => Promise.reject(new PlanFailed('The plan took too long')));
    const response = await invoke(makePlan, as(ADA, { store, planner }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'The plan took too long' });
    expect(store.updateHypothetical).not.toHaveBeenCalled();
    // Anything else is the server's failure, as ever.
    await expect(
      invoke(makePlan, as(ADA, { store, planner: () => Promise.reject(new Error('Broken')) })),
    ).rejects.toThrow('Broken');
  });

  it('says when there is no such hypothetical, or who may not plan', async () => {
    const store = mockStore();
    store.projects.mockResolvedValue([project(1, 'Saturday table', 1)]);
    expect((await invoke(makePlan, as(ADA, { store }))).status).toBe(404);
    expect((await invoke(makePlan, as(undefined))).status).toBe(401);
  });

  it('resets a hypothetical, its plan gone', async () => {
    const store = mockStore();
    expect((await invoke(resetPlan, as(ADA, { method: 'DELETE', store }))).status).toBe(204);
    expect(store.updateHypothetical).toHaveBeenCalledWith('user-ada', 7, { plan: null });
    store.updateHypothetical.mockResolvedValue(false);
    expect((await invoke(resetPlan, as(ADA, { method: 'DELETE', store }))).status).toBe(404);
    expect((await invoke(resetPlan, as(undefined, { method: 'DELETE' }))).status).toBe(401);
  });
});
