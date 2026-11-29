/**
 * Browsing the catalogue: what the search and filters are, as the page's URL carries them, and what the list shows of
 * each package and of the release chosen of it. The page reads the filters from its URL, so that a search can be
 * linked to, bookmarked and gone back to, and works without JavaScript, as a plain form's GET.
 */
import { m } from '#lib/paraglide/messages.js';

/** The search and filters, as the drawer sets them; an empty one filters nothing. */
export interface BrowseFilters {
  /** Words to find in a package's ID, title, author or summary. */
  readonly query: string;
  /** The oldest Foundry VTT generation a release must work with, such as `12`. */
  readonly coreMin: string;
  /** The newest Foundry VTT generation a release must work with. */
  readonly coreMax: string;
  /** The ID of the game system a release must work with, such as `dnd5e`. */
  readonly system: string;
  /** The oldest version of that game system a release must work with, such as `4.0.0`. */
  readonly systemMin: string;
  /** The newest version of that game system a release must work with. */
  readonly systemMax: string;
  /** The Foundry VTT listing's tags. */
  readonly tags: readonly string[];
  /** Whether a package qualifies with any of the tags, or only with all of them. */
  readonly tagMatch: TagMatch;
}

/** How a package's tags must meet those chosen: with any of them, or all. */
export type TagMatch = 'any' | 'all';

/** No search and no filters: every package. */
export const NO_FILTERS: BrowseFilters = {
  query: '',
  coreMin: '',
  coreMax: '',
  system: '',
  systemMin: '',
  systemMax: '',
  tags: [],
  tagMatch: 'any',
};

/** The URL's parameter for each filter: short, as they are seen and shared. */
export const PARAMS = {
  query: 'q',
  coreMin: 'core-min',
  coreMax: 'core-max',
  system: 'system',
  systemMin: 'system-min',
  systemMax: 'system-max',
  tags: 'tag',
  tagMatch: 'tag-match',
} as const satisfies Record<keyof BrowseFilters, string>;

/** The longest a version, an ID or the search may be: more is no version, and only a burden. */
const LONGEST = 100;

/**
 * A text parameter, trimmed, or nothing if it is too long to be meant.
 * @param value - The parameter, if given
 * @returns It, or `''`
 */
const text = (value: string | null): string => {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > LONGEST ? '' : trimmed;
};

/**
 * A Foundry VTT generation, or nothing if it is none.
 * @param value - The parameter, if given
 * @returns It, or `''`
 */
const generation = (value: string | null): string => (/^\d{1,3}$/.test(value ?? '') ? String(Number(value)) : '');

/**
 * Read the search and filters from a page's URL, leaving out what is not one.
 * @param params - The URL's query
 * @returns The filters
 */
export function readFilters(params: URLSearchParams): BrowseFilters {
  const tags = params
    .getAll(PARAMS.tags)
    .map(tag => text(tag).toLowerCase())
    .filter(tag => tag !== '');
  return {
    query: text(params.get(PARAMS.query)),
    coreMin: generation(params.get(PARAMS.coreMin)),
    coreMax: generation(params.get(PARAMS.coreMax)),
    system: text(params.get(PARAMS.system)),
    systemMin: text(params.get(PARAMS.systemMin)),
    systemMax: text(params.get(PARAMS.systemMax)),
    tags: [...new Set(tags)].sort(),
    tagMatch: params.get(PARAMS.tagMatch) === 'all' ? 'all' : 'any',
  };
}

/**
 * The search and filters as a URL's query, leaving out what filters nothing.
 * @param filters - The filters
 * @returns The query, without its `?`
 */
export function filtersQuery(filters: BrowseFilters): string {
  const params = new URLSearchParams();
  for (const key of ['query', 'coreMin', 'coreMax', 'system', 'systemMin', 'systemMax'] as const)
    if (filters[key] !== '') params.set(PARAMS[key], filters[key]);
  for (const tag of filters.tags) params.append(PARAMS.tags, tag);
  // Any is the default, and goes without saying.
  if (filters.tagMatch === 'all') params.set(PARAMS.tagMatch, 'all');
  return params.toString();
}

/**
 * What is wrong with the filters, as the drawer says it beside them: a range whose ends are the wrong way round.
 * @param filters - The filters
 * @returns The problem with each, by the filter it is shown at
 */
