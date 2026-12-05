/**
 * Plans: the way from a project's base to one of its hypotheticals. The hypothetical's game system and modules are each
 * required, each module at a version made for the game system's version (`PLAN_POLICY`), at the versions it pins, if it pins them, and at the newest that work with those and one another if not;
 * the way is each change from the base to the setup found, in the order to make it: Foundry VTT first, the game system
 * next, then the modules, each after those it requires, then what goes; one that goes back to an older version than the
 * base's is marked. Where there is no such setup, the resolver says
 * why; where the answer depends on releases whose manifests the catalogue has not read, it is pending until it has.
 */
import { packageKey } from '@mondarth/fvtt-package-catalogue-contract';
import {
  CORE,
  englishMessages,
  explain,
  explanationText,
  foundryOrder,
  looksLikePrerelease,
  resolve,
} from '@mondarth/fvtt-resolver';

import { PIN_CORE, PIN_SYSTEM, pinModule } from '../projects.js';
import { plainText } from './browse.js';
import { gatherUniverse } from './universe.js';

import type { PackageRef } from '@mondarth/fvtt-package-catalogue-contract';
import type {
  ExplanationMessages,
  PackageVersion,
  Policy,
  Release,
  Requirements,
  Universe,
} from '@mondarth/fvtt-resolver';
import type { Plan, PlanStep, ProjectSetup } from '../projects.js';
import type { CatalogueStore } from './store/types.js';

/**
 * How a plan reads what releases declare, beyond the resolver's defaults: a module's game system versions are required,
 * not only preferred, as EMMA plans them, so that no plan takes a module made for other versions of the system it has.
 */
export const PLAN_POLICY = { systemCompatibility: 'require' } as const;

/**
 * The policy for planning a setup: {@link PLAN_POLICY}, with the builds of Foundry VTT it may choose: the stable ones,
 * and those of the setup's own build's channel, as EMMA allows the installed build's, so that a setup on a testing build
 * can be planned, while one not on it is planned onto a stable build, not another testing one.
 *
 * @param universe - What may be chosen from
 * @param core - The setup's build of Foundry VTT, if it has one
 * @returns The policy
 */
export function planPolicy(universe: Pick<Universe, 'core'>, core: string | null): Partial<Policy> {
  const channel = universe.core.find(build => build.version === core)?.channel ?? 'stable';
  return { ...PLAN_POLICY, coreChannels: [...new Set(['stable' as const, channel])] };
}

/** Foundry VTT, as a plan names it. */
export const CORE_TITLE = 'Foundry VTT';

/**
 * The modules in the order to install them: each after those of them it requires, otherwise as given.
 * @param modules - The modules
 * @returns They, in that order
 */
export function installOrder(modules: readonly Release[]): Release[] {
  const byKey = new Map(modules.map(module => [packageKey(module.package), module]));
  const ordered: Release[] = [];
  const placed = new Set<string>();
  const place = (module: Release, visiting: Set<string>): void => {
    const key = packageKey(module.package);
    if (placed.has(key) || visiting.has(key)) return;
    visiting.add(key);
    for (const required of module.relationships.requires) {
      const first = byKey.get(packageKey(required.package));
      if (first !== undefined) place(first, visiting);
    }
    placed.add(key);
    ordered.push(module);
  };
  for (const module of modules) place(module, new Set());
  return ordered;
}

/**
 * What a plan is made from, once gathered from the catalogue: all that making it needs, as plain data, so that a thread
 * of its own can make it (`plan-pool.ts`), and the server's main thread is not held by the resolver while it does.
 */
export interface PlanInputs {
  /** When it is planned, as the plan says. */
  readonly plannedAt: string;
  readonly base: ProjectSetup;
  /** The hypothetical, as it is shown, with a game system. */
  readonly setup: ProjectSetup & { readonly system: NonNullable<ProjectSetup['system']> };
  /** Its game system and modules, and everything they need, all held. */
  readonly universe: Universe;
  /** The titles of every package the plan may name, by key, as the catalogue gives them. */
  readonly titles: Readonly<Record<string, string>>;
}

