<!--
  The offers subscriptions are bought by: each with the services it adds time to, its period, prices and whether it is
  on sale, a button to retire one on sale, and the form for a new one.
-->
<script lang="ts">
  import { Badge, Button, Callout, Checkbox, Table } from '@mondarth/ui';
  import { resolve } from '$app/paths';

  import ServicePicker from '#lib/components/ServicePicker.svelte';
  import { useDates } from '#lib/dates.js';
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import { periodLabel } from '#lib/period-label.js';
  import { formatPrice } from '#lib/prices.js';
  import { REFUND_REASON_LABELS } from '#lib/refund-reason-labels.js';
  import { MAX_DAYS, MAX_MONTHS } from '#lib/subscription-limits.js';

  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  const DONE: Readonly<Record<string, () => string>> = {
    create: m.admin_done_create,
    retire: m.admin_done_retire,
    patreonTiers: m.admin_done_patreon,
    patreonTier: m.admin_done_patreon_tier,
  };

  const { date } = useDates();
  const problem = $derived(form !== null && 'problem' in form ? form.problem : undefined);
  /** What a Patreon action was refused for, if it was: the tiers not listed, or a tier's services not saved. */
  const patreonProblem = $derived(form !== null && 'patreon' in form ? form.patreon : undefined);
  const PATREON_PROBLEMS = {
    unavailable: m.admin_patreon_tiers_unavailable,
    failed: m.admin_patreon_tiers_failed,
    services: m.admin_patreon_tier_problem,
    tier: m.admin_patreon_tiers_failed,
  } as const;
  /** A tier's amount, in its currency's major unit: the campaign's currency, which Patreon does not name. */
  const major = (minor: number) => (minor / 100).toLocaleString(getLocale(), { minimumFractionDigits: 2 });
  const given = (name: 'name' | 'months' | 'days' | 'prices') => {
    const value = form === null ? undefined : (form as Record<string, unknown>)[name];
    return typeof value === 'string' ? value : '';
  };
  /** The services the offer the form was sent with was to add time to. */
  const givenServices = $derived.by(() => {
    const value = form === null ? undefined : (form as Record<string, unknown>).services;
    return Array.isArray(value) ? value.filter(service => typeof service === 'string') : [];
  });
  const serviceName = (id: string) => data.services.find(service => service.id === id)?.name ?? id;
  /** Whether the offer the form was sent with was to be introductory. */
  const givenIntroductory = $derived(form !== null && (form as Record<string, unknown>).introductory === true);
</script>

<svelte:head>
  <title>{m.admin_offers_heading()} · {m.site_title()}</title>
</svelte:head>

<h1>{m.admin_offers_heading()}</h1>
<p>{m.admin_offers_lede()}</p>

