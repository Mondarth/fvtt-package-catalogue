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
    await expect(rows[1]).toHaveTextContent(/Foundry VTT\s*Pinned in the hypothetical\s*13\.351\s*14\.360/);
    await expect(rows[2]).toHaveTextContent('The newest that works with the rest');
    await expect(rows[3]).toHaveTextContent(/libWrapper\s*Needed by Midi QOL\s*Not in the base\s*1\.12\.0/);
    await expect(rows[4]).toHaveTextContent('Needed by a module in the plan');
    await expect(rows[5]).toHaveTextContent(/An old module\s*Not in the hypothetical\s*1\.0\.0\s*Remove/);
    await expect(canvas.getByRole('link', { name: /dnd5e.*system\.json/ })).toHaveAttribute(
      'rel',
      'external noreferrer',
    );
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
    await expect(canvas.queryByRole('button')).toBeNull();
  }} />
