<!--
  Forgetting a deleted profile, at its owner's request: what is still known of its email address and sign-in accounts,
  given by the admin, as the profile itself is gone. What each came to is said below the form.
-->
<script lang="ts">
  import { Button, Field, Notice } from '@mondarth/ui';
  import { useDates } from '#lib/dates.js';
  import { FORGET_ACCOUNT_ID_MAX, FORGET_EMAIL_MAX, FORGET_NOTE_MAX } from '#lib/admin.js';
  import { m } from '#lib/paraglide/messages.js';
  import { PROVIDER_NAMES, providerName } from '#lib/providers.js';
  import type { PageProps } from './$types';

  let { form }: PageProps = $props();
  const dates = useDates();

  /** What each problem says, by the form's `problem`. */
  const PROBLEMS = {
    nothing: () => m.admin_forget_problem_nothing(),
    email: () => m.admin_forget_problem_email(),
    provider: () => m.admin_forget_problem_provider(),
    accountId: () => m.admin_forget_problem_account(),
    note: () => m.admin_forget_problem_note({ max: FORGET_NOTE_MAX }),
    confirm: () => m.admin_forget_problem_confirm(),
  } as const;

  const problem = $derived(form !== null && 'problem' in form ? form.problem : undefined);
  /** The problem with one field, if that is where it is. */
  const problemOf = (field: keyof typeof PROBLEMS) => (problem === field ? PROBLEMS[field]() : undefined);
  /** What the admin gave, kept when the form is refused. */
  const given = $derived(form !== null && 'problem' in form ? form : undefined);
  const results = $derived(form !== null && 'results' in form ? form.results : []);
</script>

<h1>{m.admin_forget_heading()}</h1>
<p>{m.admin_forget_intro()}</p>

<form method="POST" action="?/forget">
  {#if problem === 'nothing' || problem === 'confirm'}
    <Notice type="warning">{PROBLEMS[problem]()}</Notice>
  {/if}
  <Field id="forget-email" label={m.admin_forget_email()} problem={problemOf('email')} wide>
    {#snippet children(field)}
      <input {...field} name="email" type="email" maxlength={FORGET_EMAIL_MAX} value={given?.email ?? ''} />
    {/snippet}
  </Field>
  <Field id="forget-provider" label={m.admin_forget_provider()} problem={problemOf('provider')}>
    {#snippet children(field)}
      <select {...field} name="provider" value={given?.provider ?? ''}>
        <option value="">{m.admin_forget_provider_none()}</option>
        {#each Object.entries(PROVIDER_NAMES) as [id, name] (id)}
          <option value={id}>{name}</option>
        {/each}
      </select>
    {/snippet}
  </Field>
  <Field id="forget-account" label={m.admin_forget_account()} problem={problemOf('accountId')} wide>
    {#snippet children(field)}
      <input {...field} name="accountId" maxlength={FORGET_ACCOUNT_ID_MAX} value={given?.accountId ?? ''} />
    {/snippet}
  </Field>
  <Field id="forget-note" label={m.admin_forget_note()} problem={problemOf('note')} wide>
    {#snippet children(field)}
      <textarea {...field} name="note" maxlength={FORGET_NOTE_MAX} rows="2" value={given?.note ?? ''}></textarea>
    {/snippet}
  </Field>
  <label class="confirm">
    <input type="checkbox" name="confirm" required />
    {m.admin_forget_confirm()}
  </label>
  <Button type="submit" variant="danger">{m.admin_forget_button()}</Button>
</form>

{#if results.length > 0}
  <section aria-labelledby="forget-results" role="status">
    <h2 id="forget-results">{m.admin_forget_results_heading()}</h2>
    <ul>
      {#each results as result (`${result.kind}:${result.detail}`)}
        <li data-outcome={result.outcome}>
          <strong>
            {result.kind === 'account' ? `${providerName(result.provider ?? '')}: ${result.detail}` : result.detail}
          </strong>
          {#if result.outcome === 'forgotten'}
            {result.introductoryClaimed.length > 0
              ? m.admin_forget_outcome_forgotten_claims({ services: result.introductoryClaimed.join(', ') })
              : m.admin_forget_outcome_forgotten()}
          {:else if result.outcome === 'in-use'}
            {m.admin_forget_outcome_in_use()}
          {:else if result.outcome === 'purchases-refused'}
            {m.admin_forget_outcome_purchases_refused({
              date: dates.date(new Date(result.purchasesRefusedAt ?? 0)),
            })}
          {:else}
            {m.admin_forget_outcome_unknown()}
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  form {
    display: grid;
    gap: var(--mdr-space-3);
    max-inline-size: 40rem;
  }

  .confirm {
    display: flex;
    gap: var(--mdr-space-2);
    align-items: center;
  }

  li[data-outcome='forgotten'] strong {
    color: var(--mdr-color-success);
  }
</style>
