<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent } from 'storybook/test';

  import { BASE, PLAN } from '../../../../tests/support/project-samples.js';
  import PlanPanel from './PlanPanel.svelte';

  /**
   * A hypothetical's plan, below it: the way from its project's base to it. With none, it offers to find the best
   * available fit; made, each change in the order to make it, with why, the versions in the base and planned, and the
   * manifest URL; or why there is no such setup; or what the catalogue is still reading. Reset puts the hypothetical
   * back, its plan gone.
   */
  const { Story } = defineMeta({
    title: 'Projects/PlanPanel',
    component: PlanPanel,
    tags: ['autodocs'],
    args: { plan: PLAN, current: true, onPlan: fn(), onReset: fn() },
  });
</script>

<Story
  name="Not planned"
  args={{ plan: null }}
  play={async ({ canvas, args }) => {
    await expect(canvas.getByRole('heading', { name: 'Plan' })).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Reset' })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Find the best available fit' }));
    await expect(args.onPlan).toHaveBeenCalledTimes(1);
  }} />

<Story
  name="Planned"
  play={async ({ canvas, args }) => {
    const table = canvas.getByRole('table', { name: 'Changes from the base, in the order to make them' });
    await expect(table).toBeVisible();
    // Each change, with why, its versions, and what installs it.
    const rows = canvas.getAllByRole('row');
    await expect(rows).toHaveLength(6);
    const cells = (at: number) => [...(rows[at]?.children ?? [])].map(cell => cell.textContent.trim());
    await expect(cells(1).slice(1, 3)).toEqual(['13.351', '14.360']);
    await expect(rows[1]).toHaveTextContent('Pinned in the hypothetical');
    await expect(rows[2]).toHaveTextContent('The newest that works with the rest');
    await expect(rows[3]).toHaveTextContent('Needed by Midi QOL');
    await expect(cells(3).slice(1, 3)).toEqual(['Not in the base', '1.12.0']);
    await expect(rows[4]).toHaveTextContent('Needed by a module in the plan');
    // One not on Foundry's listing carries a flask, its callout saying so as it is pressed, and read out.
    const flasks = canvas.getAllByRole('button', { name: "Not on Foundry's listing" });
    await expect(flasks).toHaveLength(1);
    const flask = flasks[0];
    if (flask === undefined) throw new Error('No flask');
    await expect(rows[4]?.contains(flask)).toBe(true);
    await expect(flask).toHaveAccessibleDescription(/^Not on Foundry's package listing: its author has published it/);
    await userEvent.click(flask);
    await expect(canvas.getByRole('tooltip')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect(rows[5]).toHaveTextContent('Not in the hypothetical');
    await expect(cells(5).slice(1, 3)).toEqual(['1.0.0', 'Remove']);
    await expect(canvas.getByRole('link', { name: /dnd5e.*system\.json/ })).toHaveAttribute(
      'rel',
      'external noreferrer',
    );
    // Every row says why it was chosen, as it opens.
    const whys = canvas.getAllByText('Why it was chosen');
    await expect(whys).toHaveLength(5);
    for (const why of whys) await userEvent.click(why);
    await expect(rows[1]).toHaveTextContent('The hypothetical pins 14.360, so the plan keeps it.');
    await expect(rows[2]).toHaveTextContent('5.2.4 is the newest version the catalogue knows');
    await expect(rows[3]).toHaveTextContent(
      /1\.13\.0, the newest, cannot be had with the rest:\s*Midi QOL 13\.0\.53 needs/,
    );
    await expect(rows[4]).toHaveTextContent('2.0.0, the newest, could be had, but only with older versions');
    await expect(rows[5]).toHaveTextContent('the plan removes it');
    await userEvent.click(canvas.getByRole('button', { name: 'Plan again' }));
    await expect(args.onPlan).toHaveBeenCalled();
    await userEvent.click(canvas.getByRole('button', { name: 'Reset' }));
    await expect(args.onReset).toHaveBeenCalled();
  }} />

<Story
  name="Nothing to change"
  args={{ plan: { ...PLAN, outcome: { kind: 'ready', steps: [], versions: {} } } }}
  play={async ({ canvas }) => {
    await expect(canvas.getByText('Nothing changes: the base is already the best fit.')).toBeVisible();
    await expect(canvas.queryByRole('table')).toBeNull();
  }} />

<Story
  name="No game system"
  args={{
    plan: {
      ...PLAN,
      setup: { ...BASE, system: null },
      outcome: { kind: 'impossible', noSystem: true, explanation: [] },
    },
  }}
  play={async ({ canvas }) => {
    await expect(canvas.getByText(/No game system is chosen/)).toBeVisible();
    await expect(canvas.queryByRole('list')).toBeNull();
  }} />

<Story
  name="No such setup"
  args={{
    plan: {
      ...PLAN,
      outcome: {
        kind: 'impossible',
        noSystem: false,
        explanation: ['Tidy 5e Sheets is only for D&D 5e. (1)', 'Pathfinder 2e 7.4.0 is pinned, so there is no setup.'],
      },
    },
  }}
  play={async ({ canvas }) => {
    await expect(canvas.getByText(/No setup has every package/)).toBeVisible();
    await expect(canvas.getAllByRole('listitem')).toHaveLength(2);
  }} />

<Story
  name="Still reading"
  args={{ plan: { ...PLAN, outcome: { kind: 'pending', packages: ['libWrapper 1.12.0', 'Midi QOL'] } } }}
  play={async ({ canvas }) => {
    await expect(canvas.getByText(/still reading .*: libWrapper 1\.12\.0, Midi QOL\./)).toBeVisible();
  }} />

<Story
  name="Out of date"
  args={{ current: false }}
  play={async ({ canvas }) => {
    await expect(canvas.getByText(/as they were before they changed/)).toBeVisible();
    await expect(canvas.getByRole('table')).toBeVisible();
  }} />

<Story
  name="Changes not saved"
  args={{ unsaved: true }}
  play={async ({ canvas }) => {
    const again = canvas.getByRole('button', { name: 'Plan again' });
    await expect(again).toBeDisabled();
    await expect(again).toHaveAccessibleDescription('Save the hypothetical first: a plan is made of it as it is kept.');
  }} />

<Story
  name="Planning"
  args={{ planning: true }}
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Planning…' })).toBeDisabled();
    await expect(canvas.getByRole('button', { name: 'Reset' })).toBeDisabled();
  }} />

