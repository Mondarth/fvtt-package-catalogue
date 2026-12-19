/**
 * What tabs do, apart from how they are drawn: which tab a key moves to, and the same behaviour given to tabs rendered
 * as static HTML, where no Svelte runs, such as Mondarth's documentation pages (`enhanceTabs`).
 *
 * Tabs follow the WAI-ARIA tabs pattern: the arrow keys move between them, wrapping, Home and End to the first and
 * last, and the tab moved to is selected at once. Until a script runs, every panel shows, each under its tab's label,
 * so that a page reads in full without JavaScript; a script marks the tabs enhanced (`data-enhanced`), and then only the
 * selected panel shows.
 */

/**
 * The tab a key moves to.
 * @param key - The key pressed (`KeyboardEvent.key`)
 * @param current - The index of the tab focused
 * @param count - How many tabs there are
 * @returns The index of the tab to select, or undefined if the key moves nothing
 */
export function tabMovedTo(key: string, current: number, count: number): number | undefined {
  if (count === 0) return undefined;
  switch (key) {
    case 'ArrowRight':
      return (current + 1) % count;
    case 'ArrowLeft':
      return (current - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return undefined;
  }
}

/**
 * Gives tabs rendered as HTML what Tabs does: a set of tabs is an element marked `data-mdr-tabs`, holding its
 * `role="tab"` buttons and `role="tabpanel"` panels, in the same order, as Tabs renders them.
 * @param root - Where to look for tabs: the document, or an element
 * @returns How many sets of tabs it enhanced
 */
export function enhanceTabs(root: ParentNode = document): number {
  const sets = [...root.querySelectorAll<HTMLElement>('[data-mdr-tabs]:not([data-enhanced])')];
  for (const set of sets) {
    const tabs = [...set.querySelectorAll<HTMLElement>(':scope > [role="tablist"] > [role="tab"]')];
    const panels = [...set.querySelectorAll<HTMLElement>(':scope > [role="tabpanel"]')];
    const select = (index: number, focus: boolean): void => {
      tabs.forEach((tab, i) => {
        const selected = i === index;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panels[i]?.toggleAttribute('hidden', !selected);
      });
      if (focus) tabs[index]?.focus();
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => {
        select(i, false);
      });
      tab.addEventListener('keydown', event => {
        const to = tabMovedTo(event.key, i, tabs.length);
        if (to === undefined) return;
        event.preventDefault();
        select(to, true);
      });
    });
    const first = Math.max(
      0,
      tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true'),
    );
    select(first, false);
    set.dataset.enhanced = '';
  }
  return sets.length;
}
