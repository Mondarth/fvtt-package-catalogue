import { render, screen } from '@testing-library/svelte';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { NO_FILTERS } from '../../../src/lib/browse.js';
import SearchFilters from '../../../src/lib/components/browse/SearchFilters.svelte';
import { messagesOf } from '../support/messages.js';

const en = messagesOf('en');

describe('the search and filters, cleared', () => {
  it('are cleared as entered, though never applied, as when only saved', async () => {
    render(SearchFilters, {
      filters: NO_FILTERS,
      options: { generations: [13], systems: [], tags: [{ id: 'dice', count: 1 }] },
    });
    const search = screen.getByRole('searchbox', { name: en.browse_search });
    await userEvent.type(search, 'dice');
    await userEvent.click(screen.getByRole('checkbox', { name: /dice/i }));
    await userEvent.type(screen.getByRole('combobox', { name: en.browse_from }), 'nonsense');
    expect(screen.getByRole('button', { name: en.browse_apply })).toBeDisabled();
    // The page's URL is as it was: going to it again changes nothing, so the form is cleared itself.
    const clear = screen.getByRole('link', { name: en.browse_clear });
    clear.addEventListener('click', event => {
      event.preventDefault();
    });
    await userEvent.click(clear);
    expect(screen.getByRole('searchbox', { name: en.browse_search })).toHaveValue('');
    expect(screen.getByRole('checkbox', { name: /dice/i })).not.toBeChecked();
    expect(screen.getByRole('combobox', { name: en.browse_from })).toHaveValue('');
    expect(screen.getByRole('button', { name: en.browse_apply })).toBeEnabled();
  });
});
