import { packageKey } from '@mondarth/fvtt-package-catalogue-contract';
import { describe, expect, it } from 'vitest';

import { installOrder, planHypothetical } from '../../../src/lib/server/plan.js';
import { mockStore } from '../support/store.js';

import type { PackageRef, Release } from '@mondarth/fvtt-package-catalogue-contract';
import type { ProjectSetup } from '../../../src/lib/projects.js';

const AT = new Date('2026-11-30T12:00:00.000Z');

/** A release read from its manifest, for Foundry VTT from a generation, needing these. */
function release(
  type: 'module' | 'system',
  id: string,
  version: string,
  {
    core = '13',
    requires = [],
    systems = [],
    detail = 'loaded',
    manifest = true,
    unlisted = false,
  }: {
    core?: string;
    requires?: readonly { id: string; minimum?: string; maximum?: string }[];
    systems?: readonly { id: string; minimum?: string; maximum?: string }[];
    detail?: 'loaded' | 'listed';
    manifest?: boolean;
    unlisted?: boolean;
  } = {},
): Release {
  const relationship = (ref: PackageRef, minimum?: string, maximum?: string) => ({
    package: ref,
    compatibility: { ...(minimum !== undefined && { minimum }), ...(maximum !== undefined && { maximum }) },
  });
  return {
    package: { type, id },
    version,
    compatibility: { minimum: core },
    relationships: {
      requires: requires.map(need => relationship({ type: 'module', id: need.id }, need.minimum, need.maximum)),
      systems: systems.map(need => relationship({ type: 'system', id: need.id }, need.minimum, need.maximum)),
      conflicts: [],
      recommends: [],
    },
    ...(manifest && { versionManifest: `https://example.com/${id}/${version}/module.json` }),
    protected: false,
    origin: 'https://example.com',
    detail,
    ...(unlisted && { unlisted: true }),
  };
}

/** The catalogue, holding these releases, and giving their packages' titles. */
function catalogue(releases: readonly Release[], titles: Readonly<Record<string, string>> = {}) {
  const store = mockStore();
  store.coreReleases.mockResolvedValue([
    { version: '13.351', generation: 13, channel: 'stable' },
    { version: '14.360', generation: 14, channel: 'stable' },
  ]);
  const byKey = Map.groupBy(releases, kept => packageKey(kept.package));
  store.releasesOfEach.mockImplementation(refs =>
    Promise.resolve(
      new Map(
        refs.flatMap(ref => {
          const held = byKey.get(packageKey(ref));
          return held === undefined ? [] : [[packageKey(ref), { releases: held, asOf: AT, unavailable: null }]];
        }),
      ),
    ),
  );
  // The titles of those asked for that have one, as the catalogue gives them, markup and all.
  store.titlesOf.mockImplementation(refs =>
    Promise.resolve(
      new Map(
        refs.flatMap(ref => {
          const title = titles[packageKey(ref)];
          return title === undefined ? [] : [[packageKey(ref), title] as const];
        }),
      ),
    ),
  );
  return store;
}

const RELEASES = [
  release('system', 'dnd5e', '5.1.10'),
  release('system', 'dnd5e', '5.2.4', { core: '14' }),
  release('system', 'pf2e', '7.4.0'),
  release('module', 'tidy5e-sheet', '10.0.2', { systems: [{ id: 'dnd5e' }] }),
  release('module', 'tidy5e-sheet', '10.1.0', { systems: [{ id: 'dnd5e', minimum: '5.2' }] }),
  // Without a manifest URL for this version alone.
  release('module', 'midi-qol', '13.0.53', { requires: [{ id: 'lib-wrapper' }], manifest: false }),
  release('module', 'lib-wrapper', '1.12.0'),
  release('module', 'old-module', '1.0.0'),
];
const TITLES = {
  'system:dnd5e': 'D&D 5e',
  'system:pf2e': 'Pathfinder 2e',
  'module:tidy5e-sheet': 'Tidy 5e Sheets',
  'module:midi-qol': 'Midi QOL',
  'module:lib-wrapper': 'libWrapper',
};

const BASE: ProjectSetup = {
  core: '13.351',
  system: { id: 'dnd5e', version: '5.1.10' },
  modules: [
    { id: 'tidy5e-sheet', version: '10.0.2' },
    { id: 'old-module', version: '1.0.0' },
  ],
};

