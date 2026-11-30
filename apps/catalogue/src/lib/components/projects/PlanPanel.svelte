<!--
  A hypothetical's plan, below it: the way from its project's base to it. With none, it offers to find the best
  available fit. A plan made shows each change in the order to make it, as a table: the package, with why it changes,
  its version in the base and planned, and the manifest URL that installs the version planned, one older than the base's
  warned of, and one not on Foundry's package listing marked with a flask, as EMMA marks it; or why there is no such
  setup; or what the catalogue is still reading, which it needs to plan. A plan of the hypothetical, or its base, as they
  were says so, and offers to plan again. Reset puts the hypothetical back, its plan gone. For someone whose
  subscription lapsed, the plan is shown, but not made again.
-->
<script lang="ts">
  import { Button, Notice, Table, WarningMark } from '@mondarth/ui';

  import { m } from '#lib/paraglide/messages.js';

  import type { Plan, PlanStep } from '#lib/projects.js';

  interface Props {
    /** The plan, if one was made. */
    plan: Plan | null;
    /** Whether the plan is of the hypothetical, and its base, as they are. */
    current: boolean;
    /** Whether the hypothetical has changes not kept, which a plan is not made of. */
    unsaved?: boolean;
    /** Whether a plan is being made. */
    planning?: boolean;
    /** Whether it can only be viewed. */
    readonly?: boolean;
    /** Makes the plan. */
    onPlan: () => void;
    /** Resets the hypothetical, its plan gone. */
    onReset: () => void;
  }

  let { plan, current, unsaved = false, planning = false, readonly = false, onPlan, onReset }: Props = $props();

  const id = $props.id();

  /**
   * Why a change is in the plan, in words.
   * @param step - The change
   * @returns Why
   */
  function why(step: PlanStep): string {
    switch (step.why) {
      case 'pinned':
        return m.plan_why_pinned();
      case 'newest':
        return m.plan_why_newest();
      case 'required':
        return step.by === undefined ? m.plan_why_required_any() : m.plan_why_required({ by: step.by });
      case 'removed':
        return m.plan_why_removed();
    }
  }
</script>

