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
  /** Which kind of package: modules, game systems, or both. */
  readonly type: PackageKind;
  /** The oldest Foundry VTT version a release must work with: a generation, such as `12`, or a build, `12.343`. */
  readonly coreMin: string;
  /** The newest Foundry VTT version a release must work with: a generation, all its builds, or a build. */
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
  /** How what is found is ordered: by how well it meets the search, or the most starred first. */
  readonly sort: BrowseSort;
}

/** How what is found is ordered: by how well it meets the search, else by title; or the most starred first. */
export type BrowseSort = 'relevance' | 'stars';

/** How a package's tags must meet those chosen: with any of them, or all. */
export type TagMatch = 'any' | 'all';

/** Which kind of package is browsed: either, or one of them. */
export type PackageKind = 'all' | 'module' | 'system';

/** No search and no filters: every package. */
export const NO_FILTERS: BrowseFilters = {
  query: '',
  type: 'all',
  coreMin: '',
  coreMax: '',
  system: '',
  systemMin: '',
  systemMax: '',
  tags: [],
  tagMatch: 'any',
  sort: 'relevance',
};

/** The URL's parameter for each filter: short, as they are seen and shared. */
export const PARAMS = {
  query: 'q',
  type: 'type',
  coreMin: 'core-min',
  coreMax: 'core-max',
  system: 'system',
  systemMin: 'system-min',
  systemMax: 'system-max',
  tags: 'tag',
  tagMatch: 'tag-match',
  sort: 'sort',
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

/** A Foundry VTT version as the filters take it: a generation, such as `13`, or a build of one, such as `13.351`. */
const CORE_VERSION = /^(\d{1,3})(?:\.(\d{1,5}))?$/;

/**
 * A Foundry VTT version's generation and build, if it is one.
 * @param value - What was entered
 * @returns Its generation, and its build if it names one; or `undefined` if it is no version
 */
function coreParts(value: string): readonly [number, number | undefined] | undefined {
  const match = CORE_VERSION.exec(value.trim());
  if (match === null) return undefined;
  const [, generation, build] = match;
  return [Number(generation), build === undefined ? undefined : Number(build)];
}

/**
 * A Foundry VTT version, written as it is shown (`013.0351` as `13.351`), or nothing if it is none.
 * @param value - The parameter, if given
 * @returns It, or `''`
 */
function coreVersion(value: string | null): string {
  const parts = coreParts(value ?? '');
  if (parts === undefined) return '';
  const [generation, build] = parts;
  return build === undefined ? String(generation) : `${String(generation)}.${String(build)}`;
}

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
    type: params.get(PARAMS.type) === 'module' ? 'module' : params.get(PARAMS.type) === 'system' ? 'system' : 'all',
    coreMin: coreVersion(params.get(PARAMS.coreMin)),
    coreMax: coreVersion(params.get(PARAMS.coreMax)),
    system: text(params.get(PARAMS.system)),
    systemMin: text(params.get(PARAMS.systemMin)),
    systemMax: text(params.get(PARAMS.systemMax)),
    tags: [...new Set(tags)].sort(),
    tagMatch: params.get(PARAMS.tagMatch) === 'all' ? 'all' : 'any',
    sort: params.get(PARAMS.sort) === 'stars' ? 'stars' : 'relevance',
  };
}

/**
 * The search and filters as a URL's query, leaving out what filters nothing.
 * @param filters - The filters
 * @returns The query, without its `?`
 */
export function filtersQuery(filters: BrowseFilters): string {
  const params = new URLSearchParams();
  if (filters.query !== '') params.set(PARAMS.query, filters.query);
  // Both kinds is the default, and goes without saying.
  if (filters.type !== 'all') params.set(PARAMS.type, filters.type);
  for (const key of ['coreMin', 'coreMax', 'system', 'systemMin', 'systemMax'] as const)
    if (filters[key] !== '') params.set(PARAMS[key], filters[key]);
  for (const tag of filters.tags) params.append(PARAMS.tags, tag);
  // Any is the default, and goes without saying.
  if (filters.tagMatch === 'all') params.set(PARAMS.tagMatch, 'all');
  // Relevance is the default, and goes without saying.
  if (filters.sort === 'stars') params.set(PARAMS.sort, 'stars');
  return params.toString();
}

