<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent, waitFor } from 'storybook/test';

  import { BASE, CORE_VERSIONS, lookUpSample, SYSTEMS } from '../../../../tests/support/project-samples.js';
  import SetupEditor from './SetupEditor.svelte';

  /**
   * A project's setup, to view or change: the Foundry VTT core version, from its builds; the game system and its
   * version, from those the catalogue knows; and the modules, each at a version, added from the catalogue's list.
   * Read-only, as for someone whose subscription lapsed, it shows the setup without the means to change it.
   */
  const { Story } = defineMeta({
    title: 'Projects/SetupEditor',
    component: SetupEditor,
    tags: ['autodocs'],
    args: {
      setup: BASE,
      coreVersions: CORE_VERSIONS,
      systems: SYSTEMS,
      lookUp: lookUpSample,
      onChange: fn(),
    },
  });
</script>

<Story
  name="A setup"
  play={async ({ canvas, args }) => {
    await expect(canvas.getByRole('combobox', { name: 'Foundry VTT' })).toHaveValue('13.351');
    await expect(canvas.getByRole('combobox', { name: 'Game system' })).toHaveValue('dnd5e');
    // A base's versions are not pinned.
    await expect(canvas.queryByRole('button', { name: /^Pin / })).toBeNull();
    // Each package named by its title, once the catalogue gives it, at a version it offers.
    const system = await canvas.findByRole('combobox', { name: 'Version of Dungeons & Dragons Fifth Edition' });
    await expect(system).toHaveValue('5.1.10');
    await expect(canvas.getByRole('heading', { name: 'Modules (2)' })).toBeVisible();
    const dice = await canvas.findByRole('combobox', { name: 'Version of Dice So Nice!' });
    await expect([...(dice as HTMLSelectElement).options].map(option => option.value)).toEqual([
      '5.2.1',
      '5.2.0',
      '5.1.3',
    ]);
    // Each change is given back whole.
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: 'Foundry VTT' }), '14.360');
    await expect(args.onChange).toHaveBeenLastCalledWith({ ...BASE, core: '14.360' });
    await userEvent.selectOptions(system, '5.2.4');
    await expect(args.onChange).toHaveBeenLastCalledWith({ ...BASE, system: { id: 'dnd5e', version: '5.2.4' } });
    await userEvent.selectOptions(dice, '5.2.1');
    await expect(args.onChange).toHaveBeenLastCalledWith({
      ...BASE,
      modules: [
        { id: 'dice-so-nice', version: '5.2.1' },
        { id: 'tidy5e-sheet', version: '10.0.2' },
      ],
    });
    await userEvent.click(canvas.getByRole('button', { name: 'Remove Tidy 5e Sheets' }));
    await expect(args.onChange).toHaveBeenLastCalledWith({
      ...BASE,
      modules: [{ id: 'dice-so-nice', version: '5.2.0' }],
    });
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: 'Foundry VTT' }), '');
    await expect(args.onChange).toHaveBeenLastCalledWith({ ...BASE, core: null });
  }} />

<Story
  name="Nothing chosen yet"
  args={{ setup: { core: null, system: null, modules: [] } }}
  play={async ({ canvas, args }) => {
    await expect(canvas.getByRole('combobox', { name: 'Foundry VTT' })).toHaveValue('');
    await expect(canvas.getByText(/None yet: add them from the catalogue/)).toBeVisible();
    // A game system chosen by its ID is taken at its newest version.
    const system = canvas.getByRole('combobox', { name: 'Game system' });
    await userEvent.type(system, 'pf2e');
    system.blur();
    await waitFor(() =>
      expect(args.onChange).toHaveBeenLastCalledWith({
        core: null,
        system: { id: 'pf2e', version: '7.4.0' },
        modules: [],
      }),
    );
    // One the catalogue does not know is not taken.
    (args.onChange as unknown as ReturnType<typeof fn>).mockClear();
    await userEvent.clear(system);
    await userEvent.type(system, 'homebrew');
    system.blur();
    await new Promise(resolve => setTimeout(resolve, 100));
    await expect(args.onChange).not.toHaveBeenCalled();
  }} />

