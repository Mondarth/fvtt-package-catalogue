<!-- An open project, its setup changed and kept as the page keeps it, for the stories. -->
<script lang="ts">
  import { untrack } from 'svelte';

  import ProjectPanel from '../../src/lib/components/projects/ProjectPanel.svelte';
  import { CORE_VERSIONS, lookUpSample, SYSTEMS } from './project-samples.js';

  import type { ProjectSetup } from '../../src/lib/projects.js';

  interface Props {
    setup: ProjectSetup;
    hypothetical?: string | undefined;
    readonly?: boolean;
    /** Told of each setup kept. */
    saved: (setup: ProjectSetup) => void;
    closed: () => void;
  }

  let { setup, hypothetical, readonly = false, saved, closed }: Props = $props();
  // The setup it starts from: changed and kept from then on.
  let kept = $state(untrack(() => setup));
  let draft = $state(untrack(() => setup));
</script>

<ProjectPanel
  name="Saturday table"
  {hypothetical}
  saved={kept}
  {draft}
  {readonly}
  coreVersions={CORE_VERSIONS}
  systems={SYSTEMS}
  lookUp={lookUpSample}
  onChange={(changed: ProjectSetup) => {
    draft = changed;
  }}
  onSave={(changed: ProjectSetup) => {
    kept = changed;
    saved(changed);
  }}
  onClose={closed} />
