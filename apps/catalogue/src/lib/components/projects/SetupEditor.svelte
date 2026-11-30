<!--
  A project's setup, to view or change: the Foundry VTT core version, from its builds; the game system, by its ID, and
  its version, from those the catalogue knows; and the modules, each at a version, which are added from the catalogue's
  list below; those just taken in, as a module added needed them, are shown apart, and one at a version not on Foundry's
  package listing carries a flask. Each change is given back whole
  (`onChange`). In a hypothetical, each version has a pin, which, pressed, keeps it as it is in a plan; a version changed there is
  pinned, and a module removed is kept removed, though its base has it. Read-only, as
  for someone whose subscription lapsed, it shows the setup without the means to change it.
-->
<script lang="ts">
  import { Button, Field, WarningMark } from '@mondarth/ui';

  import { m } from '#lib/paraglide/messages.js';
  import UnlistedMark from './UnlistedMark.svelte';

  import { PIN_CORE, PIN_SYSTEM, pinModule, systemFit } from '#lib/projects.js';

  import type { LookUpVersions, PackageVersions, ProjectSetup } from '#lib/projects.js';

  interface Props {
    /** The setup, as it is now. */
    setup: ProjectSetup;
    /** Foundry VTT's builds, newest first. */
    coreVersions: readonly string[];
    /** The game systems in the catalogue, by title. */
    systems: readonly { readonly id: string; readonly title: string }[];
    /** Asks the catalogue for a package's title and versions. */
    lookUp: LookUpVersions;
    /** Gives back the setup changed. */
    onChange: (setup: ProjectSetup) => void;
    /** Whether it can only be viewed. */
    readonly?: boolean;
    /** The modules just taken in, as a module added needed them, by ID: shown apart. */
    required?: readonly string[];
    /** Whether each version can be pinned, as a hypothetical's are. */
    pinnable?: boolean;
    /** What a plan changes from the base, of what is not pinned, by pin key: shown apart. */
    planned?: readonly string[];
  }

  let {
    setup,
    coreVersions,
    systems,
    lookUp,
    onChange,
    readonly = false,
    required = [],
    pinnable = false,
    planned = [],
  }: Props = $props();

  /** What is pinned. */
  const pins = $derived(setup.pinned ?? []);

  /**
   * Pins a version, or unpins it.
   * @param key - What pins it
   */
  function togglePin(key: string): void {
    onChange({ ...setup, pinned: pins.includes(key) ? pins.filter(kept => kept !== key) : [...pins, key] });
  }

  /**
   * A setup changed, its version pinned, in a hypothetical: unpinned, the change would be the base's again.
   * @param changed - The setup, changed
   * @param key - What pins the version changed
   * @returns It
   */
  function pinnedIn(changed: ProjectSetup, key: string): ProjectSetup {
    return pinnable && !pins.includes(key) ? { ...changed, pinned: [...pins, key] } : changed;
  }

  const id = $props.id();

  /** What the catalogue gave of each package, by `type:id`: its title and versions, once asked for. */
  let known: Record<string, PackageVersions | 'failed'> = $state({});

  /**
   * Asks for a package's title and versions, once.
   * @param type - Whether it is a module or a game system
   * @param packageId - Its ID
   */
  async function ask(type: 'module' | 'system', packageId: string): Promise<void> {
    const key = `${type}:${packageId}`;
    if (key in known) return;
    try {
      const found = await lookUp(type, packageId);
      known = { ...known, [key]: found };
    } catch {
      known = { ...known, [key]: 'failed' };
    }
  }

  $effect(() => {
    if (setup.system !== null) void ask('system', setup.system.id);
    for (const module of setup.modules) void ask('module', module.id);
  });

  /**
   * The versions to offer of a package: those the catalogue knows, and the one chosen, should it know it not.
   * @param type - Whether it is a module or a game system
   * @param packageId - Its ID
   * @param chosen - The version chosen
   * @returns The versions, newest first
   */
  function versionsOf(type: 'module' | 'system', packageId: string, chosen: string): readonly string[] {
    const found = known[`${type}:${packageId}`];
    const versions = found === undefined || found === 'failed' ? [] : found.versions;
    return versions.includes(chosen) ? versions : [chosen, ...versions];
  }

  /**
   * A package's title, as the catalogue gives it, or else its ID.
   * @param type - Whether it is a module or a game system
   * @param packageId - Its ID
   * @returns Its title
   */
  function titleOf(type: 'module' | 'system', packageId: string): string {
    const found = known[`${type}:${packageId}`];
    return found === undefined || found === 'failed' ? packageId : found.title;
  }

  /**
   * How a module, at its version, fits the game system chosen: it is taken to, with none chosen, or while what it is
   * for is not known.
   * @param module - The module
   * @param module.id - Its ID
   * @param module.version - Its version
   * @returns How
   */
  function fitOf(module: { readonly id: string; readonly version: string }): ReturnType<typeof systemFit> {
    const found = known[`module:${module.id}`];
    const needs = found === undefined || found === 'failed' ? undefined : found.systems?.[module.version];
    return setup.system === null ? 'fits' : systemFit(needs, setup.system);
  }

  /**
   * The versions of a package not on Foundry's package listing, as far as the catalogue says.
   * @param type - Whether it is a module or a game system
   * @param packageId - Its ID
   * @returns They
   */
  function unlistedOf(type: 'module' | 'system', packageId: string): readonly string[] {
    const found = known[`${type}:${packageId}`];
    return found === undefined || found === 'failed' ? [] : (found.unlisted ?? []);
  }

  /** The system typed: its ID, as entered, until it is a system's. */
  let systemTyped = $derived(setup.system?.id ?? '');

  /**
   * Chooses the game system by its ID, at its newest version.
   * @param systemId - Its ID, as entered
   */
  async function chooseSystem(systemId: string): Promise<void> {
    const trimmed = systemId.trim();
    if (trimmed === '') {
      onChange(pinnedIn({ ...setup, system: null }, PIN_SYSTEM));
      return;
    }
    if (trimmed === setup.system?.id) return;
    await ask('system', trimmed);
    const found = known[`system:${trimmed}`];
    if (found === undefined || found === 'failed' || found.versions[0] === undefined) return;
    onChange(pinnedIn({ ...setup, system: { id: trimmed, version: found.versions[0] } }, PIN_SYSTEM));
  }