<Story
  name="Changing or clearing the game system"
  play={async ({ canvas, args }) => {
    const system = canvas.getByRole('combobox', { name: 'Game system' });
    // Unchanged, nothing is given back; cleared, there is none.
    system.dispatchEvent(new Event('change', { bubbles: true }));
    await expect(args.onChange).not.toHaveBeenCalled();
    await userEvent.clear(system);
    system.blur();
    await waitFor(() => expect(args.onChange).toHaveBeenLastCalledWith({ ...BASE, system: null }));
  }} />

<Story
  name="Read-only"
  args={{ readonly: true, setup: { ...BASE, modules: [] } }}
  play={async ({ canvas }) => {
    // Shown, but not to be changed.
    await expect(canvas.getByRole('combobox', { name: 'Foundry VTT' })).toBeDisabled();
    await expect(canvas.getByRole('combobox', { name: 'Game system' })).toHaveAttribute('readonly');
    await expect(await canvas.findByRole('combobox', { name: /^Version of Dungeons/ })).toBeDisabled();
    await expect(canvas.getByText('None.')).toBeVisible();
    await expect(canvas.queryByRole('button')).toBeNull();
  }} />

<Story
  name="Unknown to the catalogue"
  args={{
    setup: {
      core: '9.280',
      system: { id: 'homebrew', version: '0.1' },
      modules: [{ id: 'lost-module', version: '1.0.0' }],
    },
  }}
  play={async ({ canvas }) => {
    // What the catalogue does not know is named by its ID, at the version chosen; a build it lists no more, so too.
    await expect(canvas.getByRole('combobox', { name: 'Foundry VTT' })).toHaveValue('9.280');
    await expect(await canvas.findByRole('combobox', { name: 'Version of homebrew' })).toHaveValue('0.1');
    await expect(canvas.getByRole('combobox', { name: 'Version of lost-module' })).toHaveValue('1.0.0');
  }} />

<Story
  name="Taken in as needed"
  args={{ required: ['tidy5e-sheet'] }}
  play={async ({ canvas }) => {
    // A module just taken in, as one added needed it, is shown apart, and said to be.
    const tidy = (await canvas.findByRole('combobox', { name: 'Version of Tidy 5e Sheets' })).closest('li');
    const dice = canvas.getByRole('combobox', { name: 'Version of Dice So Nice!' }).closest('li');
    await expect(tidy).toHaveTextContent('(added as needed)');
    await expect(dice).not.toHaveTextContent('(added as needed)');
    await expect(getComputedStyle(tidy ?? document.body).backgroundColor).not.toBe(
      getComputedStyle(dice ?? document.body).backgroundColor,
    );
  }} />

<Story
  name="Pinned, in a hypothetical"
  args={{ pinnable: true, setup: { ...BASE, pinned: ['module:tidy5e-sheet'] } }}
  play={async ({ canvas, args }) => {
    // Each version has its pin; one pinned shows pressed.
    const core = canvas.getByRole('button', { name: 'Pin Foundry VTT' });
    await expect(core).toHaveAttribute('aria-pressed', 'false');
    const tidy = await canvas.findByRole('button', { name: 'Pin Tidy 5e Sheets' });
    await expect(tidy).toHaveAttribute('aria-pressed', 'true');
    await expect(await canvas.findByRole('button', { name: 'Pin Dungeons & Dragons Fifth Edition' })).toBeVisible();
    // Pressed, it pins; again, it unpins.
    await userEvent.click(core);
    await expect(args.onChange).toHaveBeenLastCalledWith({ ...BASE, pinned: ['module:tidy5e-sheet', 'core'] });
    await userEvent.click(tidy);
    await expect(args.onChange).toHaveBeenLastCalledWith({ ...BASE, pinned: [] });
    // A version changed is pinned: unpinned, it would follow the base's.
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: 'Foundry VTT' }), '14.360');
    await expect(args.onChange).toHaveBeenLastCalledWith({
      ...BASE,
      core: '14.360',
      pinned: ['module:tidy5e-sheet', 'core'],
    });
    // A module removed takes its pin with it, and is kept removed, though the base has it.
    await userEvent.click(canvas.getByRole('button', { name: 'Remove Tidy 5e Sheets' }));
    await expect(args.onChange).toHaveBeenLastCalledWith({
      ...BASE,
      modules: [{ id: 'dice-so-nice', version: '5.2.0' }],
      pinned: [],
      removed: ['tidy5e-sheet'],
    });
  }} />