describe('a plan', () => {
  it('is of nothing without a game system', async () => {
    const setup = { ...BASE, system: null };
    expect(await planHypothetical(mockStore(), BASE, setup, AT)).toEqual({
      plannedAt: AT.toISOString(),
      base: BASE,
      setup,
      outcome: { kind: 'impossible', noSystem: true, explanation: [] },
    });
  });

  // Regression (to-do 98): a plan made the whole browse index, every package and release, to name a few packages.
  it('names its packages by their titles alone, without the browse index', async () => {
    const store = catalogue(RELEASES, { ...TITLES, 'module:tidy5e-sheet': '<b>Tidy</b> 5e &amp; Sheets' });
    const plan = await planHypothetical(
      store,
      BASE,
      { ...BASE, modules: [{ id: 'tidy5e-sheet', version: '10.0.2' }] },
      AT,
    );
    if (plan.outcome.kind !== 'ready') throw new Error(`Not planned: ${JSON.stringify(plan.outcome)}`);
    // As plain text; one with no title, by its ID.
    expect(plan.outcome.steps.map(step => step.title)).toEqual(
      expect.arrayContaining(['Tidy 5e & Sheets', 'old-module']),
    );
    expect(store.listing).not.toHaveBeenCalled();
    expect(store.browseReleases).not.toHaveBeenCalled();
    // Asked once, for every package the plan may name.
    expect(store.titlesOf).toHaveBeenCalledOnce();
  });

  it('waits for what the catalogue does not hold, which it queues', async () => {
    const store = catalogue(RELEASES, TITLES);
    const setup = { ...BASE, modules: [...BASE.modules, { id: 'unheard-of', version: '1.0.0' }] };
    const plan = await planHypothetical(store, BASE, setup, AT);
    expect(plan.outcome).toEqual({ kind: 'pending', packages: ['unheard-of'] });
    expect(store.requestCrawl).toHaveBeenCalled();
  });

  it('is each change from the base, in order, with why: the newest that works with what is pinned', async () => {
    // Foundry VTT 14 pinned; Midi QOL added, pinned, needing libWrapper; Tidy 5e free; the old module removed.
    const setup: ProjectSetup = {
      core: '14.360',
      system: { id: 'dnd5e', version: '5.1.10' },
      modules: [
        { id: 'tidy5e-sheet', version: '10.0.2' },
        { id: 'midi-qol', version: '13.0.53' },
      ],
      pinned: ['core', 'module:midi-qol'],
      removed: ['old-module'],
    };
    const plan = await planHypothetical(catalogue(RELEASES, TITLES), BASE, setup, AT);
    if (plan.outcome.kind !== 'ready') throw new Error(`Not planned: ${JSON.stringify(plan.outcome)}`);
    const { steps, versions } = plan.outcome;
    expect(steps.slice(0, 2)).toEqual([
      { key: 'core', title: 'Foundry VTT', base: '13.351', planned: '14.360', why: 'pinned', manifest: null },
      {
        key: 'system:dnd5e',
        title: 'D&D 5e',
        base: '5.1.10',
        planned: '5.2.4',
        why: 'newest',
        manifest: 'https://example.com/dnd5e/5.2.4/module.json',
      },
    ]);
    expect(steps).toContainEqual({
      key: 'module:lib-wrapper',
      title: 'libWrapper',
      base: null,
      planned: '1.12.0',
      why: 'required',
      by: 'Midi QOL',
      manifest: 'https://example.com/lib-wrapper/1.12.0/module.json',
    });
    expect(steps).toContainEqual(
      expect.objectContaining({ key: 'module:midi-qol', base: null, why: 'pinned', manifest: null }),
    );
    expect(steps).toContainEqual(
      expect.objectContaining({ key: 'module:tidy5e-sheet', base: '10.0.2', planned: '10.1.0', why: 'newest' }),
    );
    // What goes, last; what it requires, before a module.
    expect(steps.at(-1)).toEqual({
      key: 'module:old-module',
      title: 'old-module',
      base: '1.0.0',
      planned: null,
      why: 'removed',
      manifest: null,
    });
    const at = (key: string) => steps.findIndex(step => step.key === key);
    expect(at('module:lib-wrapper')).toBeLessThan(at('module:midi-qol'));
    expect(versions).toEqual({
      core: '14.360',
      system: '5.2.4',
      'module:tidy5e-sheet': '10.1.0',
      'module:midi-qol': '13.0.53',
      'module:lib-wrapper': '1.12.0',
    });
  });

  it('has nothing to change where the base is already the best fit', async () => {
    const base: ProjectSetup = {
      core: '14.360',
      system: { id: 'dnd5e', version: '5.2.4' },
      modules: [{ id: 'lib-wrapper', version: '1.12.0' }],
    };
    const plan = await planHypothetical(catalogue(RELEASES, TITLES), base, base, AT);
    expect(plan.outcome).toEqual({
      kind: 'ready',
      steps: [],
      versions: { core: '14.360', system: '5.2.4', 'module:lib-wrapper': '1.12.0' },
    });
  });

  it('removes the base’s game system where the hypothetical has another', async () => {
    const setup: ProjectSetup = { ...BASE, system: { id: 'pf2e', version: '7.4.0' }, modules: [], removed: [] };
    const base: ProjectSetup = { ...BASE, modules: [] };
    const plan = await planHypothetical(catalogue(RELEASES, TITLES), base, setup, AT);
    if (plan.outcome.kind !== 'ready') throw new Error('Not planned');
    expect(plan.outcome.steps.map(step => [step.key, step.base, step.planned, step.why])).toEqual([
      ['core', '13.351', '14.360', 'newest'],
      ['system:dnd5e', '5.1.10', null, 'removed'],
      ['system:pf2e', null, '7.4.0', 'newest'],
    ]);
  });

  it('says why there is none, by the packages’ titles', async () => {
    // Tidy 5e Sheets is for D&D 5e alone, but Pathfinder 2e is pinned.
    const setup: ProjectSetup = {
      ...BASE,
      system: { id: 'pf2e', version: '7.4.0' },
      modules: [{ id: 'tidy5e-sheet', version: '10.0.2' }],
      pinned: ['system'],
      removed: ['old-module'],
    };
    const plan = await planHypothetical(catalogue(RELEASES, TITLES), BASE, setup, AT);
    if (plan.outcome.kind !== 'impossible') throw new Error(`Planned: ${JSON.stringify(plan.outcome)}`);
    expect(plan.outcome.noSystem).toBe(false);
    expect(plan.outcome.explanation.join('\n')).toContain('Tidy 5e Sheets');
  });

  it('names Foundry VTT, where it is why there is none', async () => {
    // D&D 5e 5.2.4 runs on Foundry VTT 14, but 13 is pinned.
    const setup: ProjectSetup = {
      ...BASE,
      system: { id: 'dnd5e', version: '5.2.4' },
      modules: [],
      pinned: ['core', 'system'],
      removed: ['tidy5e-sheet', 'old-module'],
    };
    const plan = await planHypothetical(catalogue(RELEASES, TITLES), BASE, setup, AT);
    if (plan.outcome.kind !== 'impossible') throw new Error(`Planned: ${JSON.stringify(plan.outcome)}`);
    expect(plan.outcome.explanation.join('\n')).toContain('Foundry VTT');
  });

  it('marks a version planned older than the base’s, as going back', async () => {
    // Midi QOL 12, pinned, needs libWrapper 1.11 at most; the base has 1.12.0.
    const releases = [
      ...RELEASES,
      release('module', 'lib-wrapper', '1.11.0'),
      release('module', 'midi-qol', '12.0.0', { requires: [{ id: 'lib-wrapper', maximum: '1.11.0' }] }),
    ];
    const base: ProjectSetup = { ...BASE, modules: [{ id: 'lib-wrapper', version: '1.12.0' }] };
    const setup: ProjectSetup = {
      ...base,
      modules: [...base.modules, { id: 'midi-qol', version: '12.0.0' }],
      pinned: ['module:midi-qol'],
      removed: [],
    };
    const plan = await planHypothetical(catalogue(releases, TITLES), base, setup, AT);
    if (plan.outcome.kind !== 'ready') throw new Error(`Not planned: ${JSON.stringify(plan.outcome)}`);
    expect(plan.outcome.steps.find(step => step.key === 'module:lib-wrapper')).toMatchObject({
      base: '1.12.0',
      planned: '1.11.0',
      older: true,
    });
    // Why: the chain from what is pinned to it.
    const because = plan.outcome.steps.find(step => step.key === 'module:lib-wrapper')?.because ?? [];
    expect(because.join('\n')).toContain('Midi QOL');
    expect(because.join('\n')).toContain('libWrapper');
    // Newer, or new, is not.
    expect(plan.outcome.steps.find(step => step.key === 'core')?.older).toBeUndefined();
    expect(plan.outcome.steps.find(step => step.key === 'module:midi-qol')?.older).toBeUndefined();
  });

  it('says why a version not the newest was chosen, and nothing more of the newest, or one pinned', async () => {
    // Midi QOL 12, pinned, needs libWrapper 1.11 at most, though 1.12.0 is the newest.
    const releases = [
      ...RELEASES,
      release('module', 'lib-wrapper', '1.11.0'),
      release('module', 'lib-wrapper', '1.13.0-beta.1'),
      release('module', 'midi-qol', '12.0.0', { requires: [{ id: 'lib-wrapper', maximum: '1.11.0' }] }),
    ];
    const base: ProjectSetup = { ...BASE, modules: [] };
    const setup: ProjectSetup = {
      ...base,
      modules: [{ id: 'midi-qol', version: '12.0.0' }],
      pinned: ['module:midi-qol'],
      removed: [],
    };
    const plan = await planHypothetical(catalogue(releases, TITLES), base, setup, AT);
    if (plan.outcome.kind !== 'ready') throw new Error(`Not planned: ${JSON.stringify(plan.outcome)}`);
    const step = (key: string) =>
      plan.outcome.kind === 'ready' ? plan.outcome.steps.find(kept => kept.key === key) : undefined;
    // Its newest, but a pre-release, the plan does not choose.
    expect(step('module:lib-wrapper')).toMatchObject({ planned: '1.11.0', newer: '1.12.0' });
    expect(step('module:lib-wrapper')?.because?.join('\n')).toContain('Midi QOL');
    expect(step('module:midi-qol')?.newer).toBeUndefined();
    expect(step('module:midi-qol')?.because).toBeUndefined();
    expect(step('system:dnd5e')?.newer).toBeUndefined();
  });

  // Regression (to-do 105): the version asked after was pinned to ask, and the resolver's words called it pinned, and
  // ended "the requirements cannot be met", beside a plan that met them; and the world's system was "the world's
  // system exactly when it is installed".
  it('says why the newest cannot be had, of the version asked after, not as though it were pinned', async () => {
    // D&D 5e 5.1.10 is pinned; Tidy 5e 10.1.0, the newest, runs only in 5.2 or later.
    const base: ProjectSetup = { ...BASE, modules: [] };
    const setup: ProjectSetup = {
      ...base,
      modules: [{ id: 'tidy5e-sheet', version: '10.0.2' }],
      pinned: ['system'],
      removed: [],
    };
    const plan = await planHypothetical(catalogue(RELEASES, TITLES), base, setup, AT);
    if (plan.outcome.kind !== 'ready') throw new Error(`Not planned: ${JSON.stringify(plan.outcome)}`);
    const tidy = plan.outcome.steps.find(step => step.key === 'module:tidy5e-sheet');
    expect(tidy).toMatchObject({ planned: '10.0.2', newer: '10.1.0' });
    expect(tidy?.because).toEqual([
      'Because Tidy 5e Sheets 10.1.0 runs only in D&D 5e 5.2 or later and the world’s system is D&D 5e 5.1.10, ' +
        'Tidy 5e Sheets 10.1.0 cannot be used with D&D 5e 5.1.10.',
      'So, because D&D 5e 5.1.10 is pinned, Tidy 5e Sheets 10.1.0 cannot be used.',
    ]);
  });

  // Regression: with the version asked after left out of the premises, a last sentence could say only what the one
  // before had concluded: "So, Dungeons & Dragons Fifth Edition 5.1.10 cannot be used."
  it('does not say again, as its own sentence, why the version asked after cannot be used', async () => {
    // D&D 5e 5.2.4 needs Foundry VTT 14; 13.351 is pinned, so it goes back to 5.1.10.
    const base: ProjectSetup = { core: '14.360', system: { id: 'dnd5e', version: '5.2.4' }, modules: [] };
    const setup: ProjectSetup = { ...base, core: '13.351', pinned: ['core'], removed: [] };
    const plan = await planHypothetical(catalogue(RELEASES, TITLES), base, setup, AT);
    if (plan.outcome.kind !== 'ready') throw new Error(`Not planned: ${JSON.stringify(plan.outcome)}`);
    expect(plan.outcome.steps.find(step => step.key === 'system:dnd5e')).toMatchObject({
      planned: '5.1.10',
      older: true,
      because: [
        'Because D&D 5e 5.2.4 depends on Foundry VTT 14 or later and Foundry VTT 13.351 is pinned, D&D 5e 5.2.4 cannot be used.',
      ],
    });
  });

  // Regression: the version selector offers every build of Foundry VTT, but the resolver took only stable ones, so a
  // project pinned to a testing build, such as 13.332, had no plan: "no version of Foundry VTT 13.332 is available".
  it("plans for a build of Foundry VTT that is not stable, when it is the setup's, as EMMA does", async () => {
    const store = catalogue(RELEASES, TITLES);
    store.coreReleases.mockResolvedValue([
      { version: '13.340', generation: 13, channel: 'testing' },
      { version: '13.351', generation: 13, channel: 'stable' },
      { version: '14.360', generation: 14, channel: 'stable' },
    ]);
    const base: ProjectSetup = { ...BASE, modules: [] };
    const setup: ProjectSetup = { ...base, core: '13.340', pinned: ['core'], removed: [] };
    const plan = await planHypothetical(store, base, setup, AT);
    if (plan.outcome.kind !== 'ready') throw new Error(`Not planned: ${JSON.stringify(plan.outcome)}`);
    expect(plan.outcome.versions.core).toBe('13.340');
    // Unpinned, the newest stable build is chosen, not another testing one.
    const unpinned = await planHypothetical(store, base, { ...base, core: '13.340', pinned: [], removed: [] }, AT);
    if (unpinned.outcome.kind !== 'ready') throw new Error(`Not planned: ${JSON.stringify(unpinned.outcome)}`);
    expect(unpinned.outcome.versions.core).not.toBe('13.340');
  });

  it('says nothing holds a version back that goes back only to have newer versions of the rest', async () => {
    // Alpha 2, the newest, needs Beta 1 at most; Alpha 1 works with Beta 2, the base's. Beta listed first, the
    // resolver settles Alpha first, at its newest, and Beta goes back, though it could be kept.
    const releases = [
      ...RELEASES,
      release('module', 'alpha', '1.0.0'),
      release('module', 'alpha', '2.0.0', { requires: [{ id: 'beta', maximum: '1.0.0' }] }),
      release('module', 'beta', '1.0.0'),
      release('module', 'beta', '2.0.0'),
    ];
    const base: ProjectSetup = {
      ...BASE,
      modules: [
        { id: 'beta', version: '2.0.0' },
        { id: 'alpha', version: '1.0.0' },
      ],
    };
    const plan = await planHypothetical(catalogue(releases, TITLES), base, { ...base, pinned: [], removed: [] }, AT);
    if (plan.outcome.kind !== 'ready') throw new Error(`Not planned: ${JSON.stringify(plan.outcome)}`);
    const back = plan.outcome.steps.filter(step => step.older === true);
    expect(back.map(step => [step.key, step.base, step.planned])).toEqual([['module:beta', '2.0.0', '1.0.0']]);
    // Kept at 2.0.0, there is a setup, with Alpha 1: nothing holds it back.
    expect(back[0]?.because).toEqual([]);
  });

  it('requires the versions of the game system a module declares: one pinned outside them has no plan', async () => {
    // Tidy 5e 10.1.0 declares D&D 5e 5.2 or later; 5.1.10 is pinned, and so is it.
    const setup: ProjectSetup = {
      ...BASE,
      modules: [{ id: 'tidy5e-sheet', version: '10.1.0' }],
      pinned: ['system', 'module:tidy5e-sheet'],
      removed: ['old-module'],
    };
    const plan = await planHypothetical(catalogue(RELEASES, TITLES), BASE, setup, AT);
    if (plan.outcome.kind !== 'impossible') throw new Error(`Planned: ${JSON.stringify(plan.outcome)}`);
    expect(plan.outcome.explanation.join('\n')).toContain('Tidy 5e Sheets');
  });

  it('takes a version not on Foundry’s listing only where no listed one fits, and marks it', async () => {
    // Alpha 2.0.0 is newer, but published only elsewhere: the listed 1.0.0 is taken. Beta and Delta 5e have no other.
    const releases = [
      release('system', 'delta5e', '1.0.0', { unlisted: true }),
      release('module', 'alpha', '1.0.0'),
      release('module', 'alpha', '2.0.0', { unlisted: true }),
      release('module', 'beta', '0.1.0', { unlisted: true }),
    ];
    const base: ProjectSetup = { core: '13.351', system: null, modules: [] };
    const setup: ProjectSetup = {
      core: '13.351',
      system: { id: 'delta5e', version: '1.0.0' },
      modules: [
        { id: 'alpha', version: '1.0.0' },
        { id: 'beta', version: '0.1.0' },
      ],
      pinned: [],
      removed: [],
    };
    const plan = await planHypothetical(catalogue(releases, TITLES), base, setup, AT);
    if (plan.outcome.kind !== 'ready') throw new Error(`Not planned: ${JSON.stringify(plan.outcome)}`);
    const step = (key: string) =>
      plan.outcome.kind === 'ready' ? plan.outcome.steps.find(kept => kept.key === key) : undefined;
    expect(step('module:alpha')).toMatchObject({ planned: '1.0.0' });
    expect(step('module:alpha')?.unlisted).toBeUndefined();
    expect(step('module:beta')).toMatchObject({ planned: '0.1.0', unlisted: true });
    expect(step('system:delta5e')).toMatchObject({ planned: '1.0.0', unlisted: true });
  });

  it('takes the newest versions made for the game system pinned, not the newest of all', async () => {
    // As the catalogue holds them: D&D 5e 5.3.3 pinned; Midi QOL and DAE 14 are made for 6, their 13s for 5.3.
    const system = (minimum: string, maximum: string) => [{ id: 'dnd5e', minimum, maximum }];
    const releases = [
      release('system', 'dnd5e', '5.3.3'),
      release('system', 'dnd5e', '6.1.2'),
      release('module', 'midi-qol', '13.0.66', {
        systems: system('5.2.0', '5.3.99'),
        requires: [{ id: 'dae', minimum: '13.0.23' }],
      }),
      release('module', 'midi-qol', '14.7.1', {
        systems: system('6.1.0', '6.1.999'),
        requires: [{ id: 'dae', minimum: '14.6.10' }],
      }),
      release('module', 'dae', '13.0.33', { systems: system('5.0', '5.3.99') }),
      release('module', 'dae', '14.6.10', { systems: system('6.0.6', '6.999') }),
    ];
    const base: ProjectSetup = {
      core: '13.351',
      system: { id: 'dnd5e', version: '5.3.3' },
      modules: [
        { id: 'midi-qol', version: '13.0.66' },
        { id: 'dae', version: '13.0.33' },
      ],
    };
    const plan = await planHypothetical(
      catalogue(releases, TITLES),
      base,
      { ...base, pinned: ['system'], removed: [] },
      AT,
    );
    if (plan.outcome.kind !== 'ready') throw new Error(`Not planned: ${JSON.stringify(plan.outcome)}`);
    expect(plan.outcome.versions).toMatchObject({
      system: '5.3.3',
      'module:midi-qol': '13.0.66',
      'module:dae': '13.0.33',
    });
    expect(plan.outcome.steps.map(step => step.key)).not.toContain('module:midi-qol');
  });

  it('waits for manifests the catalogue has not read, which the answer depends on', async () => {
    const releases = [
      ...RELEASES.filter(kept => kept.package.id !== 'lib-wrapper'),
      release('module', 'lib-wrapper', '1.12.0', { detail: 'listed' }),
    ];
    const setup: ProjectSetup = { ...BASE, modules: [{ id: 'midi-qol', version: '13.0.53' }], removed: ['old-module'] };
    const plan = await planHypothetical(catalogue(releases, TITLES), BASE, setup, AT);
    expect(plan.outcome).toEqual({ kind: 'pending', packages: ['libWrapper 1.12.0'] });
  });
});

describe('the order to install modules', () => {
  it('is each after those it requires, else as given, even where they require each other', () => {
    const a = release('module', 'a', '1', { requires: [{ id: 'b' }] });
    const b = release('module', 'b', '1', { requires: [{ id: 'a' }] });
    const c = release('module', 'c', '1', { requires: [{ id: 'elsewhere' }] });
    expect(installOrder([c, a, b]).map(module => module.package.id)).toEqual(['c', 'b', 'a']);
  });
});