<Story
  name="Read-only"
  args={{ readonly: true }}
  play={async ({ canvas }) => {
    // A lapsed subscriber sees the plan, but makes none.
    await expect(canvas.getByRole('table')).toBeVisible();
    for (const action of ['Plan again', 'Reset', 'Find the best available fit'])
      await expect(canvas.queryByRole('button', { name: action })).toBeNull();
  }} />

<Story
  name="Going back"
  args={{
    plan: {
      ...PLAN,
      outcome: {
        kind: 'ready',
        versions: {},
        steps: [
          {
            key: 'module:lib-wrapper',
            title: 'libWrapper',
            base: '1.12.0',
            planned: '1.11.0',
            why: 'required',
            by: 'Midi QOL',
            manifest: null,
            older: true,
            because: [
              'Midi QOL 12.0.0 is pinned. (1)',
              'Midi QOL 12.0.0 needs libWrapper 1.11.0 or older, so libWrapper 1.12.0 cannot be kept. (1)',
            ],
          },
          {
            key: 'module:beta',
            title: 'Beta',
            base: '2.0.0',
            planned: '1.0.0',
            why: 'newest',
            manifest: null,
            older: true,
            because: [],
          },
        ],
      },
    },
  }}
  play={async ({ canvas }) => {
    // Going back is warned of: above the table, in the row, and beside the version.
    await expect(canvas.getByText(/moves back to an older version than the base has: 2\./)).toBeVisible();
    const row = canvas.getByRole('row', { name: /libWrapper/ });
    await expect(row).toHaveTextContent('Older than in the base');
    await expect(canvas.getAllByRole('button', { name: 'Warning' })[0]).toHaveAccessibleDescription(
      'libWrapper goes back from 1.12.0 in the base to 1.11.0.',
    );
    // Why, opened: the chain from what holds it back.
    const why = canvas.getAllByText('Why it goes back');
    await userEvent.click(why[0] ?? row);
    await expect(canvas.getByText(/needs libWrapper 1\.11\.0 or older/)).toBeVisible();
    // Nothing holds the other back: it goes back for newer versions of the rest.
    await userEvent.click(why[1] ?? row);
    await expect(canvas.getByText(/2\.0\.0 could be kept, but only with older versions/)).toBeVisible();
  }} />