/** What makes a plan from what was gathered: on the server's main thread, or a thread of its own. */
export type Planner = (inputs: PlanInputs) => Promise<Plan>;

/** Makes the plan here, on the thread that asks: for tests, and the development server, which has no plan threads. */
export const planInProcess: Planner = inputs => Promise.resolve(planFrom(inputs));

/** A package's title, as plain text, or its ID where it has none. */
const titleIn =
  (titles: Readonly<Record<string, string>>) =>
  (key: string): string =>
    key === CORE ? CORE_TITLE : plainText(titles[key] ?? '') || key.slice(key.indexOf(':') + 1);

/**
 * Gathers what a plan is made from, from the catalogue: its universe, and the titles it may name. Where there is
 * nothing to plan, no game system, or the catalogue does not yet hold all it needs, that is the plan.
 *
 * @param store - The catalogue
 * @param base - The project's base
 * @param setup - The hypothetical, as it is shown: its base, but what it pins, removes and adds
 * @param now - The time now
 * @returns What to plan from, or the plan
 */
export async function gatherPlan(
  store: CatalogueStore,
  base: ProjectSetup,
  setup: ProjectSetup,
  now: Date = new Date(),
): Promise<PlanInputs | Plan> {
  const plannedAt = now.toISOString();
  const system = setup.system;
  // A world has a game system: without one, there is nothing to plan.
  if (system === null)
    return { plannedAt, base, setup, outcome: { kind: 'impossible', noSystem: true, explanation: [] } };

  const systemRef: PackageRef = { type: 'system', id: system.id };
  const moduleRefs: PackageRef[] = setup.modules.map(({ id }) => ({ type: 'module', id }));
  const gathered = await gatherUniverse(store, [systemRef, ...moduleRefs], { now });
  // The titles of every package the plan may name, and those alone: those asked for, the base's, and the closure's.
  const named = new Map<string, PackageRef>();
  for (const ref of [
    systemRef,
    ...moduleRefs,
    ...(base.system === null ? [] : [{ type: 'system', id: base.system.id } as const]),
    ...base.modules.map(({ id }) => ({ type: 'module', id }) as const),
    ...gathered.universe.releases.map(release => release.package),
    ...gathered.pending,
  ])
    named.set(packageKey(ref), ref);
  const titles = Object.fromEntries(await store.titlesOf([...named.values()]));

  // What the catalogue does not hold yet it has queued: until it holds them, there is no plan.
  if (gathered.pending.length > 0) {
    const titleOf = titleIn(titles);
    return {
      plannedAt,
      base,
      setup,
      outcome: { kind: 'pending', packages: gathered.pending.map(ref => titleOf(packageKey(ref))) },
    };
  }
  return { plannedAt, base, setup: { ...setup, system }, universe: gathered.universe, titles };
}

/**
 * Plans the way from a project's base to one of its hypotheticals: gathers what it is made from, then has the planner
 * make it.
 *
 * @param store - The catalogue
 * @param base - The project's base
 * @param setup - The hypothetical, as it is shown: its base, but what it pins, removes and adds
 * @param now - The time now
 * @param planner - What makes it: here, unless the server gives its plan threads
 * @returns The plan
 */
export async function planHypothetical(
  store: CatalogueStore,
  base: ProjectSetup,
  setup: ProjectSetup,
  now: Date = new Date(),
  planner: Planner = planInProcess,
): Promise<Plan> {
  const gathered = await gatherPlan(store, base, setup, now);
  return 'outcome' in gathered ? gathered : planner(gathered);
}

/**
 * The words for why a version cannot be had, which the planner asks by pinning it, and having the resolver explain why
 * no setup has it: it is the version asked after, not one pinned, so it is no premise, and the conclusion is that it
 * cannot be used, not that the requirements cannot be met.
 *
 * @param messages - The plan's words
 * @param asked - The version asked after, as the resolver writes it: its package's title and the version
 * @returns The words
 */
