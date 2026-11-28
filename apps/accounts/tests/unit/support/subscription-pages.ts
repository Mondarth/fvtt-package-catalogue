/**
 * The data the subscription pages are given, for their component tests: what a test leaves out is filled in, as the
 * accounts begin (Mondarth, over Apps, over the Catalogue and AIDE), and what a test gives as a single subscription,
 * as most were written before services, is the catalogue's.
 */

/** The services the accounts begin with, as the pages are given them. */
export const SERVICES = [
  { id: 'mondarth', name: 'Mondarth', parentId: null, retired: false },
  { id: 'apps', name: 'Apps', parentId: 'mondarth', retired: false },
  { id: 'catalogue', name: 'Catalogue', parentId: 'apps', retired: false },
  { id: 'aide', name: 'AIDE', parentId: 'apps', retired: false },
];

type Data = Record<string, unknown>;

/** A credit, with the span it gives the catalogue, where it gives none of its own. */
const withSpans = (credit: unknown) => {
  const given = credit as Data;
  return { spans: [{ service: 'catalogue', startsAt: given.startsAt, endsAt: given.endsAt }], ...given };
};

/** Access to the catalogue until a subscription's end, if it has one. */
const accessOf = (subscription: unknown) => {
  const end = (subscription as { paidUntil?: Date | null } | undefined)?.paidUntil;
  return end === null || end === undefined ? {} : { catalogue: end };
};

/**
 * The subscription page's data.
 * @param data - What the test gives
 * @returns The data
 */
export function subscriptionPage(data: Data): Data {
  return {
    services: SERVICES,
    introductory: [],
    access: accessOf(data.entitlement),
    ...data,
    history: ((data.history ?? []) as unknown[]).map(withSpans),
    offers: ((data.offers ?? []) as Data[]).map(offer => ({ services: ['catalogue'], ...offer })),
  };
}

/**
 * A user's admin page's data.
 * @param data - What the test gives
 * @returns The data
 */
export function userPage(data: Data): Data {
  return {
    services: SERVICES,
    access: accessOf(data.subscription),
    ...data,
    credits: ((data.credits ?? []) as unknown[]).map(withSpans),
  };
}

/**
 * The offers page's data.
 * @param data - What the test gives
 * @returns The data
 */
export function offersPage(data: Data): Data {
  return {
    services: SERVICES,
    ...data,
    offers: ((data.offers ?? []) as Data[]).map(offer => ({ services: ['catalogue'], ...offer })),
  };
}
