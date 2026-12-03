<!--
  The admin pages' packages: every module and game system the catalogue knows, whatever its visibility, found by a
  search and filters, a page at a time; each with where Foundry VTT's listing has it, where its own manifest is, and who
  it is shown to, which an admin sets, with a note of why, or clears for its default. Below, the latest changes.
-->
<script lang="ts">
  import { Badge, Button, Callout, Field, Table } from '@mondarth/ui';

  import { adminQueryFields, adminQueryString } from '#lib/admin.js';
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';

  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  type Pkg = (typeof data.packages)[number];
  type Visibility = Pkg['effective'];

  const VISIBILITY_LABEL: Readonly<Record<Visibility, () => string>> = {
    public: m.admin_visibility_public,
    protected: m.admin_visibility_protected,
    private: m.admin_visibility_private,
  };

  const LISTING_LABEL: Readonly<Record<Pkg['listing'], () => string>> = {
    offered: m.admin_listing_offered,
    archived: m.admin_listing_archived,
    delisted: m.admin_listing_delisted,
    absent: m.admin_listing_absent,
  };

  /** Why a package not set has the visibility it has. */
  function defaultOf(pkg: Pkg): string {
    if (pkg.listing === 'offered') return m.admin_default_listed();
    if (pkg.listing === 'archived') return m.admin_default_archived();
    if (pkg.listing === 'delisted') return m.admin_default_delisted();
    return pkg.effective === 'public' ? m.admin_default_forge() : m.admin_default_other();
  }

  /** A visibility recorded in a change, or the default where none was set. */
  const recorded = (visibility: Visibility | null): string =>
    visibility === null ? m.admin_visibility_default() : VISIBILITY_LABEL[visibility]();

  /** The search, filters and page, for a change to come back to; and the search and filters, for the pages' forms. */
  const back = $derived(adminQueryString(data, data.page));
  const fields = $derived(adminQueryFields(data));

  const when = (at: string): string => new Date(at).toLocaleString(getLocale());
</script>

<svelte:head>
  <title>{m.admin_packages_heading()} · {m.site_title()}</title>
</svelte:head>

