/**
 * What every Mondarth Storybook shares, the shared components' and each application's: the toolbar's theme and site,
 * the decorator that marks the document with them, as an application's root layout does, and the parameters that
 * make an accessibility violation fail a story's test. Each Storybook's `.storybook/preview.ts` spreads these, imports
 * the theme's CSS (`@mondarth/ui/theme.css`), and adds its own sorting.
 */
import type { Decorator, Preview } from '@storybook/svelte-vite';

/** Light or dark, as a page asks for it with `data-theme`; or as the browser prefers, when neither is chosen. */
const THEMES = ['system', 'light', 'dark'] as const;
/** Which website, as a page says with `data-site`, for its colour (`--mdr-color-site`). */
const SITES = ['mondarth', 'catalogue', 'aide', 'accounts', 'docs'] as const;

/** One of the websites, as `data-site` names it. */
export type Site = (typeof SITES)[number];

/** Marks the document as an application's root layout does, with the theme and the site chosen in the toolbar. */
export const asPage: Decorator = (story, context) => {
  const root = document.documentElement;
  const theme = String(context.globals.theme ?? 'system');
  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  root.setAttribute('data-site', String(context.globals.site ?? 'mondarth'));
  return story();
};

/**
 * The preview every Mondarth Storybook starts from.
 * @param site - The site whose colour its stories start in
 * @returns The globals, the decorator and the parameters, to spread into its own preview
 */
export const mondarthPreview = (site: Site) =>
  ({
    globalTypes: {
      theme: {
        description: 'Light or dark',
        toolbar: { title: 'Theme', icon: 'mirror', items: [...THEMES], dynamicTitle: true },
      },
      site: {
        description: 'Which Mondarth website',
        toolbar: { title: 'Site', icon: 'globe', items: [...SITES], dynamicTitle: true },
      },
    },
    initialGlobals: { theme: 'system', site },
    decorators: [asPage],
    parameters: {
      controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
      // An accessibility violation fails the story's test, and so CI.
      a11y: { test: 'error' },
    },
  }) satisfies Preview;
