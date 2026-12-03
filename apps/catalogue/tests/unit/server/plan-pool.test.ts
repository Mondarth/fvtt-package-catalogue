import { EventEmitter } from 'node:events';
import { MessageChannel } from 'node:worker_threads';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPlanPool, PlanFailed, servePlans } from '../../../src/lib/server/plan-pool.js';
import { memoryLogger } from '../support/logger.js';

import type { PlanAnswer, PlanRequest, PlanThread } from '../../../src/lib/server/plan-pool.js';
import type { PlanInputs } from '../../../src/lib/server/plan.js';
import type { Plan } from '../../../src/lib/projects.js';

const BASE = { core: '13.351', system: { id: 'dnd5e', version: '5.1.10' }, modules: [] };

/** What a plan is made from: here, a universe of D&D 5e alone. */
const inputs = (plannedAt = '2026-12-03T09:00:00.000Z'): PlanInputs => ({
  plannedAt,
  base: BASE,
  setup: BASE,
  universe: {
    core: [{ version: '13.351', generation: 13, channel: 'stable' }],
    releases: [
      {
        package: { type: 'system', id: 'dnd5e' },
        version: '5.1.10',
        compatibility: { minimum: '13' },
        relationships: { requires: [], systems: [], conflicts: [], recommends: [] },
        protected: false,
        origin: 'https://example.com/system.json',
        detail: 'loaded',
      },
    ],
  },
  titles: { 'system:dnd5e': 'D&D 5e' },
});

/** A plan, as a thread answers. */
const plan = (plannedAt: string): Plan => ({
  plannedAt,
  base: BASE,
  setup: BASE,
  outcome: { kind: 'ready', steps: [], versions: {} },
});

/** A thread the test answers for: what it was asked, and ways to answer, fail or exit. */
class FakeThread extends EventEmitter implements PlanThread {
  readonly asked: PlanRequest[] = [];
  terminated = false;
  postMessage(request: PlanRequest): void {
    this.asked.push(request);
  }
  answer(answer: PlanAnswer): void {
    this.emit('message', answer);
  }
  terminate(): Promise<number> {
    this.terminated = true;
    return Promise.resolve(1);
  }
}

function setUp(options: { threads?: number; timeoutMs?: number } = {}) {
  const threads: FakeThread[] = [];
  const log = memoryLogger();
  const pool = createPlanPool({
    start: () => {
      const thread = new FakeThread();
      threads.push(thread);
      return thread;
    },
    threads: options.threads ?? 1,
    timeoutMs: options.timeoutMs ?? 60_000,
    log,
  });
  return { pool, threads, log };
}

