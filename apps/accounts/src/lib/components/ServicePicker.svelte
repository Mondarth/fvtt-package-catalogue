<!--
  The services a form chooses, such as those an offer adds time to: a checkbox for each service not retired, under its
  parent in the tree, each posting its id as `service`. Where one at least is to be chosen, the legend is marked so, as
  a required field is.
-->
<script lang="ts">
  import { Checkbox } from '@mondarth/ui';

  /** A service, as the picker shows it. */
  interface PickedService {
    readonly id: string;
    readonly name: string;
    readonly parentId: string | null;
    readonly retired: boolean;
  }

  interface Props {
    /** Its id, which each checkbox's id begins with. */
    id: string;
    /** Every service. */
    services: readonly PickedService[];
    /** What it chooses, such as "Services it adds time to". */
    legend: string;
    /** Those chosen at first. */
    chosen: readonly string[];
    /** The id of what says what is wrong with the choice, if anything is. */
    problemId?: string | undefined;
    /** Whether one at least is to be chosen. */
    required: boolean;
  }

  let { id, services, legend, chosen, problemId, required }: Props = $props();

  /**
   * The services under one, by name, each with how deep it is, and those under it after it; retired ones and those
   * under them left out.
   * @param parentId - Whose to take
   * @param depth - How deep they are
   * @returns The rows
   */
  function rowsUnder(parentId: string | null, depth: number): { service: PickedService; depth: number }[] {
    return services
      .filter(service => service.parentId === parentId && !service.retired)
      .sort((a, b) => a.name.localeCompare(b.name))
      .flatMap(service => [{ service, depth }, ...rowsUnder(service.id, depth + 1)]);
  }

  const rows = $derived(rowsUnder(null, 0));
</script>

<fieldset class="services" aria-describedby={problemId}>
  <legend>
    {legend}{#if required}<span class="required" aria-hidden="true">*</span>{/if}
  </legend>
  {#each rows as { service, depth } (service.id)}
    <div style:--depth={depth}>
      <Checkbox id="{id}-{service.id}" name="service" value={service.id} checked={chosen.includes(service.id)}>
        {service.name}
      </Checkbox>
    </div>
  {/each}
</fieldset>

<style>
  .services {
    display: grid;
    gap: var(--mdr-space-1);
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    margin-bottom: var(--mdr-space-1);
    padding: 0;
    font-weight: var(--mdr-font-weight-strong);
  }

  .required {
    margin-inline-start: var(--mdr-space-1);
    color: var(--mdr-color-danger);
  }

  div {
    padding-inline-start: calc(var(--depth) * var(--mdr-space-5));
  }
</style>