<div class="page">
  <h1>{m.admin_packages_heading()}</h1>
  <p>{m.admin_packages_lede()}</p>

  {#if form?.problem === 'invalid'}
    <Callout id="admin-problem">{m.admin_problem_invalid()}</Callout>
  {:else if form?.problem === 'unknown'}
    <Callout id="admin-problem">{m.admin_problem_unknown({ key: form.key })}</Callout>
  {:else if data.done}
    <p role="status" class="done">{m.admin_done()}</p>
  {/if}

  <form method="GET" role="search" class="search">
    <Field id="q" label={m.admin_search_label()} hint={m.admin_search_hint()}>
      {#snippet children(field)}
        <input {...field} name="q" type="search" value={data.search} />
      {/snippet}
    </Field>
    <Field id="visibility" label={m.admin_filter_visibility()}>
      {#snippet children(field)}
        <select {...field} name="visibility" value={data.visibility}>
          <option value="">{m.admin_filter_any()}</option>
          <option value="public">{m.admin_visibility_public()}</option>
          <option value="protected">{m.admin_visibility_protected()}</option>
          <option value="private">{m.admin_visibility_private()}</option>
        </select>
      {/snippet}
    </Field>
    <Field id="set" label={m.admin_filter_set()}>
      {#snippet children(field)}
        <select {...field} name="set" value={data.set}>
          <option value="">{m.admin_filter_any()}</option>
          <option value="set">{m.admin_filter_set_only()}</option>
          <option value="default">{m.admin_filter_default_only()}</option>
        </select>
      {/snippet}
    </Field>
    <Button type="submit">{m.admin_search_button()}</Button>
  </form>

  <p role="status">{m.admin_packages_count({ total: data.total.toLocaleString(getLocale()) })}</p>

  {#if data.packages.length === 0}
    <p>{m.admin_packages_none()}</p>
  {:else}
    <Table caption={m.admin_packages_heading()} hideCaption>
      <thead>
        <tr>
          <th scope="col">{m.admin_column_package()}</th>
          <th scope="col">{m.admin_column_listing()}</th>
          <th scope="col">{m.admin_column_manifest()}</th>
          <th scope="col">{m.admin_column_visibility()}</th>
          <th scope="col">{m.admin_column_change()}</th>
        </tr>
      </thead>
      <tbody>
        {#each data.packages as pkg (pkg.key)}
          {@const title = pkg.title ?? pkg.id}
          <tr>
            <th scope="row">
              {title}
              <code class="hint">{pkg.key}</code>
            </th>
            <td>{LISTING_LABEL[pkg.listing]()}</td>
            <td>{pkg.ownManifestHost ?? '—'}</td>
            <td>
              <Badge tone={pkg.effective === 'public' ? 'success' : pkg.effective === 'private' ? 'danger' : 'neutral'}>
                {VISIBILITY_LABEL[pkg.effective]()}
              </Badge>
              <span class="hint">{pkg.visibility === null ? defaultOf(pkg) : m.admin_visibility_set()}</span>
            </td>
            <td>
              <form method="POST" action="?/visibility" class="change">
                <input type="hidden" name="type" value={pkg.type} />
                <input type="hidden" name="id" value={pkg.id} />
                <input type="hidden" name="back" value={back} />
                <select
                  name="visibility"
                  aria-label={m.admin_change_label({ title })}
                  value={pkg.visibility ?? 'default'}>
                  <option value="default">{m.admin_visibility_default()}</option>
                  <option value="public">{m.admin_visibility_public()}</option>
                  <option value="protected">{m.admin_visibility_protected()}</option>
                  <option value="private">{m.admin_visibility_private()}</option>
                </select>
                <input
                  name="note"
                  type="text"
                  maxlength="500"
                  aria-label={m.admin_note_label({ title })}
                  placeholder={m.admin_note_placeholder()} />
                <Button type="submit" aria-label={m.admin_save_label({ title })}>{m.admin_save()}</Button>
              </form>
            </td>
          </tr>
        {/each}
      </tbody>
    </Table>
  {/if}

  {#if data.pages > 1}
    <!-- Each a form, as the search is, keeping it. -->
    <nav class="pages" aria-label={m.admin_page_of({ page: data.page, pages: data.pages })}>
      {#each [{ page: data.page - 1, label: m.admin_page_previous(), shown: data.page > 1 }, { page: data.page + 1, label: m.admin_page_next(), shown: data.page < data.pages }] as step, index (index)}
        {#if step.shown}
          <form method="GET">
            {#each fields as [name, value] (name)}<input type="hidden" {name} {value} />{/each}
            <Button type="submit" name="page" value={step.page}>{step.label}</Button>
          </form>
        {/if}
        {#if index === 0}<span>{m.admin_page_of({ page: data.page, pages: data.pages })}</span>{/if}
      {/each}
    </nav>
  {/if}

  <h2>{m.admin_changes_heading()}</h2>
  {#if data.changes.length === 0}
    <p>{m.admin_changes_none()}</p>
  {:else}
    <Table caption={m.admin_changes_heading()} hideCaption>
      <thead>
        <tr>
          <th scope="col">{m.admin_column_when()}</th>
          <th scope="col">{m.admin_column_admin()}</th>
          <th scope="col">{m.admin_column_package()}</th>
          <th scope="col">{m.admin_column_from()}</th>
          <th scope="col">{m.admin_column_to()}</th>
          <th scope="col">{m.admin_column_note()}</th>
        </tr>
      </thead>
      <tbody>
        {#each data.changes as change (change.id)}
          <tr>
            <td>{when(change.at)}</td>
            <td><code>{change.actorId}</code></td>
            <td><code>{change.subject ?? '—'}</code></td>
            <td>{recorded(change.before)}</td>
            <td>{recorded(change.after)}</td>
            <td>{change.note ?? ''}</td>
          </tr>
        {/each}
      </tbody>
    </Table>
  {/if}
</div>

<style>
  .page {
    padding: var(--mdr-space-4);
  }

  .search,
  .change {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-2);
    align-items: end;
  }

  .search {
    margin-bottom: var(--mdr-space-4);
  }

  .change input[name='note'] {
    flex: 1 1 10rem;
  }

  .hint {
    display: block;
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }

  th[scope='row'] {
    font-weight: var(--mdr-font-weight-regular);
  }

  td,
  th {
    overflow-wrap: anywhere;
  }

  .done {
    color: var(--mdr-color-success);
  }

  .pages {
    display: flex;
    gap: var(--mdr-space-4);
    align-items: center;
    margin-top: var(--mdr-space-4);
  }
</style>