/** The thread started `index`th, which the test expects there is. */
function nth(threads: readonly FakeThread[], index: number): FakeThread {
  const thread = threads[index];
  if (thread === undefined) throw new Error(`No thread ${String(index)}`);
  return thread;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('the plan pool', () => {
  it('starts a thread only when asked, and gives each plan the answer to it', async () => {
    const { pool, threads } = setUp({ threads: 2 });
    expect(threads).toHaveLength(0);
    const first = pool.planner(inputs('2026-12-03T09:00:00.000Z'));
    const second = pool.planner(inputs('2026-12-03T10:00:00.000Z'));
    expect(threads).toHaveLength(2);
    const [a, b] = threads as [FakeThread, FakeThread];
    // Answered out of order, each reaches its own.
    b.answer({ id: b.asked[0]?.id ?? -1, plan: plan('2026-12-03T10:00:00.000Z') });
    a.answer({ id: a.asked[0]?.id ?? -1, plan: plan('2026-12-03T09:00:00.000Z') });
    expect((await first).plannedAt).toBe('2026-12-03T09:00:00.000Z');
    expect((await second).plannedAt).toBe('2026-12-03T10:00:00.000Z');
    // The inputs went as they were.
    expect(a.asked[0]?.inputs).toEqual(inputs('2026-12-03T09:00:00.000Z'));
  });

  it('queues what its threads are busy for, in order, on the thread that comes free', async () => {
    const { pool, threads } = setUp({ threads: 1 });
    const first = pool.planner(inputs('2026-12-03T09:00:00.000Z'));
    const second = pool.planner(inputs('2026-12-03T10:00:00.000Z'));
    const [thread] = threads as [FakeThread];
    expect(thread.asked).toHaveLength(1);
    thread.answer({ id: thread.asked[0]?.id ?? -1, plan: plan('2026-12-03T09:00:00.000Z') });
    await first;
    expect(threads).toHaveLength(1);
    expect(thread.asked).toHaveLength(2);
    thread.answer({ id: thread.asked[1]?.id ?? -1, plan: plan('2026-12-03T10:00:00.000Z') });
    expect((await second).plannedAt).toBe('2026-12-03T10:00:00.000Z');
  });

  it('fails a plan the thread could not make, and goes on with the thread', async () => {
    const { pool, threads } = setUp();
    const failing = pool.planner(inputs());
    const [thread] = threads as [FakeThread];
    thread.answer({ id: thread.asked[0]?.id ?? -1, error: 'The resolver broke' });
    await expect(failing).rejects.toThrow(new PlanFailed('The resolver broke'));
    const next = pool.planner(inputs());
    thread.answer({ id: thread.asked[1]?.id ?? -1, plan: plan('2026-12-03T09:00:00.000Z') });
    await expect(next).resolves.toMatchObject({ outcome: { kind: 'ready' } });
    expect(threads).toHaveLength(1);
    // An answer to nothing it asked is ignored.
    thread.answer({ id: 999, plan: plan('2026-12-03T09:00:00.000Z') });
  });

  it('fails the plan of a thread that dies, logging why, and starts another for the next', async () => {
    const { pool, threads, log } = setUp();
    const dying = pool.planner(inputs());
    const [first] = threads as [FakeThread];
    first.emit('error', new Error('Out of memory'));
    await expect(dying).rejects.toBeInstanceOf(PlanFailed);
    expect(first.terminated).toBe(true);
    expect(log.lines).toEqual([expect.objectContaining({ level: 'error', message: 'A plan thread failed' })]);
    // It exits, as a thread that failed does: nothing more to fail.
    first.emit('exit', 1);
    const next = pool.planner(inputs());
    expect(threads).toHaveLength(2);
    const second = nth(threads, 1);
    second.answer({ id: second.asked[0]?.id ?? -1, plan: plan('2026-12-03T09:00:00.000Z') });
    await expect(next).resolves.toBeDefined();
    // One that exits idle is let go, and replaced when needed.
    second.emit('exit', 0);
    pool.planner(inputs()).catch(() => undefined);
    expect(threads).toHaveLength(3);
  });

  it('gives up on a plan that takes too long, ending its thread', async () => {
    vi.useFakeTimers();
    const { pool, threads, log } = setUp({ timeoutMs: 30_000 });
    const slow = pool.planner(inputs());
    const queued = pool.planner(inputs());
    const [first] = threads as [FakeThread];
    vi.advanceTimersByTime(30_000);
    await expect(slow).rejects.toThrow(new PlanFailed('The plan took too long'));
    expect(first.terminated).toBe(true);
    expect(log.lines).toEqual([expect.objectContaining({ level: 'warn', message: 'A plan took too long' })]);
    // What waited goes to a new thread; the old one's late answer is not taken for it.
    expect(threads).toHaveLength(2);
    const second = nth(threads, 1);
    first.answer({ id: first.asked[0]?.id ?? -1, plan: plan('2026-12-03T09:00:00.000Z') });
    second.answer({ id: second.asked[0]?.id ?? -1, plan: plan('2026-12-03T10:00:00.000Z') });
    expect((await queued).plannedAt).toBe('2026-12-03T10:00:00.000Z');
  });

  it('closes: its threads ended, and what is asked of it, or was waiting, failed', async () => {
    const { pool, threads } = setUp({ threads: 1 });
    const running = pool.planner(inputs());
    const waiting = pool.planner(inputs());
    await pool.close();
    await expect(running).rejects.toBeInstanceOf(PlanFailed);
    await expect(waiting).rejects.toBeInstanceOf(PlanFailed);
    expect(threads[0]?.terminated).toBe(true);
    await expect(pool.planner(inputs())).rejects.toThrow(new PlanFailed('The plan threads are closed'));
  });
});

describe('a plan thread', () => {
  it('makes each plan it is asked for, and says why one fails', async () => {
    const { port1, port2 } = new MessageChannel();
    servePlans(port2);
    const answers: PlanAnswer[] = [];
    const answered = new Promise<void>(resolve => {
      port1.on('message', (answer: PlanAnswer) => {
        answers.push(answer);
        if (answers.length === 2) resolve();
      });
    });
    port1.postMessage({ id: 1, inputs: inputs() } satisfies PlanRequest);
    // A universe that is not one.
    port1.postMessage({ id: 2, inputs: { ...inputs(), universe: null } });
    await answered;
    port1.close();
    expect(answers[0]).toMatchObject({ id: 1, plan: { outcome: { kind: 'ready' } } });
    expect(answers[1]?.id).toBe(2);
    expect(answers[1] !== undefined && 'error' in answers[1] && answers[1].error !== '').toBe(true);
  });
});
