import { render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';

import PlanPanel from '../../../src/lib/components/projects/PlanPanel.svelte';
import { PLAN } from '../../support/project-samples.js';
import { messagesOf } from '../support/messages.js';

import type { Plan } from '../../../src/lib/projects.js';

const en = messagesOf('en');

/** The panel of a plan. */
const panel = (plan: Plan | null, current = true) =>
  render(PlanPanel, { plan, current, onPlan: vi.fn(), onReset: vi.fn() });

describe('a hypothetical’s plan, as its panel shows it', () => {
  it('is each change, with why, its versions, and what installs it', () => {
    panel(PLAN);
    expect(screen.getAllByRole('row')).toHaveLength(6);
    expect(screen.getByText(en.plan_why_required.replace('{by}', 'Midi QOL'))).toBeInTheDocument();
    expect(screen.getByText(en.plan_why_required_any)).toBeInTheDocument();
    expect(screen.getByText(en.plan_why_removed)).toBeInTheDocument();
    expect(screen.getAllByText(en.plan_not_in_base)).toHaveLength(2);
    expect(screen.getByText(en.plan_remove)).toBeInTheDocument();
    // Why each was chosen.
    expect(screen.getAllByText(en.plan_chosen_why)).toHaveLength(5);
    expect(screen.getByText(en.plan_reason_pinned.replace('{version}', '14.360'))).toBeInTheDocument();
    expect(screen.getByText(en.plan_reason_newest.replace('{version}', '5.2.4'))).toBeInTheDocument();
    expect(screen.getByText(en.plan_reason_not_newer.replace('{newer}', '1.13.0'))).toBeInTheDocument();
    expect(screen.getByText(en.plan_reason_newer_preferred.replace('{newer}', '2.0.0'))).toBeInTheDocument();
    expect(screen.getByText(en.plan_reason_removed)).toBeInTheDocument();
    // One not on Foundry's listing, marked.
    expect(screen.getByText(en.plan_unlisted)).toBeInTheDocument();
  });

  it('warns of a version older than the base’s', () => {
    const step = {
      key: 'module:x',
      title: 'X',
      base: '2.0.0',
      planned: '1.0.0',
      why: 'newest' as const,
      manifest: null,
    };
    panel({
      ...PLAN,
      outcome: {
        kind: 'ready',
        versions: {},
        steps: [
          { ...step, older: true, because: ['Y is pinned.'] },
          { ...step, key: 'module:z', older: true },
        ],
      },
    });
    expect(screen.getByText('Y is pinned.')).toBeInTheDocument();
    expect(screen.getByText(en.plan_older_preferred.replace('{base}', '2.0.0'))).toBeInTheDocument();
    expect(screen.getAllByText(en.plan_why_older)).toHaveLength(2);
    expect(
      screen.getAllByText(
        en.plan_older_callout.replace('{title}', 'X').replace('{base}', '2.0.0').replace('{planned}', '1.0.0'),
      ),
    ).toHaveLength(2);
  });

  it('is none, nothing to change, no setup, or waiting, as the plan is', () => {
    const { unmount } = panel(null);
    expect(screen.getByRole('button', { name: en.plan_find })).toBeInTheDocument();
    unmount();
    panel({ ...PLAN, outcome: { kind: 'ready', steps: [], versions: {} } }, false).unmount();
    panel({ ...PLAN, outcome: { kind: 'impossible', noSystem: true, explanation: [] } }).unmount();
    panel({ ...PLAN, outcome: { kind: 'impossible', noSystem: false, explanation: ['Why.'] } });
    expect(screen.getByText('Why.')).toBeInTheDocument();
    panel({ ...PLAN, outcome: { kind: 'pending', packages: ['libWrapper'] } });
    expect(screen.getByText(/libWrapper/)).toBeInTheDocument();
  });
});
