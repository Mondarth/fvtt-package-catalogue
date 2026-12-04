import { render, screen, waitFor } from '@testing-library/svelte';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import PackageList from '../../../src/lib/components/browse/PackageList.svelte';
import { starMemory } from '../../../src/lib/star-memory.svelte.js';
import { ENTRIES, loadSample } from '../../support/browse-samples.js';

import type { BrowseEntry } from '../../../src/lib/browse.js';

vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));

/** Dice So Nice!, the samples' first. */
function dice(): BrowseEntry {
  const [first] = ENTRIES;
  if (first === undefined) throw new Error('No sample');
  return first;
}

/** The list as a search shows it: Dice So Nice! at the count the index gives, and whether the user starred it. */
function list(memory: ReturnType<typeof starMemory>, stars: number, starred: boolean) {
  return render(PackageList, {
    props: {
      entries: [{ ...dice(), stars }],
      total: 1,
      loadDetails: loadSample(),
      starred: starred ? ['module:dice-so-nice'] : [],
      onStar: () => Promise.resolve({ stars: stars + 1, starred: true }),
      memory,
    },
  });
}

const star = () => screen.getByRole('button', { name: /^Star Dice So Nice!/ });

describe('a star given, as the list is made again for another search', () => {
  it('stays in the count until the index counts it, then is the index’s', async () => {
    const memory = starMemory();
    const first = list(memory, 412, false);
    await userEvent.click(star());
    expect(star()).toHaveTextContent('413');
    first.unmount();

    // Searched again at once: the index's count is as it was, but the user's star is not gone from it.
    const again = list(memory, 412, true);
    expect(star()).toHaveTextContent('413');
    expect(star()).toHaveAttribute('aria-pressed', 'true');
    again.unmount();

    // A minute on: the index counts it, and another's.
    const later = list(memory, 414, true);
    expect(star()).toHaveTextContent('414');
    later.unmount();

    // What was remembered is forgotten: a count as it once was is the index's alone.
    list(memory, 412, true);
    await waitFor(() => {
      expect(star()).toHaveTextContent('412');
    });
  });
});
