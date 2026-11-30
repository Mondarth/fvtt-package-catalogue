<!--
  The project open, above the catalogue's list: its name, and which of its setups is open, the base or one of its
  hypotheticals, to change and save. The setup shown is the one being changed (`draft`), which modules are added to from
  the catalogue's list; Save keeps it, and Revert goes back to the one kept. For someone whose subscription lapsed, it is
  read-only, and says so.
-->
<script lang="ts">
  import { Button, Notice } from '@mondarth/ui';

  import { m } from '#lib/paraglide/messages.js';
  import SetupEditor from './SetupEditor.svelte';

  import type { LookUpVersions, ProjectSetup } from '#lib/projects.js';
  import type { Snippet } from 'svelte';

  interface Props {
    /** The project's name. */
    name: string;
    /** The hypothetical's name, if one is open; else the base is. */
    hypothetical?: string | undefined;
    /** The setup as it is kept. */
    saved: ProjectSetup;
    /** The setup as it is being changed. */
    draft: ProjectSetup;
    /** Whether it can be changed, as a subscriber's, or only viewed. */
    readonly?: boolean;
    /** Foundry VTT's builds, newest first. */
    coreVersions: readonly string[];
    /** The game systems in the catalogue, by title. */
    systems: readonly { readonly id: string; readonly title: string }[];
    /** Asks the catalogue for a package's title and versions. */
    lookUp: LookUpVersions;
    /** Changes the setup being changed. */
    onChange: (setup: ProjectSetup) => void;
    /** Keeps the setup being changed. */
    onSave: (setup: ProjectSetup) => void;
    /** Closes the project. */
    onClose: () => void;
    /** The modules just taken in, as a module added needed them, by ID: shown apart. */
    required?: readonly string[];
    /** The setup as it is shown, if not as it is being changed: a hypothetical's, at the versions its plan gives. */
    shown?: ProjectSetup | undefined;
    /** What a plan changes from the base, of what is not pinned, by pin key: shown apart. */
    planned?: readonly string[];
    /** What follows the setup, such as a hypothetical's plan. */
    children?: Snippet | undefined;
  }

  let {
    name,
    hypothetical,
    saved,
    draft,
    readonly = false,
    coreVersions,
    systems,
    lookUp,
    onChange,
    onSave,
    onClose,
    required = [],
    shown,
    planned = [],
    children,
  }: Props = $props();

  const id = $props.id();
  /** Whether the setup has changed since it was kept. */
  const changed = $derived(JSON.stringify(saved) !== JSON.stringify(draft));
</script>

<section class="project" aria-labelledby="{id}-heading">
  <header class="head">
    <h2 id="{id}-heading">
      {name}
      <span class="which">· {hypothetical ?? m.project_base()}</span>
    </h2>
    <Button onclick={onClose}>{m.project_close()}</Button>
  </header>
  {#if readonly}
    <Notice type="note" icon>{m.project_readonly()}</Notice>
  {/if}
  <SetupEditor
    setup={shown ?? draft}
    {planned}
    {coreVersions}
    {systems}
    {lookUp}
    {onChange}
    {readonly}
    {required}
    pinnable={hypothetical !== undefined} />
  {#if !readonly}
    <div class="actions">
      <Button
        variant="primary"
        disabled={!changed}
        onclick={() => {
          onSave(draft);
        }}>
        {m.project_save()}
      </Button>
      <Button
        disabled={!changed}
        onclick={() => {
          onChange(saved);
        }}>
        {m.project_revert()}
      </Button>
      {#if changed}<span class="unsaved" role="status">{m.project_unsaved()}</span>{/if}
    </div>
  {/if}
  {@render children?.()}
</section>

<style>
  .project {
    display: grid;
    gap: var(--mdr-space-4);
    padding: var(--mdr-space-4);
  }

  .head {
    display: flex;
    gap: var(--mdr-space-3);
    align-items: baseline;
    justify-content: space-between;
  }

  h2 {
    margin: 0;
    font-size: var(--mdr-font-size-large);
  }

  .which {
    color: var(--mdr-color-text-muted);
    font-weight: var(--mdr-font-weight-regular);
  }

  .actions {
    display: flex;
    gap: var(--mdr-space-3);
    align-items: center;
  }

  .unsaved {
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }
</style>
