<!--
  A project's setup, to view or change: the Foundry VTT core version, from its builds; the game system, by its ID, and
  its version, from those the catalogue knows; and the modules, each at a version, which are added from the catalogue's
  list below. Each change is given back whole (`onChange`). Read-only, as for someone whose subscription lapsed, it
  shows the setup without the means to change it.
-->
<script lang="ts">
  import { Button, Field } from '@mondarth/ui';

  import { m } from '#lib/paraglide/messages.js';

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
  }

  let { setup, coreVersions, systems, lookUp, onChange, readonly = false }: Props = $props();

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

  /** The system typed: its ID, as entered, until it is a system's. */
  let systemTyped = $derived(setup.system?.id ?? '');

  /**
   * Chooses the game system by its ID, at its newest version.
   * @param systemId - Its ID, as entered
   */
  async function chooseSystem(systemId: string): Promise<void> {
    const trimmed = systemId.trim();
    if (trimmed === '') {
      onChange({ ...setup, system: null });
      return;
    }
    if (trimmed === setup.system?.id) return;
    await ask('system', trimmed);
    const found = known[`system:${trimmed}`];
    if (found === undefined || found === 'failed' || found.versions[0] === undefined) return;
    onChange({ ...setup, system: { id: trimmed, version: found.versions[0] } });
  }
</script>

<div class="setup">
  <Field id="{id}-core" label={m.setup_core()}>
    {#snippet children(field)}
      <select
        {...field}
        value={setup.core ?? ''}
        disabled={readonly}
        onchange={event => {
          const core = event.currentTarget.value;
          onChange({ ...setup, core: core === '' ? null : core });
        }}>
        <option value="">{m.setup_not_chosen()}</option>
        {#if setup.core !== null && !coreVersions.includes(setup.core)}
          <option value={setup.core}>{setup.core}</option>
        {/if}
        {#each coreVersions as version (version)}
          <option value={version}>{version}</option>
        {/each}
      </select>
    {/snippet}
  </Field>

  <div class="system">
    <Field id="{id}-system" label={m.setup_system()} hint={m.setup_system_hint()}>
      {#snippet children(field)}
        <input
          {...field}
          bind:value={systemTyped}
          list="{id}-systems"
          autocomplete="off"
          spellcheck="false"
          {readonly}
          onchange={event => void chooseSystem(event.currentTarget.value)} />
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
          <select
            {...field}
            value={system.version}
            disabled={readonly}
            onchange={event => {
              onChange({ ...setup, system: { id: system.id, version: event.currentTarget.value } });
            }}>
            {#each versionsOf('system', system.id, system.version) as version (version)}
              <option value={version}>{version}</option>
            {/each}
          </select>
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
          <li>
            <span class="title">{titleOf('module', module.id)}</span>
            <code>{module.id}</code>
            <select
              aria-label={m.setup_module_version({ title: titleOf('module', module.id) })}
              value={module.version}
              disabled={readonly}
              onchange={event => {
                const version = event.currentTarget.value;
                onChange({
                  ...setup,
                  modules: setup.modules.map(kept => (kept.id === module.id ? { id: module.id, version } : kept)),
                });
              }}>
              {#each versionsOf('module', module.id, module.version) as version (version)}
                <option value={version}>{version}</option>
              {/each}
            </select>
            {#if !readonly}
              <Button
                aria-label={m.setup_module_remove({ title: titleOf('module', module.id) })}
                onclick={() => {
                  onChange({ ...setup, modules: setup.modules.filter(kept => kept.id !== module.id) });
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

  .title {
    font-weight: var(--mdr-font-weight-strong);
  }

  code {
    color: var(--mdr-color-text-muted);
    font-family: var(--mdr-font-family-mono);
    font-size: var(--mdr-font-size-small);
  }

  li select {
    margin-inline-start: auto;
    font-family: var(--mdr-font-family-mono);
  }
</style>
