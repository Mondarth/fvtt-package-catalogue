/**
 * Mondarth's websites, each by the name the design tokens give it (`data-site`): mondarth.com, and its sites, the
 * documentation among them. One list, so that every component that takes a site knows them all.
 */
export const SITES = ['mondarth', 'catalogue', 'aide', 'accounts', 'docs'] as const;

/** A Mondarth website, by the name the design tokens give it. */
export type Site = (typeof SITES)[number];
