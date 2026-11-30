import { render, screen, waitFor } from '@testing-library/svelte';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import YourCatalogue from '../../../src/lib/components/browse/YourCatalogue.svelte';

describe('their own part of the catalogue, with nothing to do with projects', () => {
  it('opens no menu of a project', async () => {
    render(YourCatalogue, {
      savedFilters: [],
      subscription: 'active',
      subscribeHref: '/subscription',
      onApply: vi.fn(),
      onRename: vi.fn(),
      onDelete: vi.fn(),
      restorable: 0,
      onRestoreDeleted: vi.fn(),
      projects: [{ id: 1, name: 'Saturday table', base: { core: null, system: null, modules: [] }, hypotheticals: [] }],
    });
    screen.getByRole('treeitem', { name: /^Saturday table/ }).focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('what is made in their own part of the catalogue', () => {
  const NONE = { core: null, system: null, modules: [] };
  const props = {
    subscription: 'active' as const,
    subscribeHref: '/subscription',
    onApply: vi.fn(),
    onRename: vi.fn(),
    onDelete: vi.fn(),
    restorable: 0,
    onRestoreDeleted: vi.fn(),
  };
  const selected = () => screen.getAllByRole('treeitem').filter(item => item.getAttribute('aria-selected') === 'true');

  it('is selected and shown: a saved filter, as it appears', async () => {
    const scrolled = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    const { rerender } = render(YourCatalogue, { ...props, savedFilters: [{ id: 1, name: 'Dice', query: 'q=dice' }] });
    expect(selected()).toEqual([]);
    await rerender({
      savedFilters: [
        { id: 1, name: 'Dice', query: 'q=dice' },
        { id: 2, name: 'Saved Filter 2', query: 'q=maps' },
      ],
    });
    await waitFor(() => {
      expect(selected().map(item => item.getAttribute('aria-label') ?? item.textContent)).toEqual([
        expect.stringMatching(/Saved Filter 2/),
      ]);
    });
    expect(scrolled).toHaveBeenCalled();
    scrolled.mockRestore();
  });

  it('is selected and shown: a hypothetical opened as made, its project opened, though it was closed', async () => {
    const project = {
      id: 1,
      name: 'Saturday table',
      base: NONE,
      hypotheticals: [{ id: 11, name: 'Up to 14', setup: NONE, plan: null }],
    };
    const { rerender } = render(YourCatalogue, { ...props, savedFilters: [], projects: [project] });
    // Closed by the user.
    screen.getByRole('treeitem', { name: /^Saturday table/ }).focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('treeitem', { name: /^Saturday table/ })).toHaveAttribute('aria-expanded', 'false');
    const made = {
      ...project,
      hypotheticals: [...project.hypotheticals, { id: 12, name: 'Hypothetical 2', setup: NONE, plan: null }],
    };
    await rerender({ projects: [made], open: 'hypothetical-12' });
    await waitFor(() => {
      expect(screen.getByRole('treeitem', { name: /^Hypothetical 2/ })).toHaveAttribute('aria-selected', 'true');
    });
    expect(screen.getByRole('treeitem', { name: /^Saturday table/ })).toHaveAttribute('aria-expanded', 'true');
    // Closed, nothing is selected.
    await rerender({ open: null });
    await waitFor(() => {
      expect(selected()).toEqual([]);
    });
  });
});
