/**
 * The catalogue's drawer, shared between the layout, whose top bar holds its toggle, and the home page, which holds the
 * drawer: whether it is open.
 */
import { createContext } from 'svelte';

/** The drawer's id, which its toggle controls. */
export const BROWSE_DRAWER_ID = 'browse-drawer';

/** Whether the drawer is open: state the layout makes, and the page binds. */
export interface BrowseDrawer {
  open: boolean;
}

export const [getBrowseDrawer, setBrowseDrawer] = createContext<BrowseDrawer>();
