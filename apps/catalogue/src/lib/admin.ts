/**
 * The admin packages page's search, filters and page, as a query string: for a change to come back to, and for the
 * pages' forms.
 */

/** What the page was found by. */
export interface AdminQuery {
  readonly search: string;
  readonly visibility: string;
  readonly set: string;
}

/**
 * The query's fields, those given, in the order the page's search form has them.
 *
 * @param query - The search and filters
 * @returns Each field given, by name
 */
export function adminQueryFields(query: AdminQuery): [string, string][] {
  return [
    ['q', query.search],
    ['visibility', query.visibility],
    ['set', query.set],
  ].filter((field): field is [string, string] => field[1] !== '');
}

/**
 * The query string of the search, filters and page: no page for the first.
 *
 * @param query - The search and filters
 * @param page - The page
 * @returns The query string, without its `?`
 */
export function adminQueryString(query: AdminQuery, page: number): string {
  const fields = adminQueryFields(query);
  return new URLSearchParams(page > 1 ? [...fields, ['page', String(page)]] : fields).toString();
}
