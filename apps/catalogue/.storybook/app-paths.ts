/**
 * Storybook's stand-in for SvelteKit's `$app/paths`, as its SvelteKit framework has for `$app`'s other modules. A built
 * Storybook otherwise bundles SvelteKit's own client, which reads the payload a page SvelteKit served carries
 * (`__SVELTEKIT_PAYLOAD__`), and a story has none: a component that resolves a route failed to render. The app is
 * served from the root in its stories, so a route is its own path, its parameters filled in.
 */

/** A route's path, its parameters (`[id]`, `[[lang]]`, `[...rest]`, `[id=matcher]`) filled in from those given. */
export function resolve(route: string, params: Readonly<Record<string, string | undefined>> = {}): string {
  const path = route.replace(/\[\[?(?:\.\.\.)?([^\]=]+)(?:=[^\]]+)?\]\]?/g, (_, name: string) => params[name] ?? '');
  return path.replace(/\/{2,}/g, '/');
}

/** A static asset's path: as given, served from the root. */
export function asset(file: string): string {
  return file;
}