{#if data.done !== null && DONE[data.done] !== undefined}
  <p role="status">{DONE[data.done]?.()}</p>
{/if}

{#if data.offers.length === 0}
  <p>{m.admin_offers_none()}</p>
{:else}
  <Table caption={m.admin_offers_heading()} hideCaption>
    <thead>
      <tr>
        <th scope="col">{m.admin_offer_column_name()}</th>
        <th scope="col">{m.admin_offer_column_services()}</th>
        <th scope="col">{m.admin_offer_column_period()}</th>
        <th scope="col">{m.admin_offer_column_prices()}</th>
        <th scope="col">{m.admin_offer_column_status()}</th>
        <th scope="col"><span class="mdr-visually-hidden">{m.admin_offer_retire()}</span></th>
      </tr>
    </thead>
    <tbody>
      {#each data.offers as offer (offer.id)}
        <tr>
          <th scope="row">{offer.name}</th>
          <td>{offer.services.map(serviceName).join(', ')}</td>
          <td>{periodLabel(offer)}</td>
          <td>
            {Object.entries(offer.prices)
              .map(([currency, minor]) => formatPrice(currency, minor, getLocale()))
              .join(' · ')}
          </td>
          <td>
            {#if offer.retiredAt !== null}
              {m.admin_offer_retired({ date: date(offer.retiredAt) })}
            {:else}
              {m.admin_offer_on_sale()}
              {#if offer.introductory}<Badge tone="accent">{m.admin_offer_introductory_badge()}</Badge>{/if}
              {#if offer.providers.includes('stripe')}<Badge tone="info">{m.admin_offer_stripe()}</Badge>{/if}
              {#if offer.availableFrom !== null}<span class="hint">
                  {m.admin_offer_from({ date: date(offer.availableFrom) })}
                </span>{/if}
              {#if offer.availableUntil !== null}<span class="hint">
                  {m.admin_offer_until({ date: date(offer.availableUntil) })}
                </span>{/if}
            {/if}
          </td>
          <td>
            {#if offer.retiredAt === null}
              <form method="POST" action="?/retire">
                <input type="hidden" name="offer" value={offer.id} />
                <Button type="submit" aria-label={`${m.admin_offer_retire()}: ${offer.name}`}>
                  {m.admin_offer_retire()}
                </Button>
              </form>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </Table>
{/if}

<section aria-labelledby="refund-requests">
  <h2 id="refund-requests">{m.admin_refunds_heading()}</h2>
  {#if data.refundRequests.length === 0}
    <p>{m.admin_refunds_none()}</p>
  {:else}
    <p>{m.admin_refunds_lede()}</p>
    <Table caption={m.admin_refunds_heading()} hideCaption>
      <thead>
        <tr>
          <th scope="col">{m.admin_refunds_column_user()}</th>
          <th scope="col">{m.admin_refunds_column_asked()}</th>
          <th scope="col">{m.admin_refunds_column_purchase()}</th>
          <th scope="col">{m.admin_refunds_column_paid()}</th>
          <th scope="col">{m.admin_refunds_column_suggested()}</th>
          <th scope="col">{m.admin_refunds_column_reason()}</th>
          <th scope="col"><span class="mdr-visually-hidden">{m.admin_refunds_make()}</span></th>
        </tr>
      </thead>
      <tbody>
        {#each data.refundRequests as asked (asked.creditId)}
          <tr>
            <th scope="row"><a href={resolve('/admin/users/[id]', { id: asked.userId })}>{asked.handle}</a></th>
            <td>{asked.requestedAt === null ? '–' : date(asked.requestedAt)}</td>
            <td>
              {m.admin_refunds_purchase({
                purchased: date(asked.purchasedAt),
                from: date(asked.startsAt),
                until: date(asked.endsAt),
              })}
            </td>
            <td>{asked.paid === null ? '–' : formatPrice(asked.paid.currency, asked.paid.amount, getLocale())}</td>
            <td>
              {#if asked.suggested !== null && asked.paid !== null}
                {m.admin_refunds_suggested({
                  amount: formatPrice(asked.paid.currency, asked.suggested.amount, getLocale()),
                  days: asked.suggested.days,
                  of: asked.suggested.of,
                })}
              {:else}
                –
              {/if}
            </td>
            <td>
              {#if asked.reason}
                {REFUND_REASON_LABELS[asked.reason]()}
                {#if asked.reasonText}<span class="hint">{asked.reasonText}</span>{/if}
              {:else}
                –
              {/if}
            </td>
            <td>
              {#if asked.dashboard !== null}<a href={asked.dashboard} rel="external noopener">
                  {m.admin_refunds_make()}
                </a>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </Table>
  {/if}
</section>

<section aria-labelledby="disputes">
  <h2 id="disputes">{m.admin_disputes_heading()}</h2>
  {#if data.disputes.length === 0}
    <p>{m.admin_disputes_none()}</p>
  {:else}
    <p>{m.admin_disputes_lede()}</p>
    <p class="hint">{m.admin_disputes_evidence_hint()}</p>
    <Table caption={m.admin_disputes_heading()} hideCaption>
      <thead>
        <tr>
          <th scope="col">{m.admin_refunds_column_user()}</th>
          <th scope="col">{m.admin_disputes_column_opened()}</th>
          <th scope="col">{m.admin_refunds_column_purchase()}</th>
          <th scope="col">{m.admin_refunds_column_paid()}</th>
          <th scope="col"><span class="mdr-visually-hidden">{m.admin_disputes_evidence()}</span></th>
          <th scope="col"><span class="mdr-visually-hidden">{m.admin_disputes_answer()}</span></th>
        </tr>
      </thead>
      <tbody>
        {#each data.disputes as disputed (disputed.creditId)}
          <tr>
            <th scope="row"><a href={resolve('/admin/users/[id]', { id: disputed.userId })}>{disputed.handle}</a></th>
            <td>{disputed.openedAt ? date(disputed.openedAt) : '–'}</td>
            <td>
              {m.admin_refunds_purchase({
                purchased: date(disputed.purchasedAt),
                from: date(disputed.startsAt),
                until: date(disputed.endsAt),
              })}
            </td>
            <td>{disputed.paid ? formatPrice(disputed.paid.currency, disputed.paid.amount, getLocale()) : '–'}</td>
            <td>
              <a
                href={resolve('/admin/subscriptions/evidence/[credit]', { credit: disputed.creditId })}
                download
                aria-label={m.admin_disputes_evidence_named({ handle: disputed.handle })}>
                {m.admin_disputes_evidence()}
              </a>
            </td>
            <td>
              {#if disputed.dashboard}<a href={disputed.dashboard} rel="external noopener">
                  {m.admin_disputes_answer()}
                </a>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </Table>
  {/if}
</section>

{#if data.patreonTiers !== undefined}
  <section aria-labelledby="patreon-tiers">
    <h2 id="patreon-tiers">{m.admin_patreon_heading()}</h2>
    <p class="hint">{m.admin_patreon_tiers_lede()}</p>
    {#if patreonProblem !== undefined}
      <Callout id="patreon-problem">{PATREON_PROBLEMS[patreonProblem]()}</Callout>
    {/if}
    <form method="POST" action="?/patreonTiers">
      <Button type="submit">{m.admin_patreon_tiers_fetch()}</Button>
    </form>
    {#if data.patreonTiers.length === 0}
      <p>{m.admin_patreon_tiers_none()}</p>
    {:else}
      <Table caption={m.admin_patreon_heading()} hideCaption>
        <thead>
          <tr>
            <th scope="col">{m.admin_patreon_tier_column()}</th>
            <th scope="col">{m.admin_patreon_tier_amount()}</th>
            <th scope="col">{m.admin_patreon_tier_services()}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.patreonTiers as tier (tier.id)}
            <tr>
              <th scope="row">
                {tier.title}
                {#if !tier.published}<Badge>{m.admin_patreon_tier_unpublished()}</Badge>{/if}
              </th>
              <td>{major(tier.amount)}</td>
              <td>
                <form method="POST" action="?/patreonTier" class="tier">
                  <input type="hidden" name="tier" value={tier.id} />
                  <ServicePicker
                    id="tier-{tier.id}"
                    services={data.services}
                    legend={m.admin_patreon_tier_legend({ tier: tier.title })}
                    chosen={tier.services}
                    required={false}
                    problemId={patreonProblem === 'services' && form !== null && 'tier' in form && form.tier === tier.id
                      ? 'patreon-problem'
                      : undefined} />
                  <Button type="submit" aria-label={m.admin_patreon_tier_save_named({ tier: tier.title })}>
                    {m.admin_patreon_tier_save()}
                  </Button>
                </form>
              </td>
            </tr>
          {/each}
        </tbody>
      </Table>
    {/if}
  </section>
{/if}

<section aria-labelledby="new-offer">
  <h2 id="new-offer">{m.admin_offer_new_heading()}</h2>
  <form method="POST" action="?/create" class="new">
    {#if problem !== undefined}
      <!-- In the form, by the fields it is about, and taking the focus, so that it is seen. -->
      <Callout id="offer-problem">
        {#if problem === 'name'}
          {m.admin_offer_problem_name()}
        {:else if problem === 'services'}
          {m.admin_offer_problem_services()}
        {:else if problem === 'period'}
          {m.admin_problem_period()}
        {:else if problem === 'prices'}
          {form !== null && 'line' in form && form.line !== ''
            ? m.admin_offer_problem_prices({ line: form.line })
            : m.admin_offer_problem_no_prices()}
        {:else if problem === 'stripe'}
          {m.admin_offer_problem_stripe()}
        {:else}
          {m.admin_offer_problem_dates()}
        {/if}
      </Callout>
    {/if}
    <label for="name">{m.admin_offer_name()}</label>
    <input
      id="name"
      name="name"
      maxlength="80"
      value={given('name')}
      required
      aria-invalid={problem === 'name'}
      aria-describedby={problem === 'name' ? 'offer-problem' : undefined} />
    <ServicePicker
      id="offer-service"
      services={data.services}
      legend={m.admin_offer_services()}
      required
      chosen={givenServices}
      problemId={problem === 'services' ? 'offer-problem' : undefined} />
    <div class="period">
      <label>
        {m.admin_grant_months()}
        <input
          name="months"
          type="number"
          min="0"
          max={MAX_MONTHS}
          step="1"
          value={given('months')}
          aria-invalid={problem === 'period'}
          aria-describedby={problem === 'period' ? 'offer-problem' : undefined} />
      </label>
      <label>
        {m.admin_grant_days()}
        <input
          name="days"
          type="number"
          min="0"
          max={MAX_DAYS}
          step="1"
          value={given('days')}
          aria-invalid={problem === 'period'}
          aria-describedby={problem === 'period' ? 'offer-problem' : undefined} />
      </label>
    </div>
    <Checkbox
      id="introductory"
      name="introductory"
      checked={givenIntroductory}
      hint={m.admin_offer_introductory_hint()}>
      {m.admin_offer_introductory()}
    </Checkbox>
    <label for="prices">{m.admin_offer_prices()}</label>
    <textarea
      id="prices"
      name="prices"
      rows="3"
      aria-invalid={problem === 'prices'}
      aria-describedby={problem === 'prices'
        ? 'offer-problem'
        : data.stripeCurrency === null
          ? undefined
          : 'stripe-hint'}>{given('prices')}</textarea>
    {#if data.stripeCurrency !== null}
      <p id="stripe-hint" class="hint">{m.admin_offer_stripe_hint({ currency: data.stripeCurrency })}</p>
    {/if}
    <div class="period">
      <label>
        {m.admin_offer_available_from()}
        <input
          name="from"
          type="date"
          aria-invalid={problem === 'dates'}
          aria-describedby={problem === 'dates' ? 'offer-problem' : undefined} />
      </label>
      <label>
        {m.admin_offer_available_until()}
        <input
          name="until"
          type="date"
          aria-invalid={problem === 'dates'}
          aria-describedby={problem === 'dates' ? 'offer-problem' : undefined} />
      </label>
    </div>
    <Button type="submit">{m.admin_offer_create()}</Button>
  </form>
</section>

<style>
  td,
  th {
    overflow-wrap: break-word;
  }

  td form {
    margin: 0;
  }

  .hint {
    display: block;
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }

  section {
    margin-block: var(--mdr-space-5);
  }

  .new,
  .tier {
    display: grid;
    gap: var(--mdr-space-2);
    justify-items: start;
  }

  .period {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-4);
  }

  label {
    font-weight: var(--mdr-font-weight-strong);
  }

  #name,
  textarea {
    width: min(100%, 30rem);
  }

  input[type='number'] {
    width: 6rem;
  }
</style>
