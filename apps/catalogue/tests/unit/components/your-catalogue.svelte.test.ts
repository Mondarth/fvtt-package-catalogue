import { render, screen } from '@testing-library/svelte';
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
