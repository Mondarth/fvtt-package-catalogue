/**
 * Sample packages for the browsing components' stories: shaped as the catalogue serves them, with what the real
 * listing has (its tags, systems that are many, and summaries both long and missing), not what any package declares.
 */
import type { BrowseResults, BrowseEntry, FilterOptions, LoadDetails, ReleaseDetails } from '../../src/lib/browse.js';

export const OPTIONS: FilterOptions = {
  generations: [14, 13, 12, 11, 10],
  systems: [
    { id: 'dnd5e', title: 'Dungeons & Dragons Fifth Edition' },
    { id: 'pf2e', title: 'Pathfinder Second Edition' },
    { id: 'swade', title: 'Savage Worlds Adventure Edition' },
    { id: 'daggerheart', title: 'Daggerheart' },
  ],
  tags: [
    { id: 'content', count: 2579 },
    { id: 'tools', count: 1870 },
    { id: 'zero-ai', count: 1609 },
    { id: 'sheets', count: 1173 },
    { id: 'automation', count: 1075 },
    { id: 'combat', count: 754 },
    { id: 'dice', count: 510 },
    { id: 'chat', count: 420 },
  ],
};

export const ENTRIES: readonly BrowseEntry[] = [
  {
    type: 'module',
    id: 'dice-so-nice',
    title: 'Dice So Nice!',
    author: 'JDW',
    summary: 'Adds beautifully animated, physics-based 3D dice to the chat rolls.',
    tags: ['dice', 'visuals'],
    premium: false,
    listed: true,
    stars: 412,
    versions: ['5.2.1', '5.2.0', '5.1.3', '5.0.4'],
  },
  {
    type: 'module',
    id: 'tidy5e-sheet',
    title: 'Tidy 5e Sheets',
    author: 'kgar',
    summary: 'D&D 5e sheet layouts, focused on a clean interface, compact presentation and quality-of-life features.',
    tags: ['sheets', 'zero-ai'],
    premium: false,
    listed: true,
    stars: 87,
    versions: ['10.1.0', '10.0.2', '9.4.1'],
  },
  {
    type: 'system',
    id: 'dnd5e',
    title: 'Dungeons & Dragons Fifth Edition',
    author: 'Atropos',
    summary: 'The official Dungeons & Dragons® Fifth Edition game system for Foundry Virtual Tabletop.',
    tags: [],
    premium: false,
    listed: true,
    stars: 1093,
    versions: ['5.2.4', '5.1.10', '4.4.4'],
  },
  {
    type: 'module',
    id: 'monks-tokenbar',
    title: "Monk's TokenBar",
    author: null,
    summary: null,
    tags: ['automation', 'chat', 'tools'],
    premium: true,
    listed: true,
    stars: 0,
    versions: ['13.0.2'],
  },
];

/** A package Foundry VTT's listing does not have, shown as its own manifest is on a public forge: EMMA, as it is now. */
export const UNLISTED_ENTRY: BrowseEntry = {
  type: 'module',
  id: 'emma',
  title: 'EMMA - Enhanced Module Manager Application',
  author: 'Ulenar of Mondarth',
  summary: 'Replaces the module manager.',
  tags: [],
  premium: false,
  listed: false,
  stars: 3,
  versions: ['0.16.0'],
};

/**
 * A sample package, by its ID.
 * @param id - Its ID
 * @returns It
 */
export function sample(id: string): BrowseEntry {
  const entry = ENTRIES.find(candidate => candidate.id === id);
  if (entry === undefined) throw new Error(`No sample ${id}`);
  return entry;
}

/** The details of a sample release: a module for dnd5e that needs libWrapper, or a system that needs nothing. */
export function sampleDetails(entry: BrowseEntry, version: string): ReleaseDetails {
  const system = entry.type === 'system';
  const newest = version === entry.versions[0];
  return {
    version,
    compatibility: { minimum: newest ? '13' : '12', verified: newest ? '14.360' : '13.351', maximum: null },
    systems: system
      ? []
      : [
          {
            type: 'system',
            id: 'dnd5e',
            title: 'Dungeons & Dragons Fifth Edition',
            minimum: '5.0.0',
            verified: '5.2.4',
            maximum: '5.x',
          },
        ],
    requires: system
      ? []
      : [{ type: 'module', id: 'lib-wrapper', title: null, minimum: '1.12.0', verified: null, maximum: null }],
    manifest: `https://example.com/${entry.id}/${version}/module.json`,
    download: `https://example.com/${entry.id}/${version}/module.zip`,
    notes: system ? null : `https://example.com/${entry.id}/releases/${version}`,
    url: `https://example.com/${entry.id}`,
    declared: true,
    crawling: false,
  };
}

/**
 * Sample details, after a moment, as the catalogue answers.
 * @param delay - How long the answer takes, in milliseconds
 */
export const loadSample =
  (delay = 150): LoadDetails =>
  (entry, version) =>
    new Promise(resolve => {
      setTimeout(() => {
        resolve(sampleDetails(entry, version));
      }, delay);
    });

/**
 * A page of sample results, of the four sample packages, each named for its page, of `pages` pages.
 * @param page - Which page
 * @param pages - How many pages there are
 * @returns The page
 */
export const samplePage = (page: number, pages = 3): BrowseResults => ({
  entries: ENTRIES.map(entry => ({
    ...entry,
    id: `${entry.id}-${String(page)}`,
    title: `${entry.title} ${String(page)}`,
  })),
  total: ENTRIES.length * pages,
  page,
  pages,
  starred: null,
});
