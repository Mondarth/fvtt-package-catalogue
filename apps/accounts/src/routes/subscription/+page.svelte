<!--
  The user's subscription: until when, the time that made it, and the ways to subscribe: Patreon, where the catalogue
  offers it, and the offers on sale.
-->
<script lang="ts">
  import { resolve } from '$app/paths';
  import { Button, Callout, Checkbox, Notice, Table } from '@mondarth/ui';
  import { refreshAll } from '$app/navigation';

  import { useDates } from '#lib/dates.js';
  import BackLink from '#lib/components/BackLink.svelte';
  import RefundDialog from '#lib/components/RefundDialog.svelte';
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import { periodLabel } from '#lib/period-label.js';
  import { formatPrice } from '#lib/prices.js';

  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  /** How often, and for how long, the page asks again while a refund made at once is still to be confirmed. */
  const REFUND_POLL_MS = 2000;
  const REFUND_POLL_FOR_MS = 60_000;

  // A refund made at once is confirmed by Stripe's webhook a moment after the buyer is sent back here: until it is, the
  // purchase still reads as asked for, so the page asks again now and then, for a minute at most, until none does.
  /** When the page began asking again; kept as each asking gives the page new data. */
  let pollingSince: number | undefined;
  $effect(() => {
    if (data.refundDone !== 'refunded' || !data.history.some(credit => credit.refund === 'requested')) return;
    const since = (pollingSince ??= Date.now());
    const timer = setInterval(() => {
      if (Date.now() - since > REFUND_POLL_FOR_MS) clearInterval(timer);
      else void refreshAll();
    }, REFUND_POLL_MS);
    return () => {
      clearInterval(timer);
    };
  });

  const SOURCES: Readonly<Record<string, () => string>> = {
    grant: m.subscription_source_grant,
    patreon: m.subscription_source_patreon,
    payment: m.subscription_source_payment,
    introductory: m.subscription_source_introductory,
  };

  const { date } = useDates();
  const now = new Date();
  /** Whether a pledge on Patreon gives them anything now. */
  const byPatreon = $derived(data.patreon?.subscribed === true);

  /** Each service, by name under its parent, with how deep it is. */
  const tree = $derived.by(() => {
    const under = (parentId: string | null, depth: number): ((typeof data.services)[number] & { depth: number })[] =>
      data.services
        .filter(service => service.parentId === parentId)
        .sort((a, b) => a.name.localeCompare(b.name))
        .flatMap(service => [{ ...service, depth }, ...under(service.id, depth + 1)]);
    return under(null, 0);
  });
  /** Each service the user has, or had, access to, in the tree's order, with when it ends or ended. */
  const accessRows = $derived(
    tree.flatMap(service => {
      const end = data.access[service.id];
      return end === undefined ? [] : [{ service, end }];
    }),
  );
  /** Whether their time gives them access to any service now. */
  const active = $derived(accessRows.some(({ end }) => end > now));
  const serviceName = (id: string) => data.services.find(service => service.id === id)?.name ?? id;
  const namesOf = (ids: readonly string[]) => ids.map(serviceName).join(', ');

  /** What a refused Patreon action, or link, came to. */
  const PATREON_PROBLEMS: Readonly<Record<string, () => string>> = {
    taken: m.subscription_patreon_error_taken,
    failed: m.subscription_patreon_error_failed,
    only: m.subscription_patreon_error_only,
    refused: m.subscription_patreon_error_refused,
  };
  const PATREON_DONE: Readonly<Record<string, () => string>> = {
    linked: m.subscription_patreon_done_linked,
    unlinked: m.subscription_patreon_done_unlinked,
    checked: m.subscription_patreon_done_checked,
  };
  /** What the last action refused, if it did. */
  const refused = $derived(form ?? null);
  const patreonProblem = $derived(refused !== null && 'patreon' in refused ? refused.patreon : data.patreonError);

  /** Why buying an offer was refused. */
  const BUY_PROBLEMS: Readonly<Record<string, () => string>> = {
    consent: m.subscription_buy_problem_consent,
    offer: m.subscription_buy_problem_offer,
    stripe: m.subscription_buy_problem_stripe,
    impersonating: m.subscription_buy_problem_impersonating,
    disputed: m.subscription_buy_disputed,
    refused: m.subscription_buy_refused,
  };
  const buyProblem = $derived(refused !== null && 'buy' in refused ? refused.buy : undefined);
  /** Why claiming an introductory offer was refused. */
  const CLAIM_PROBLEMS: Readonly<Record<string, () => string>> = {
    unavailable: m.subscription_introductory_unavailable,
    impersonating: m.subscription_buy_problem_impersonating,
  };
  const claimProblem = $derived(refused !== null && 'claim' in refused ? refused.claim : undefined);
  /** How a checkout came back. */
  const CHECKOUT_DONE: Readonly<Record<string, () => string>> = {
    done: m.subscription_checkout_done,
    cancelled: m.subscription_checkout_cancelled,
  };
  const checkoutDone = $derived(CHECKOUT_DONE[data.checkout ?? '']?.());
  /** How a purchase stands with refunds, once there is nothing more to ask. */
  const REFUND_STATES: Readonly<Record<'refunded' | 'requested', () => string>> = {
    refunded: m.subscription_refund_refunded,
    requested: m.subscription_refund_requested,
  };
  /** Why asking for a refund was refused. */
  const REFUND_PROBLEMS: Readonly<Record<string, () => string>> = {
    credit: m.subscription_refund_problem_credit,
    impersonating: m.subscription_buy_problem_impersonating,
    reason: m.subscription_refund_problem_reason,
    unconfirmed: m.subscription_refund_problem_unconfirmed,
  };
  const refundProblem = $derived(refused !== null && 'refund' in refused ? refused.refund : undefined);
  /** Whether the buyer has accepted the terms of sale, once for every offer: the Buy buttons wait for it. */
  let consented = $state(false);
  /** Whether any offer may be bought here, which the consent is asked for. */
  const buying = $derived(data.canBuy && data.offers.some(offer => offer.stripePrice !== null));
  const patreonDone = $derived(patreonProblem === null ? PATREON_DONE[data.patreonDone ?? '']?.() : undefined);

  /**
   * What Patreon's last answer means for the user, whose Patreon is linked.
   * @param patreon - Their Patreon
   * @returns What it means, in words
   */
  function patreonSays(patreon: NonNullable<PageProps['data']['patreon']>): string {
    const { membership } = patreon;
    if (membership?.failure === 'revoked' || membership?.failure === 'scope') return m.subscription_patreon_relink();
    if (membership?.checkedAt == null) return m.subscription_patreon_never();
    if (patreon.subscribed) return m.subscription_patreon_subscribed({ services: namesOf(patreon.services) });
    switch (membership.patronStatus) {
      case 'active_patron':
        return m.subscription_patreon_no_services();
      case 'declined_patron':
        return m.subscription_patreon_declined();
      case 'former_patron':
        return m.subscription_patreon_former();
      default:
        return m.subscription_patreon_not_member();
    }
  }

  // The consent's words, with "Terms and Conditions" a link to them, wherever the language puts it: the message marks
  // its place.
  const MARK = '\u0000';
  const [consentBefore = '', consentAfter = ''] = $derived(m.subscription_buy_consent({ terms: MARK }).split(MARK));
