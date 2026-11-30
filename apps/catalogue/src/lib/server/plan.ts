/**
 * Plans: the way from a project's base to one of its hypotheticals. The hypothetical's game system and modules are each
 * required, at the versions it pins, if it pins them, and at the newest that work with those and one another if not;
 * the way is each change from the base to the setup found, in the order to make it: Foundry VTT first, the game system
 * next, then the modules, each after those it requires, then what goes; one that goes back to an older version than the
 * base's is marked. Where there is no such setup, the resolver says
 * why; where the answer depends on releases whose manifests the catalogue has not read, it is pending until it has.
 */
import { packageKey } from '@mondarth/fvtt-package-catalogue-contract';
import { CORE, englishMessages, explain, explanationText, foundryOrder, resolve } from '@mondarth/fvtt-resolver';

import { PIN_CORE, PIN_SYSTEM, pinModule } from '../projects.js';
import { browseIndex } from './browse.js';
import { gatherUniverse } from './universe.js';

import type { PackageRef } from '@mondarth/fvtt-package-catalogue-contract';
import type { PackageVersion, Release, Requirements } from '@mondarth/fvtt-resolver';
import type { Plan, PlanStep, ProjectSetup } from '../projects.js';
import type { CatalogueStore } from './store/types.js';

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
 * Plans the way from a project's base to one of its hypotheticals.
 * @param store - The catalogue
 * @param base - The project's base
 * @param setup - The hypothetical, as it is shown: its base, but what it pins, removes and adds
 * @param now - The time now
 * @returns The plan
 */
export async function planHypothetical(
  store: CatalogueStore,
  base: ProjectSetup,
  setup: ProjectSetup,
  now: Date = new Date(),
): Promise<Plan> {
  const made = (outcome: Plan['outcome']): Plan => ({ plannedAt: now.toISOString(), base, setup, outcome });
  const system = setup.system;
  // A world has a game system: without one, there is nothing to plan.
  if (system === null) return made({ kind: 'impossible', noSystem: true, explanation: [] });

  const pinned = setup.pinned ?? [];
  const systemRef: PackageRef = { type: 'system', id: system.id };
  const moduleRefs: PackageRef[] = setup.modules.map(({ id }) => ({ type: 'module', id }));
  const [gathered, index] = await Promise.all([
    gatherUniverse(store, [systemRef, ...moduleRefs], { now }),
    browseIndex(store),
  ]);
  const titleOf = (key: string): string =>
    key === CORE ? CORE_TITLE : (index.byKey.get(key)?.entry.title ?? key.slice(key.indexOf(':') + 1));

  // What the catalogue does not hold yet it has queued: until it holds them, there is no plan.
  if (gathered.pending.length > 0)
    return made({ kind: 'pending', packages: gathered.pending.map(ref => titleOf(packageKey(ref))) });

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
  const messages = { ...englishMessages, name: titleOf };
  /** Why there is no setup, in the resolver's words, by the packages' titles, one sentence to a line. */
  const explanationOf = (failure: Parameters<typeof explain>[0]): string[] =>
    explanationText(explain(failure, messages)).split('\n').filter(Boolean);
  const resolution = resolve(gathered.universe, requirements);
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
    });
  }
  for (const module of base.modules) {
    if (found.modules.some(kept => kept.package.id === module.id)) continue;
    const key = packageKey({ type: 'module', id: module.id });
    steps.push({ key, title: titleOf(key), base: module.version, planned: null, why: 'removed', manifest: null });
  }

  // A version planned older than the base's goes back: it is marked, to be warned of, with why the base's cannot be
  // kept, as the resolver explains a setup with it pinned too.
  const marked = steps.map(step => {
    if (step.base === null || step.planned === null || foundryOrder.compare(step.planned, step.base) >= 0) return step;
    const keeping = resolve(gathered.universe, {
      ...requirements,
      pins: [...pins.filter(pin => pin.package !== step.key), { package: step.key, version: step.base }],
    });
    return {
      ...step,
      older: true,
      because: keeping.ok || 'needs' in keeping ? [] : explanationOf(keeping.failure),
    };
  });

  const versions: Record<string, string> = { [PIN_CORE]: found.core, [PIN_SYSTEM]: found.system.version };
  for (const module of found.modules) versions[pinModule(module.package.id)] = module.version;
  return made({ kind: 'ready', steps: marked, versions });
}