</script>

{#snippet pin(key: string, what: string)}
  {#if pinnable}
    <!-- Pinned, the version is kept as it is by a plan; else a plan takes the base's, or the newest that works. -->
    <button
      type="button"
      class="pin"
      aria-pressed={pins.includes(key)}
      aria-label={m.setup_pin({ what })}
      title={m.setup_pin({ what })}
      disabled={readonly}
      onclick={() => {
        togglePin(key);
      }}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path
          d="M6 1.5h4l-.5 4 2.5 2.5v1H8.75V14L8 15l-.75-1V9H4V8l2.5-2.5z"
          fill={pins.includes(key) ? 'currentColor' : 'none'}
          stroke="currentColor"
          stroke-width="1.25"
          stroke-linejoin="round" />
      </svg>
    </button>
  {/if}
{/snippet}

<div class="setup">
  <!-- What describes each version a plan changes from the base, for a screen reader. -->
  <span class="mdr-visually-hidden" id="{id}-planned">{m.setup_planned()}</span>
  <Field id="{id}-core" label={m.setup_core()}>
    {#snippet children(field)}
      <span class="choice">
        <select
          {...field}
          value={setup.core ?? ''}
          class={{ planned: planned.includes(PIN_CORE) }}
          aria-describedby={planned.includes(PIN_CORE) ? `${id}-planned` : undefined}
          disabled={readonly}
          onchange={event => {
            const core = event.currentTarget.value;
            onChange(pinnedIn({ ...setup, core: core === '' ? null : core }, PIN_CORE));
          }}>
          <option value="">{m.setup_not_chosen()}</option>
          {#if setup.core !== null && !coreVersions.includes(setup.core)}
            <option value={setup.core}>{setup.core}</option>
          {/if}
          {#each coreVersions as version (version)}
            <option value={version}>{version}</option>
          {/each}
        </select>
        {@render pin(PIN_CORE, m.setup_core())}
      </span>
    {/snippet}
  </Field>

  <div class="system">
    <Field id="{id}-system" label={m.setup_system()} hint={m.setup_system_hint()}>
      {#snippet children(field)}
        <span class="choice">
          <input
            {...field}
            bind:value={systemTyped}
            list="{id}-systems"
            autocomplete="off"
            spellcheck="false"
            {readonly}
            onchange={event => void chooseSystem(event.currentTarget.value)} />
          <!-- A world has a game system: modules without one cannot be planned. -->
          {#if setup.system === null && setup.modules.length > 0}
            <WarningMark label={m.setup_warning()}>{m.setup_system_missing()}</WarningMark>
          {/if}
        </span>
      {/snippet}
    </Field>
    <datalist id="{id}-systems">
      {#each systems as system (system.id)}
        <option value={system.id}>{system.title}</option>
      {/each}
    </datalist>
    {#if setup.system !== null}
      {@const system = setup.system}
      <Field id="{id}-system-version" label={m.setup_system_version({ title: titleOf('system', system.id) })}>
        {#snippet children(field)}
          <span class="choice">
            <select
              {...field}
              value={system.version}
              class={{ planned: planned.includes(PIN_SYSTEM) }}
              aria-describedby={planned.includes(PIN_SYSTEM) ? `${id}-planned` : undefined}
              disabled={readonly}
              onchange={event => {
                onChange(
                  pinnedIn({ ...setup, system: { id: system.id, version: event.currentTarget.value } }, PIN_SYSTEM),
                );
              }}>
              {#each versionsOf('system', system.id, system.version) as version (version)}
                <option value={version}>{version}</option>
              {/each}
            </select>
            {@render pin(PIN_SYSTEM, titleOf('system', system.id))}
          </span>
        {/snippet}
      </Field>
    {/if}
  </div>

  <section class="modules" aria-labelledby="{id}-modules">
    <h3 id="{id}-modules">{m.setup_modules({ count: String(setup.modules.length) })}</h3>
    {#if setup.modules.length === 0}
      <p class="none">{readonly ? m.setup_modules_none_readonly() : m.setup_modules_none()}</p>
    {:else}
      <ul>
        {#each setup.modules as module (module.id)}
          <li class={{ required: required.includes(module.id) }}>
            <span class="title">{titleOf('module', module.id)}</span>
            {#if setup.system !== null && fitOf(module) !== 'fits'}
              {@const words = {
                title: titleOf('module', module.id),
                version: module.version,
                system: titleOf('system', setup.system.id),
                systemVersion: setup.system.version,
              }}
              <WarningMark label={m.setup_warning()}>
                {fitOf(module) === 'other-system'
                  ? m.setup_module_incompatible(words)
                  : m.setup_module_other_version(words)}
              </WarningMark>
            {/if}
            {#if required.includes(module.id)}<span class="mdr-visually-hidden">({m.setup_module_needed()})</span>{/if}
            <code>{module.id}</code>
            <!-- At a version not on Foundry's listing: a flask, as EMMA marks one. -->
            {#if unlistedOf('module', module.id).includes(module.version)}<UnlistedMark />{/if}
            <select
              aria-label={m.setup_module_version({ title: titleOf('module', module.id) })}
              value={module.version}
              class={{ planned: planned.includes(pinModule(module.id)) }}
              aria-describedby={planned.includes(pinModule(module.id)) ? `${id}-planned` : undefined}
              disabled={readonly}
              onchange={event => {
                const version = event.currentTarget.value;
                onChange(
                  pinnedIn(
                    {
                      ...setup,
                      modules: setup.modules.map(kept => (kept.id === module.id ? { id: module.id, version } : kept)),
                    },
                    pinModule(module.id),
                  ),
                );
              }}>
              {#each versionsOf('module', module.id, module.version) as version (version)}
                <option value={version}>{version}</option>
              {/each}
            </select>
            {@render pin(pinModule(module.id), titleOf('module', module.id))}
            {#if !readonly}
              <Button
                aria-label={m.setup_module_remove({ title: titleOf('module', module.id) })}
                onclick={() => {
                  // Its pin goes with it; in a hypothetical, it is kept removed, though the base has it.
                  onChange({
                    ...setup,
                    modules: setup.modules.filter(kept => kept.id !== module.id),
                    ...(setup.pinned !== undefined && {
                      pinned: setup.pinned.filter(kept => kept !== pinModule(module.id)),
                    }),
                    ...(pinnable && { removed: [...(setup.removed ?? []), module.id] }),
                  });
                }}>
                {m.setup_remove()}
              </Button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

<style>
  .setup {
    display: grid;
    gap: var(--mdr-space-4);
  }

  /* A version, and its pin beside it. */
  .choice {
    display: inline-flex;
    gap: var(--mdr-space-1);
    align-items: center;
  }

  .system {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-3) var(--mdr-space-4);
    align-items: start;
  }

  h3 {
    margin: 0 0 var(--mdr-space-2);
    font-size: var(--mdr-font-size-body);
  }

  .none {
    margin: 0;
    color: var(--mdr-color-text-muted);
  }

  ul {
    display: grid;
    gap: var(--mdr-space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-1) var(--mdr-space-3);
    align-items: center;
    padding: var(--mdr-space-1) var(--mdr-space-2);
    border-block-end: var(--mdr-border-width-thin) solid var(--mdr-color-border);
  }

  /* A pin, beside what it pins: filled while pinned. */
  .pin {
    display: inline-grid;
    place-items: center;
    padding: var(--mdr-space-1);
    border: var(--mdr-border-width-thin) solid transparent;
    border-radius: var(--mdr-radius-small);
    background: none;
    color: var(--mdr-color-text-muted);
    cursor: pointer;
  }

  .pin[aria-pressed='true'] {
    color: var(--mdr-color-accent);
  }

  .pin:hover:not([disabled]) {
    border-color: var(--mdr-color-border);
  }

  .pin:focus-visible {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: var(--mdr-border-width-thin);
  }

  /* Just taken in, as a module added needed it: shown apart until anything else is done. */
  /* A version a plan changes from the base, of what is not pinned: in the plan's colour, until it is reset. */
  select.planned {
    border-color: var(--mdr-color-accent);
    background: color-mix(in srgb, var(--mdr-color-accent) 12%, var(--mdr-color-surface));
    color: var(--mdr-color-accent);
    font-weight: var(--mdr-font-weight-strong);
  }

  .required {
    background: color-mix(in srgb, var(--mdr-color-info) 16%, transparent);
  }

  .title {
    font-weight: var(--mdr-font-weight-strong);
  }

  code {
    color: var(--mdr-color-text-muted);
    font-family: var(--mdr-font-family-mono);
    font-size: var(--mdr-font-size-small);
  }

  /* As wide as each other, so that the pins beside them line up. */
  li select {
    min-width: 8rem;
    margin-inline-start: auto;
    font-family: var(--mdr-font-family-mono);
  }
</style>
