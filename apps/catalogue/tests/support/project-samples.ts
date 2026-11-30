/**
 * Sample projects for the project components' stories: a setup of the kind a subscriber keeps, and the catalogue's
 * versions of what it uses.
 */
import type { LookUpVersions, PackageVersions, Plan, ProjectSetup } from '../../src/lib/projects.js';

export const CORE_VERSIONS = ['14.360', '13.351', '13.348', '12.343'];

export const SYSTEMS = [
  { id: 'dnd5e', title: 'Dungeons & Dragons Fifth Edition' },
  { id: 'pf2e', title: 'Pathfinder Second Edition' },
];

const KNOWN: Readonly<Record<string, PackageVersions>> = {
  'system:dnd5e': { title: 'Dungeons & Dragons Fifth Edition', versions: ['5.2.4', '5.1.10', '4.4.4'] },
  'system:pf2e': { title: 'Pathfinder Second Edition', versions: ['7.4.0', '6.12.2'] },
  'module:dice-so-nice': { title: 'Dice So Nice!', versions: ['5.2.1', '5.2.0', '5.1.3'] },
  'module:tidy5e-sheet': {
    title: 'Tidy 5e Sheets',
    versions: ['10.1.0', '10.0.2', '9.4.1'],
    // For D&D 5e alone; its newest, for its newest versions.
    systems: {
      '10.1.0': [{ id: 'dnd5e', minimum: '5.2', maximum: null }],
      '10.0.2': [{ id: 'dnd5e', minimum: null, maximum: null }],
      '9.4.1': [{ id: 'dnd5e', minimum: null, maximum: null }],
    },
    // Its newest published ahead of Foundry's listing.
    unlisted: ['10.1.0'],
  },
};

/** The catalogue's versions of the samples; a package it does not know, it cannot find. */
export const lookUpSample: LookUpVersions = (type, id) => {
  const found = KNOWN[`${type}:${id}`];
  return found === undefined ? Promise.reject(new Error('No such package')) : Promise.resolve(found);
};

export const BASE: ProjectSetup = {
  core: '13.351',
  system: { id: 'dnd5e', version: '5.1.10' },
  modules: [
    { id: 'dice-so-nice', version: '5.2.0' },
    { id: 'tidy5e-sheet', version: '10.0.2' },
  ],
};

/** A hypothetical's plan, as the catalogue makes it: up to Foundry VTT 14, with Midi QOL. */
export const PLAN: Plan = {
  plannedAt: '2026-11-30T12:00:00.000Z',
  base: BASE,
  setup: { ...BASE, core: '14.360', pinned: ['core'], removed: [] },
  outcome: {
    kind: 'ready',
    steps: [
      { key: 'core', title: 'Foundry VTT', base: '13.351', planned: '14.360', why: 'pinned', manifest: null },
      {
        key: 'system:dnd5e',
        title: 'Dungeons & Dragons Fifth Edition',
        base: '5.1.10',
        planned: '5.2.4',
        why: 'newest',
        manifest: 'https://github.com/foundryvtt/dnd5e/releases/download/release-5.2.4/system.json',
      },
      {
        key: 'module:lib-wrapper',
        title: 'libWrapper',
        base: null,
        planned: '1.12.0',
        why: 'required',
        by: 'Midi QOL',
        manifest: 'https://github.com/ruipin/fvtt-lib-wrapper/releases/download/v1.12.0/module.json',
        newer: '1.13.0',
        because: ['Midi QOL 13.0.53 needs libWrapper 1.12.x, so libWrapper 1.13.0 cannot be had.'],
      },
      {
        key: 'module:compat',
        title: 'Compat',
        base: null,
        planned: '1.0.0',
        why: 'required',
        manifest: null,
        newer: '2.0.0',
        because: [],
        unlisted: true,
      },
      { key: 'module:old', title: 'An old module', base: '1.0.0', planned: null, why: 'removed', manifest: null },
    ],
    versions: { core: '14.360', system: '5.2.4', 'module:dice-so-nice': '5.2.1', 'module:tidy5e-sheet': '10.1.0' },
  },
};