</script>

<svelte:head>
  <title>{m.subscription_heading()} · {m.site_title()}</title>
</svelte:head>

<h1>{m.subscription_heading()}</h1>

{#if accessRows.length > 0}
  <ul class="status access" aria-label={m.subscription_access_label()}>
    {#each accessRows as { service, end } (service.id)}
      <li style:--depth={service.depth}>
        {end > now
          ? m.subscription_service_active({ name: service.name, date: date(end) })
          : m.subscription_service_ended({ name: service.name, date: date(end) })}
      </li>
    {/each}
  </ul>
{/if}
{#if byPatreon}
  <p class="status">{m.subscription_by_patreon()}</p>
{:else if accessRows.length === 0}
  <p class="status">{m.subscription_none()}</p>
{/if}
{#if data.admin}<p class="hint">{m.subscription_admin()}</p>{/if}
{#if !active && !byPatreon}
  <p>
    {m.subscription_gives()}
    {#if data.patreon !== null && data.canBuy}{m.subscription_how_both()}{:else if data.patreon !== null}{m.subscription_how_patreon()}{:else if data.canBuy}{m.subscription_how_buy()}{/if}
  </p>
{/if}

{#if data.patreon !== null}
  <section aria-labelledby="patreon">
    <h2 id="patreon">{m.subscription_patreon_heading()}</h2>
    <!-- What each tier gives, for anyone a pledge gives nothing yet. -->
    {#if !(data.patreon.linked && data.patreon.subscribed)}
      {#if data.patreon.tiers.length === 0}
        <p>{m.subscription_patreon_intro_unset()}</p>
      {:else}
        <p>{m.subscription_patreon_intro()}</p>
        <ul class="tiers">
          {#each data.patreon.tiers as tier (tier.id)}
            <li>{m.subscription_patreon_tier({ tier: tier.title, services: namesOf(tier.services) })}</li>
          {/each}
        </ul>
      {/if}
    {/if}
    {#if patreonProblem !== null}
      <Callout id="patreon-problem">
        {PATREON_PROBLEMS[patreonProblem]?.() ?? m.subscription_patreon_error_refused()}
      </Callout>
    {:else if patreonDone !== undefined}
      <p role="status">{patreonDone}</p>
      <BackLink to={data.returnTo} />
    {/if}
    {#if data.patreon.linked}
      <p class="patreon-says">{patreonSays(data.patreon)}</p>
      {#if data.patreon.membership?.failure === 'unreachable' && data.patreon.membership.checkedAt !== null}
        <p class="hint">{m.subscription_patreon_unreachable()}</p>
      {/if}
      {#if data.patreon.membership?.checkedAt}
        <p class="hint">
          {m.subscription_patreon_checked({ date: date(data.patreon.membership.checkedAt) })}
          {#if data.patreon.subscribed && data.patreon.membership.nextChargeAt}
            {m.subscription_patreon_next({ date: date(data.patreon.membership.nextChargeAt) })}
          {/if}
        </p>
      {/if}
      <div class="actions">
        {#if data.patreon.membership?.failure === 'revoked' || data.patreon.membership?.failure === 'scope'}
          <form method="post" action="/subscription/link-patreon">
            <Button type="submit">{m.subscription_patreon_link_again()}</Button>
          </form>
        {:else}
          <form method="post" action="?/check"><Button type="submit">{m.subscription_patreon_check()}</Button></form>
        {/if}
        <form method="post" action="?/unlink"><Button type="submit">{m.subscription_patreon_unlink()}</Button></form>
      </div>
    {:else}
      <form method="post" action="/subscription/link-patreon">
        <Button type="submit">{m.subscription_patreon_link()}</Button>
      </form>
    {/if}
  </section>
{/if}

<section aria-labelledby="offers">
  <h2 id="offers">{m.subscription_offers_heading()}</h2>
  {#if data.disputing}
    <!-- While a payment of theirs is disputed, nothing more is sold: the section says why, instead. -->
    <Notice>{m.subscription_buy_disputed()}</Notice>
  {:else if data.purchasesRefused}
    <!-- After a dispute lost, purchases are refused, by every identity the account is known by: it says so. -->
    <Notice>{m.subscription_buy_refused()}</Notice>
  {:else}
    {#if claimProblem !== undefined}
      <Callout id="claim-problem">
        {CLAIM_PROBLEMS[claimProblem]?.() ?? m.subscription_introductory_unavailable()}
      </Callout>
    {:else if data.claimed}
      <p role="status">{m.subscription_introductory_claimed()}</p>
      <BackLink to={data.returnTo} />
    {/if}
    {#each data.introductory as introductory (introductory.id)}
      <!-- Free time, for an account that never had its services, once a person a service: claimed, not bought. -->
      <div class="introductory">
        <p>
          {m.subscription_introductory({
            name: introductory.name,
            services: namesOf(introductory.services),
            period: periodLabel(introductory),
          })}
        </p>
        <form method="POST" action="?/claim">
          <input type="hidden" name="offer" value={introductory.id} />
          <Button
            type="submit"
            variant="primary"
            aria-label={m.subscription_introductory_claim_named({ name: introductory.name })}>
            {m.subscription_introductory_claim({ period: periodLabel(introductory) })}
          </Button>
        </form>
      </div>
    {/each}
    {#if buyProblem !== undefined}
      <Callout id="buy-problem">{BUY_PROBLEMS[buyProblem]?.() ?? m.subscription_buy_problem_stripe()}</Callout>
    {:else if checkoutDone !== undefined}
      <p role="status">{checkoutDone}</p>
      <BackLink to={data.returnTo} />
    {/if}
    {#if data.processing > 0}
      <p role="status">{m.subscription_checkout_processing()}</p>
    {/if}
    {#if data.offers.length === 0}
      <p>{m.subscription_offers_none()}</p>
    {:else}
      {#if buying}
        <!-- One consent for every offer; each Buy sends it with its own form. -->
        <div class="consent">
          <Checkbox
            id="consent"
            bind:checked={consented}
            aria-invalid={buyProblem === 'consent'}
            aria-describedby={buyProblem === undefined ? undefined : 'buy-problem'}>
            {consentBefore}<a href={resolve('/terms')} target="_blank" rel="noopener">
              {m.subscription_buy_terms()}
            </a>{consentAfter}
          </Checkbox>
        </div>
        <span id="buy-needs-consent" class="mdr-visually-hidden">{m.subscription_buy_needs_consent()}</span>
      {/if}
      <ul class="offers">
        {#each data.offers as offer (offer.id)}
          <li>
            <strong>{offer.name}</strong>
            <span>{periodLabel(offer)}</span>
            <span class="hint">{m.subscription_offer_services({ services: namesOf(offer.services) })}</span>
            {#if offer.stripePrice !== null}
              <span class="prices">
                {m.subscription_price_before_tax({
                  price: formatPrice(offer.stripePrice.currency, offer.stripePrice.amount, getLocale()),
                })}
              </span>
              {#if data.canBuy}
                <form method="post" action="?/buy" class="buy">
                  <input type="hidden" name="offer" value={offer.id} />
                  <input type="hidden" name="consent" value={consented ? 'on' : ''} />
                  <!-- The tooltip is the wrapper's: a disabled button takes no pointer events in every browser. -->
                  <span class="buy-button" title={consented ? undefined : m.subscription_buy_needs_consent()}>
                    <Button
                      type="submit"
                      disabled={!consented}
                      aria-label={m.subscription_buy_named({ name: offer.name })}
                      aria-describedby={consented ? undefined : 'buy-needs-consent'}>
                      {m.subscription_buy()}
                    </Button>
                  </span>
                </form>
              {/if}
            {:else}
              <span class="prices">
                {Object.entries(offer.prices)
                  .map(([currency, minor]) => formatPrice(currency, minor, getLocale()))
                  .join(' · ')}
              </span>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if data.offers.some(offer => offer.stripePrice !== null)}
      <p class="hint">{m.subscription_buy_how()}</p>
      <p class="hint">
        {m.subscription_buy_cancel()}
        <a href={resolve('/terms')}>{m.subscription_buy_terms()}</a>
      </p>
    {:else}
      <p class="hint">{m.subscription_buy_soon()}</p>
    {/if}
  {/if}
</section>

<section aria-labelledby="history">
  <h2 id="history">{m.subscription_history_heading()}</h2>
  {#if refundProblem !== undefined}
    <Callout id="refund-problem">
      {REFUND_PROBLEMS[refundProblem]?.() ?? m.subscription_refund_problem_credit()}
    </Callout>
  {:else if data.refundDone}
    <p role="status">
      {data.refundDone === 'refunded' ? m.subscription_refund_done_at_once() : m.subscription_refund_done()}
    </p>
    <BackLink to={data.returnTo} />
  {/if}
  {#if data.history.length === 0}
    <p>{m.subscription_history_none()}</p>
  {:else}
    <Table caption={m.subscription_history_heading()} hideCaption>
      <thead>
        <tr>
          <th scope="col">{m.subscription_column_purchased()}</th>
          <th scope="col">{m.subscription_column_time()}</th>
          <th scope="col">{m.subscription_column_source()}</th>
          <th scope="col">{m.subscription_column_period()}</th>
          <th scope="col">{m.subscription_column_paid()}</th>
          <th scope="col">{m.subscription_column_refund()}</th>
        </tr>
      </thead>
      <tbody>
        {#each data.history as credit (credit.id)}
          <tr>
            <td>{date(credit.purchasedAt)}</td>
            <td>
              <ul class="spans">
                {#each credit.spans as span (span.service)}
                  <li>
                    {m.subscription_span({
                      service: serviceName(span.service),
                      from: date(span.startsAt),
                      until: date(span.endsAt),
                    })}
                  </li>
                {/each}
              </ul>
            </td>
            <td>{SOURCES[credit.source]?.() ?? credit.source}</td>
            <td>{credit.months + credit.days > 0 ? periodLabel(credit) : '–'}</td>
            <td>{credit.paid === null ? '–' : formatPrice(credit.paid.currency, credit.paid.amount, getLocale())}</td>
            <td>
              {#if credit.refund === 'refundable' || credit.refund === 'partly'}
                {#if credit.refund === 'partly'}<span class="hint">{m.subscription_refund_partly()}</span>{/if}
                <RefundDialog
                  credit={credit.id}
                  label={m.subscription_refund_ask_named({
                    date: date(credit.purchasedAt),
                    period: periodLabel(credit),
                  })}
                  preview={credit.preview ?? null} />
              {:else if credit.refund === 'refunded' || credit.refund === 'requested'}
                {REFUND_STATES[credit.refund]()}
              {:else}
                –
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </Table>
  {/if}
</section>

<style>
  .status {
    font-size: var(--mdr-font-size-large);
  }

  .access,
  .spans {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .access li {
    padding-inline-start: calc(var(--depth) * var(--mdr-space-5));
  }

  .hint,
  .prices {
    color: var(--mdr-color-text-muted);
  }

  .hint {
    font-size: var(--mdr-font-size-small);
  }

  section {
    margin-block: var(--mdr-space-5);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-2);
  }

  .offers {
    display: grid;
    gap: var(--mdr-space-2);
    padding: 0;
    list-style: none;
  }

  .offers li {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-1) var(--mdr-space-4);
    align-items: center;
    padding: var(--mdr-space-2) var(--mdr-space-3);
    border: var(--mdr-border-width-thin) solid var(--mdr-color-border);
    border-radius: var(--mdr-radius-small);
  }

  .buy {
    margin-inline-start: auto;
  }

  .consent {
    margin-block-end: var(--mdr-space-3);
  }

  .buy-button {
    display: inline-block;
  }

  /* A disabled button takes no pointer events, so that its wrapper's tooltip shows. */
  .buy-button :global(.button:disabled) {
    pointer-events: none;
  }

  .introductory {
    margin-block-end: var(--mdr-space-4);
    padding: var(--mdr-space-3) var(--mdr-space-4);
    border-inline-start: var(--mdr-border-width-rule) solid var(--mdr-color-action);
    background: var(--mdr-color-subtle);
  }

  .introductory p {
    margin-top: 0;
  }
</style>