export function filterProblems(filters: BrowseFilters): { readonly coreMax?: string } {
  const reversed =
    filters.coreMin !== '' && filters.coreMax !== '' && Number(filters.coreMin) > Number(filters.coreMax);
  return reversed ? { coreMax: m.browse_core_reversed() } : {};
}

/** What the drawer offers to choose from. */
export interface FilterOptions {
  /** Foundry VTT's generations, newest first. */
  readonly generations: readonly number[];
  /** The game systems in the catalogue, by title. */
  readonly systems: readonly { readonly id: string; readonly title: string }[];
  /** The listing's tags, with how many packages have each, the most first. */
  readonly tags: readonly { readonly id: string; readonly count: number }[];
}

/** The listing's tags, as they are said; a tag not here is shown as the listing names it. */
const TAG_NAMES: Readonly<Record<string, () => string>> = {
  adventures: m.tag_adventures,
  'ai-content': m.tag_ai_content,
  'ai-tools': m.tag_ai_tools,
  analytics: m.tag_analytics,
  audio: m.tag_audio,
  automation: m.tag_automation,
  chat: m.tag_chat,
  combat: m.tag_combat,
  content: m.tag_content,
  dice: m.tag_dice,
  importer: m.tag_importer,
  integration: m.tag_integration,
  journal: m.tag_journal,
  overhaul: m.tag_overhaul,
  'paid-features': m.tag_paid_features,
  patches: m.tag_patches,
  sheets: m.tag_sheets,
  tools: m.tag_tools,
  translation: m.tag_translation,
  visuals: m.tag_visuals,
  'zero-ai': m.tag_zero_ai,
};

/**
 * A tag's name, in the page's language.
 * @param tag - The listing's tag
 * @returns What it is called
 */
export const tagName = (tag: string): string => TAG_NAMES[tag]?.() ?? tag;

/** A package in the list: what the catalogue knows of it, and which of its versions meet the filters. */
export interface BrowseEntry {
  readonly type: 'module' | 'system';
  readonly id: string;
  readonly title: string;
  readonly author: string | null;
  /** What it is, in a sentence or so, from the listing. */
  readonly summary: string | null;
  readonly tags: readonly string[];
  /** Whether it is sold, by Foundry VTT's listing. */
  readonly premium: boolean;
  /** The versions that meet the filters, newest first: the first is the one shown until another is chosen. */
  readonly versions: readonly string[];
}

/** The versions of Foundry VTT, or of a game system, that a release works with, as it declares them. */
export interface Compatibility {
  readonly minimum: string | null;
  readonly verified: string | null;
  readonly maximum: string | null;
}

/** A package a release needs, or a game system it works with, and which of its versions. */
export interface Requirement extends Compatibility {
  readonly type: 'module' | 'system';
  readonly id: string;
  /** Its title, if the catalogue has it. */
  readonly title: string | null;
}

/** A release of a package, in full, as its details show it. */
export interface ReleaseDetails {
  readonly version: string;
  /** Which versions of Foundry VTT it works with. */
  readonly compatibility: Compatibility;
  /** The game systems it works with; none, and it works with any. */
  readonly systems: readonly Requirement[];
  /** The packages it needs. */
  readonly requires: readonly Requirement[];
  /** Where its manifest is, to install it from. */
  readonly manifest: string | null;
  readonly download: string | null;
  /** Where its release notes are. */
  readonly notes: string | null;
  /** The package's own page. */
  readonly url: string | null;
}

/**
 * The details of a release of a package, which the list asks for when an entry is opened, or another version chosen.
 * @param entry - The package
 * @param version - Which of its versions
 * @returns Its details
 */
export type LoadDetails = (entry: BrowseEntry, version: string) => Promise<ReleaseDetails>;

/**
 * Which versions a release works with, as said in a sentence's part: its range, and what it was verified on.
 * @param compatibility - What it declares
 * @returns Such as "12 to 13, verified on 13.351", or "any version"
 */
export function compatibilityText({ minimum, verified, maximum }: Compatibility): string {
  const range =
    minimum !== null && maximum !== null
      ? m.details_range_both({ minimum, maximum })
      : minimum !== null
        ? m.details_range_from({ minimum })
        : maximum !== null
          ? m.details_range_to({ maximum })
          : m.details_range_any();
  return verified === null ? range : m.details_range_verified({ range, verified });
}