/** What is wrong with the Foundry VTT versions entered, by the field it is shown at. */
export interface FilterProblems {
  readonly coreMin?: string;
  readonly coreMax?: string;
}

/**
 * What is wrong with the Foundry VTT versions entered, as the drawer says it beside them: what is no version, or a
 * range whose ends are the wrong way round. A generation at either end is all its builds, so `13.351` to `13` is a
 * range, and `13.351` to `13.300` is not.
 * @param entered - The versions, as entered
 * @param entered.coreMin - The oldest
 * @param entered.coreMax - The newest
 * @returns The problem with each
 */
export function filterProblems({ coreMin, coreMax }: Pick<BrowseFilters, 'coreMin' | 'coreMax'>): FilterProblems {
  const min = coreMin.trim() === '' ? null : coreParts(coreMin);
  const max = coreMax.trim() === '' ? null : coreParts(coreMax);
  const problems: { coreMin?: string; coreMax?: string } = {};
  if (min === undefined) problems.coreMin = m.browse_core_invalid();
  if (max === undefined) problems.coreMax = m.browse_core_invalid();
  if (min && max) {
    const [minGeneration, minBuild] = min;
    const [maxGeneration, maxBuild] = max;
    const reversed =
      minGeneration > maxGeneration ||
      (minGeneration === maxGeneration && minBuild !== undefined && maxBuild !== undefined && minBuild > maxBuild);
    if (reversed) problems.coreMax = m.browse_core_reversed();
  }
  return problems;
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
  /** Whether Foundry VTT's listing has it: false for one shown as its own manifest is on a public forge. */
  readonly listed: boolean;
  /** How many users starred it. */
  readonly stars: number;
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
  /**
   * Whether it comes from its own manifest. If not, it is as Foundry VTT's listing gives it: the game systems it is for,
   * but not which of their versions, and not what it needs.
   */
  readonly declared: boolean;
  /** Whether the catalogue is reading its manifest now, so that its details will follow. */
  readonly crawling: boolean;
}

/** A page of the packages that meet the search and filters. */
export interface BrowseResults {
  readonly entries: readonly BrowseEntry[];
  /** How many packages meet them, on every page. */
  readonly total: number;
  /** Which page this is, from 1. */
  readonly page: number;
  /** How many pages there are; at least 1. */
  readonly pages: number;
  /** Which of the packages shown the user signed in starred, by key; none for someone not signed in. */
  readonly starred: readonly string[] | null;
}

/** A package a subscriber made a favourite of, as their own part of the catalogue lists it. */
export interface FavouritePackage {
  readonly type: 'module' | 'system';
  readonly id: string;
  readonly title: string;
}

/** What giving a package a star, or taking it back, answers: its stars now, and whether the user's is among them. */
export interface StarAnswer {
  readonly stars: number;
  readonly starred: boolean;
}

/** The URL's parameter for the page of the results. */
export const PAGE_PARAM = 'page';

/**
 * Which page of the results the URL asks for.
 * @param params - The URL's query
 * @returns The page, from 1; the first if it names none
 */
export function readPage(params: URLSearchParams): number {
  const page = params.get(PAGE_PARAM) ?? '';
  return /^\d{1,6}$/.test(page) && Number(page) > 0 ? Number(page) : 1;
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

/** A filter a user saved: its name, and the search and filters, as the home page's URL query. */
export interface SavedFilter {
  readonly id: number;
  readonly name: string;
  readonly query: string;
}

/** A saved filter its user deleted, which can be restored for a while. */
export interface DeletedFilter extends SavedFilter {
  /** When it was deleted, as an ISO time. */
  readonly deletedAt: string;
}

/** What invalidating reloads a user's saved filters by. */
export const SAVED_FILTERS = 'catalogue:saved-filters';

/**
 * Where a signed-in user stands with the catalogue's subscription: `active`, as a subscriber, a Patreon member or an
 * admin; `lapsed`, having had time on it that has run out; `none`, never having had any; `null` if the accounts could
 * not say.
 */
export type Subscription = 'active' | 'lapsed' | 'none' | null;