{#snippet reasons(step: PlanStep)}
  {@const because = step.because ?? []}
  {#if step.planned === null}
    <p>{m.plan_reason_removed()}</p>
  {:else if step.older === true}
    {#if because.length > 0}{@render chain(because)}{:else}<p>
        {m.plan_older_preferred({ base: step.base ?? '' })}
      </p>{/if}
  {:else if step.why === 'pinned'}
    <p>{m.plan_reason_pinned({ version: step.planned })}</p>
  {:else if step.newer === undefined}
    <p>{m.plan_reason_newest({ version: step.planned })}</p>
  {:else if because.length > 0}
    <p>{m.plan_reason_not_newer({ newer: step.newer })}</p>
    {@render chain(because)}
  {:else}
    <p>{m.plan_reason_newer_preferred({ newer: step.newer })}</p>
  {/if}
{/snippet}

{#snippet chain(lines: readonly string[])}
  <ul>
    {#each lines as line, at (at)}<li>{line}</li>{/each}
  </ul>
{/snippet}

<section class="plan" aria-labelledby="{id}-heading">
  <h3 id="{id}-heading">{m.plan_heading()}</h3>
  {#if plan === null}
    <p class="lede">{m.plan_none()}</p>
  {:else}
    {#if !current}
      <Notice type="note" icon>{m.plan_stale()}</Notice>
    {/if}
    {#if plan.outcome.kind === 'ready'}
      {@const older = plan.outcome.steps.filter(step => step.older === true).length}
      {#if older > 0}
        <Notice type="warning" icon>{m.plan_older({ count: String(older) })}</Notice>
      {/if}
      {#if plan.outcome.steps.length === 0}
        <p>{m.plan_no_changes()}</p>
      {:else}
        <Table caption={m.plan_caption()}>
          <thead>
            <tr>
              <th scope="col">{m.plan_package()}</th>
              <th scope="col">{m.plan_base()}</th>
              <th scope="col">{m.plan_planned()}</th>
              <th scope="col">{m.plan_manifest()}</th>
            </tr>
          </thead>
          <tbody>
            {#each plan.outcome.steps as step (step.key)}
              <tr>
                <th scope="row">
                  <span class="name">{step.title}</span>
                  <span class="why">{why(step)}</span>
                  {#if step.older === true}<span class="older">{m.plan_why_older()}</span>{/if}
                  <!-- Why this version: the resolver's chain, from what holds it back, where something does. -->
                  <details class="because">
                    <summary>{step.older === true ? m.plan_older_why() : m.plan_chosen_why()}</summary>
                    {@render reasons(step)}
                  </details>
                </th>
                <td>
                  {#if step.base === null}<span class="note">{m.plan_not_in_base()}</span>{:else}{step.base}{/if}
                </td>
                <td class="planned-cell">
                  {#if step.planned === null}
                    <span class="remove">{m.plan_remove()}</span>
                  {:else}
                    <span class="planned">{step.planned}</span>
                    {#if step.unlisted === true}
                      <!-- Not on Foundry's listing: a flask, as EMMA marks such a version, its words in the tooltip. -->
                      <span class="unlisted" title={m.plan_unlisted()}>
                        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                          <path
                            d="M6 1.5h4M6.5 1.5v4.2L2.6 12.6A1.3 1.3 0 0 0 3.7 14.5h8.6a1.3 1.3 0 0 0 1.1-1.9L9.5 5.7V1.5M4.6 10h6.8"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.3"
                            stroke-linecap="round"
                            stroke-linejoin="round" />
                        </svg>
                        <span class="mdr-visually-hidden">{m.plan_unlisted()}</span>
                      </span>
                    {/if}
                    {#if step.older === true && step.base !== null}
                      <WarningMark label={m.setup_warning()}>
                        {m.plan_older_callout({ title: step.title, base: step.base, planned: step.planned })}
                      </WarningMark>
                    {/if}
                  {/if}
                </td>
                <td class="manifest">
                  {#if step.manifest !== null}<a href={step.manifest} rel="external noreferrer">{step.manifest}</a>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </Table>
      {/if}
    {:else if plan.outcome.kind === 'impossible'}
      <Notice type="warning" icon>
        {plan.outcome.noSystem ? m.plan_no_system() : m.plan_impossible()}
      </Notice>
      {#if plan.outcome.explanation.length > 0}
        <!-- The resolver's sentences, as it numbers them: some end with a number later ones refer to. -->
        <ul class="explanation">
          {#each plan.outcome.explanation as line, at (at)}<li>{line}</li>{/each}
        </ul>
      {/if}
    {:else}
      <Notice type="note" icon>{m.plan_pending({ packages: plan.outcome.packages.join(', ') })}</Notice>
    {/if}
  {/if}
  {#if !readonly}
    <div class="actions">
      <Button
        variant="primary"
        disabled={unsaved || planning}
        aria-describedby={unsaved ? `${id}-unsaved` : undefined}
        onclick={onPlan}>
        {planning ? m.plan_planning() : plan === null ? m.plan_find() : m.plan_again()}
      </Button>
      {#if plan !== null}
        <Button disabled={planning} onclick={onReset}>{m.plan_reset_button()}</Button>
      {/if}
      {#if unsaved}<span class="hint" id="{id}-unsaved">{m.plan_save_first()}</span>{/if}
    </div>
  {/if}
</section>

<style>
  .plan {
    display: grid;
    gap: var(--mdr-space-3);
    padding-block-start: var(--mdr-space-3);
    border-block-start: var(--mdr-border-width-thin) solid var(--mdr-color-border);
  }

  h3 {
    margin: 0;
    font-size: var(--mdr-font-size-body);
  }

  p {
    margin: 0;
  }

  .lede,
  .hint,
  .note {
    color: var(--mdr-color-text-muted);
  }

  .hint {
    font-size: var(--mdr-font-size-small);
  }

  th[scope='row'] {
    text-align: start;
  }

  /* Its name, and why beneath it, in the row's heading cell, which stays a cell, so the row's rules line up. */
  .name,
  .why {
    display: block;
  }

  .name {
    font-weight: var(--mdr-font-weight-strong);
  }

  .why {
    color: var(--mdr-color-text-muted);
    font-weight: var(--mdr-font-weight-regular);
  }

  /* Going back, warned of: in the warning's colour. */
  .older {
    display: block;
    color: var(--mdr-color-warning);
    font-weight: var(--mdr-font-weight-strong);
  }

  .because {
    font-weight: var(--mdr-font-weight-regular);
  }

  .because summary {
    color: var(--mdr-color-text-muted);
    cursor: pointer;
  }

  .because p {
    margin-block-start: var(--mdr-space-1);
  }

  .because ul {
    display: grid;
    gap: var(--mdr-space-1);
    margin: var(--mdr-space-1) 0 0;
    padding: 0;
    list-style: none;
  }

  /* The version planned, and its warning beside it, on one line. */
  .planned-cell {
    white-space: nowrap;
  }

  .unlisted {
    display: inline-grid;
    place-items: center;
    margin-inline-start: var(--mdr-space-1);
    color: var(--mdr-color-text-muted);
    vertical-align: middle;
    cursor: help;
  }

  .planned {
    color: var(--mdr-color-accent);
    font-weight: var(--mdr-font-weight-strong);
  }

  .remove {
    color: var(--mdr-color-danger);
    font-weight: var(--mdr-font-weight-strong);
  }

  /* A long URL scrolls the table, not the page; it breaks rather than widening its column too far. */
  .manifest a {
    overflow-wrap: anywhere;
    font-family: var(--mdr-font-family-mono);
  }

  .explanation {
    display: grid;
    gap: var(--mdr-space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-3);
    align-items: center;
  }
</style>