export function whyNotMessages(messages: ExplanationMessages, asked: string): ExplanationMessages {
  // Where it is neither left out as a premise nor the conclusion, it is said to be wanted, as it is.
  const wanted = `${asked} is wanted`;
  const failed = messages.forbidden(asked);
  /** The premises, but that the version asked after is wanted. */
  const premises = (...given: string[]) => given.filter(premise => premise !== wanted);
  return {
    ...messages,
    pin: on => (on === asked ? wanted : messages.pin(on)),
    failed,
    because: (a, b, conclusion) => {
      const [one, two] = premises(a, b);
      if (one === undefined) return messages.sentence(conclusion);
      return two === undefined ? `Because ${one}, ${conclusion}.` : messages.because(one, two, conclusion);
    },
    andBecause: (a, conclusion, so) => {
      const [one] = premises(a);
      if (one !== undefined) return messages.andBecause(one, conclusion, so);
      return so ? `So, ${conclusion}.` : messages.sentence(conclusion);
    },
    andBecauseBoth: (a, b, conclusion, so) => {
      const [one, two] = premises(a, b);
      if (one === undefined) return so ? `So, ${conclusion}.` : messages.sentence(conclusion);
      return two === undefined
        ? messages.andBecause(one, conclusion, so)
        : messages.andBecauseBoth(one, two, conclusion, so);
    },
  };
}

/**
 * Makes a plan from what was gathered, the resolver's work alone: no catalogue, no I/O. It takes as long as resolving
 * takes, which may be long, so the server runs it on a thread of its own.
 *
 * @param inputs - What was gathered
 * @returns The plan
 */