<Story
  name="Pinned, read-only"
  args={{ pinnable: true, readonly: true, setup: { ...BASE, pinned: ['core'] } }}
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Pin Foundry VTT' })).toBeDisabled();
    await expect(canvas.getByRole('button', { name: 'Pin Foundry VTT' })).toHaveAttribute('aria-pressed', 'true');
  }} />

<Story
  name="Not made for the game system"
  args={{ setup: { ...BASE, system: { id: 'pf2e', version: '7.4.0' } } }}
  play={async ({ canvas }) => {
    // Tidy 5e Sheets is for D&D 5e alone: it is warned of; Dice So Nice!, for any, is not.
    const warning = await canvas.findByRole('button', { name: 'Warning' });
    await expect(warning).toHaveAccessibleDescription(
      'Tidy 5e Sheets 10.0.2 is not made for Pathfinder Second Edition 7.4.0, so no plan could include it.',
    );
    await expect(warning.closest('li')).toHaveTextContent('Tidy 5e Sheets');
    await expect(canvas.getAllByRole('button', { name: 'Warning' })).toHaveLength(1);
  }} />

<Story
  name="Not made for the system's version"
  args={{ setup: { ...BASE, modules: [{ id: 'tidy5e-sheet', version: '10.1.0' }] } }}
  play={async ({ canvas }) => {
    // Its newest is for D&D 5e from 5.2: not 5.1.10, so no plan takes it.
    await expect(await canvas.findByRole('button', { name: 'Warning' })).toHaveAccessibleDescription(
      'Tidy 5e Sheets 10.1.0 is made for other versions of Dungeons & Dragons Fifth Edition than 5.1.10, so no plan takes it: pinned, there is no plan; otherwise the plan takes a version made for 5.1.10, if there is one.',
    );
  }} />

<Story
  name="Modules without a game system"
  args={{ setup: { ...BASE, system: null } }}
  play={async ({ canvas }) => {
    // A world has a game system: the game system is warned of, not the modules.
    const warning = canvas.getByRole('button', { name: 'Warning' });
    await expect(warning).toHaveAccessibleDescription(
      'No game system is chosen. A Foundry VTT world has a game system, so a setup with modules needs one before it can be planned.',
    );
    await expect(warning.closest('li')).toBeNull();
  }} />

<Story
  name="Changed by a plan"
  args={{
    pinnable: true,
    setup: { ...BASE, system: { id: 'dnd5e', version: '5.2.4' }, pinned: ['core'] },
    planned: ['system'],
  }}
  play={async ({ canvas }) => {
    // What the plan changes from the base, of what is not pinned, stands apart, and is said to.
    const system = canvas.getByRole('combobox', { name: 'Version of Dungeons & Dragons Fifth Edition' });
    await expect(system).toHaveAccessibleDescription('changed by the plan');
    const core = canvas.getByRole('combobox', { name: 'Foundry VTT' });
    await expect(core).not.toHaveAccessibleDescription('changed by the plan');
    await expect(getComputedStyle(system).color).not.toBe(getComputedStyle(core).color);
  }} />

<Story
  name="Not on Foundry's listing"
  args={{
    setup: {
      ...BASE,
      modules: [
        { id: 'tidy5e-sheet', version: '10.1.0' },
        { id: 'dice-so-nice', version: '5.2.0' },
      ],
    },
  }}
  play={async ({ canvas }) => {
    // A module at a version published ahead of Foundry's listing carries a flask, right of its ID, saying so.
    const tidy = (await canvas.findByRole('combobox', { name: 'Version of Tidy 5e Sheets' })).closest('li');
    const flask = await canvas.findByRole('button', { name: "Not on Foundry's listing" });
    await expect(tidy?.contains(flask)).toBe(true);
    // Right of its ID.
    await expect(flask.parentElement?.previousElementSibling).toHaveTextContent('tidy5e-sheet');
    await expect(flask).toHaveAccessibleDescription(/^Not on Foundry's package listing/);
    // The other, listed, carries none.
    await expect(canvas.getAllByRole('button', { name: "Not on Foundry's listing" })).toHaveLength(1);
  }} />
