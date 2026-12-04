/**
 * The stars the user changed here, remembered across searches, so that their own star stays in a package's count.
 *
 * A package's count comes from the catalogue's browse index, up to a minute old: a search made just after starring a
 * package would show the count without the user's star, as if it were gone. So each change is remembered with the
 * count the index gave when it was made (its base): while a page shows that base, the count shown is the base with the
 * user's star given or taken; once a page shows another, the index has caught up, and its count is shown, the change
 * forgotten.
 */
import { SvelteMap } from 'svelte/reactivity';

/** A package's stars as shown, and whether the user starred it; null for someone not signed in. */
export interface StarsShown {
  readonly count: number;
  readonly starred: boolean | null;
}

/** What the user changed: the index's count when they did, the count since shown, and whether theirs is given. */
interface Change {
  readonly base: number;
  readonly count: number;
  readonly starred: boolean;
}

/** The stars the user changed, by package key. */
export interface StarMemory {
  /**
   * A package's stars as shown.
   * @param key - The package
   * @param base - Its count, as the page gives it, from the index
   * @param starred - Whether the user starred it, as the page says; null for someone not signed in
   * @returns Its count and whether the user starred it: as they changed it, while the base is the same
   */
  shown(key: string, base: number, starred: boolean | null): StarsShown;
  /**
   * Gives the package the user's star, or takes it back, as shown.
   * @param key - The package
   * @param base - Its count, as the page gives it
   * @param starred - Whether the user starred it, as the page says
   * @returns Whether it is now starred, and the way to show it as it was, should the change not be saved
   */
  toggle(key: string, base: number, starred: boolean): { readonly starred: boolean; readonly undo: () => void };
  /**
   * Forgets a change once a page gives its package another count: the index has caught up.
   * @param key - The package
   * @param base - Its count, as the page gives it
   */
  settle(key: string, base: number): void;
}

/**
 * Makes a memory of the stars changed.
 * @returns It
 */
export function starMemory(): StarMemory {
  const changes = new SvelteMap<string, Change>();

  function shown(key: string, base: number, starred: boolean | null): StarsShown {
    const change = changes.get(key);
    // Signed out, or none made, or one the index has since overtaken: as the page says.
    if (starred === null || change?.base !== base) return { count: base, starred };
    return { count: change.count, starred: change.starred };
  }

  return {
    shown,
    toggle(key, base, starred) {
      const before = shown(key, base, starred);
      const want = before.starred !== true;
      const previous = changes.get(key);
      changes.set(key, { base, count: Math.max(0, before.count + (want ? 1 : -1)), starred: want });
      return {
        starred: want,
        undo: () => {
          if (previous === undefined) changes.delete(key);
          else changes.set(key, previous);
        },
      };
    },
    settle(key, base) {
      if (changes.get(key)?.base !== base) changes.delete(key);
    },
  };
}

/** The stars the user changed in this page's life: kept as the list is made again for each search. */
export const stars: StarMemory = starMemory();