export function planFrom({ plannedAt, base, setup, universe, titles }: PlanInputs): Plan {
  const made = (outcome: Plan['outcome']): Plan => ({ plannedAt, base, setup, outcome });
  const policy = planPolicy(universe, setup.core);
  const { system } = setup;
  const pinned = setup.pinned ?? [];
  const systemRef: PackageRef = { type: 'system', id: system.id };
  const moduleRefs: PackageRef[] = setup.modules.map(({ id }) => ({ type: 'module', id }));
  const titleOf = titleIn(titles);

  const pins: PackageVersion[] = [
    ...(pinned.includes(PIN_CORE) && setup.core !== null ? [{ package: CORE, version: setup.core }] : []),
    ...(pinned.includes(PIN_SYSTEM) ? [{ package: packageKey(systemRef), version: system.version }] : []),
    ...setup.modules
      .filter(({ id }) => pinned.includes(pinModule(id)))
      .map(({ id, version }) => ({ package: packageKey({ type: 'module', id }), version })),
  ];
  const requirements: Requirements = {
    require: [systemRef, ...moduleRefs].map(ref => ({ package: packageKey(ref) })),
    pins,
  };
  const messages: ExplanationMessages = { ...englishMessages, name: titleOf };
  /** Why there is no setup, in the resolver's words, by the packages' titles, one sentence to a line. */
  const explanationOf = (failure: Parameters<typeof explain>[0], words = messages): string[] =>
    explanationText(explain(failure, words)).split('\n').filter(Boolean);
  const resolution = resolve(universe, requirements, { policy });
  if (!resolution.ok) {
    if ('needs' in resolution)
      return made({
        kind: 'pending',
        packages: [...new Set(resolution.needs.map(need => `${titleOf(need.package)} ${need.version}`))],
      });
    return made({ kind: 'impossible', noSystem: false, explanation: explanationOf(resolution.failure) });
  }

  const found = resolution.setup;
  const steps: PlanStep[] = [];
  const why = (pin: string): PlanStep['why'] => (pinned.includes(pin) ? 'pinned' : 'newest');
  const manifestOf = (release: Release): string | null => release.versionManifest ?? null;

  if (found.core !== base.core)
    steps.push({
      key: CORE,
      title: CORE_TITLE,
      base: base.core,
      planned: found.core,
      why: why(PIN_CORE),
      manifest: null,
    });

  const systemKey = packageKey(found.system.package);
  if (base.system !== null && base.system.id !== found.system.package.id) {
    const gone = packageKey({ type: 'system', id: base.system.id });
    steps.push({
      key: gone,
      title: titleOf(gone),
      base: base.system.version,
      planned: null,
      why: 'removed',
      manifest: null,
    });
  }
  const systemBase = base.system?.id === found.system.package.id ? base.system.version : null;
  if (systemBase !== found.system.version)
    steps.push({
      key: systemKey,
      title: titleOf(systemKey),
      base: systemBase,
      planned: found.system.version,
      why: why(PIN_SYSTEM),
      manifest: manifestOf(found.system),
      ...(found.system.unlisted === true && { unlisted: true }),
    });

  const chosen = new Set(setup.modules.map(({ id }) => id));
  for (const module of installOrder(found.modules)) {
    const { id } = module.package;
    const key = packageKey(module.package);
    const before = base.modules.find(kept => kept.id === id)?.version ?? null;
    if (before === module.version) continue;
    const needer = found.modules.find(other =>
      other.relationships.requires.some(required => packageKey(required.package) === key),
    );
    steps.push({
      key,
      title: titleOf(key),
      base: before,
      planned: module.version,
      ...(chosen.has(id)
        ? { why: why(pinModule(id)) }
        : { why: 'required' as const, ...(needer !== undefined && { by: titleOf(packageKey(needer.package)) }) }),
      manifest: manifestOf(module),
      ...(module.unlisted === true && { unlisted: true }),
    });
  }
  for (const module of base.modules) {
    if (found.modules.some(kept => kept.package.id === module.id)) continue;
    const key = packageKey({ type: 'module', id: module.id });
    steps.push({ key, title: titleOf(key), base: module.version, planned: null, why: 'removed', manifest: null });
  }

  /**
   * Why a version cannot be had, with the rest, as the resolver explains a setup with it pinned too, in words that ask
   * after it rather than pin it (`whyNotMessages`): none if it can.
   * @param key - The package
   * @param version - The version
   * @returns Why, one sentence to a line
   */
  const whyNot = (key: string, version: string): string[] => {
    const having = resolve(
      universe,
      { ...requirements, pins: [...pins.filter(pin => pin.package !== key), { package: key, version }] },
      { policy },
    );
    if (having.ok || 'needs' in having) return [];
    const asked = messages.term(titleOf(key), messages.exactly(version));
    const lines = explanationOf(having.failure, whyNotMessages(messages, asked));
    // With the version asked after left out of the premises, the last sentence may say only what the one before
    // concluded: "So, it cannot be used." It is left out.
    const failed = messages.forbidden(asked);
    const restated = new Set([`So, ${failed}.`, messages.sentence(failed)]);
    const kept: string[] = [];
    let previous = '';
    for (const line of lines) {
      if (!(restated.has(line) && previous.endsWith(`${failed}.`))) kept.push(line);
      previous = line;
    }
    return kept;
  };
  /** The newest version the catalogue knows of a package, but pre-releases, as a plan may choose it. */
  const newestOf = (key: string): string | undefined => {
    const known =
      key === CORE
        ? universe.core.filter(release => release.channel === 'stable').map(release => release.version)
        : universe.releases
            .filter(release => packageKey(release.package) === key && !looksLikePrerelease(release.version))
            .map(release => release.version);
    return known.sort((a, b) => foundryOrder.compare(b, a))[0];
  };

  // Each change says why it was chosen: one older than the base's goes back, and is warned of, with why the base's
  // cannot be kept; another, not pinned nor the newest, with why the newest cannot be had.
  const marked = steps.map((step): PlanStep => {
    const { base, planned } = step;
    if (planned === null) return step;
    if (base !== null && foundryOrder.compare(planned, base) < 0)
      return { ...step, older: true, because: whyNot(step.key, base) };
    if (step.why === 'pinned') return step;
    const newest = newestOf(step.key);
    if (newest === undefined || foundryOrder.compare(newest, planned) <= 0) return step;
    return { ...step, newer: newest, because: whyNot(step.key, newest) };
  });

  const versions: Record<string, string> = { [PIN_CORE]: found.core, [PIN_SYSTEM]: found.system.version };
  for (const module of found.modules) versions[pinModule(module.package.id)] = module.version;
  return made({ kind: 'ready', steps: marked, versions });
}
