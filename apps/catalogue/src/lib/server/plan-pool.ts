/**
 * Threads that make plans, off the server's main thread. Resolving can take hundreds of milliseconds, or seconds, all
 * of it the processor's: on the main thread it would hold every other request the server is answering. The server
 * gathers what a plan is made from (`gatherPlan`, which only waits on the database), and a thread makes it
 * (`planFrom`).
 *
 * The pool starts a thread only when a plan is asked for, up to `threads`, and gives each one plan at a time, queueing
 * the rest. A thread that fails, exits or takes too long is ended, its plan failed (`PlanFailed`), and another started
 * for what comes next.
 */
import { planFrom } from './plan.js';

import type { Plan } from '../projects.js';
import type { Logger } from './log.js';
import type { PlanInputs, Planner } from './plan.js';

/** A plan asked of a thread. */
export interface PlanRequest {
  readonly id: number;
  readonly inputs: PlanInputs;
}

/** A thread's answer: the plan, or why it could not make it. */
export type PlanAnswer = { readonly id: number; readonly plan: Plan } | { readonly id: number; readonly error: string };

/** What the pool needs of a thread: what `node:worker_threads`' `Worker` gives. */
export interface PlanThread {
  postMessage(request: PlanRequest): void;
  on(event: 'message', listener: (answer: PlanAnswer) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  on(event: 'exit', listener: (code: number) => void): unknown;
  terminate(): Promise<number>;
}

/** A plan the threads could not make: the request is answered as the server's failure, not a plan. */
export class PlanFailed extends Error {
  override readonly name = 'PlanFailed';
}

/** How the pool is made. */
export interface PlanPoolOptions {
  /** Starts a thread. */
  readonly start: () => PlanThread;
  /** The most threads at once. */
  readonly threads: number;
  /** How long a plan may take before its thread is ended, in milliseconds. */
  readonly timeoutMs: number;
  readonly log: Logger;
}

/** The pool: its planner, and the way to end its threads. */
export interface PlanPool {
  readonly planner: Planner;
  close(): Promise<void>;
}

interface Job {
  readonly id: number;
  readonly inputs: PlanInputs;
  readonly resolve: (plan: Plan) => void;
  readonly reject: (error: PlanFailed) => void;
}

interface Slot {
  readonly thread: PlanThread;
  job: Job | undefined;
  timer: ReturnType<typeof setTimeout> | undefined;
}

/**
 * Makes the pool.
 *
 * @param options - How
 * @returns The pool
 */
export function createPlanPool({ start, threads, timeoutMs, log }: PlanPoolOptions): PlanPool {
  const slots = new Set<Slot>();
  const queue: Job[] = [];
  let nextId = 1;
  let closed = false;

  /** Ends a slot's thread, failing its plan, if any, and goes on with what waits. */
  function drop(slot: Slot, why: string): void {
    if (!slots.delete(slot)) return;
    clearTimeout(slot.timer);
    slot.job?.reject(new PlanFailed(why));
    slot.job = undefined;
    void slot.thread.terminate();
    dispatch();
  }

  function startSlot(): Slot {
    const slot: Slot = { thread: start(), job: undefined, timer: undefined };
    slot.thread.on('message', answer => {
      const { job } = slot;
      // An answer to nothing asked of it now, such as one late past its timeout, is not for anyone.
      if (job?.id !== answer.id) return;
      clearTimeout(slot.timer);
      slot.job = undefined;
      if ('plan' in answer) job.resolve(answer.plan);
      else job.reject(new PlanFailed(answer.error));
      dispatch();
    });
    slot.thread.on('error', error => {
      log.error('A plan thread failed', { error });
      drop(slot, 'The plan thread failed');
    });
    slot.thread.on('exit', () => {
      drop(slot, 'The plan thread exited');
    });
    slots.add(slot);
    return slot;
  }

  /** Gives what waits to threads free, starting them as needed, up to the most. */
  function dispatch(): void {
    for (let job = queue[0]; job !== undefined; job = queue[0]) {
      let slot = [...slots].find(free => free.job === undefined);
      if (slot === undefined) {
        if (slots.size >= threads) return;
        slot = startSlot();
      }
      queue.shift();
      const busy = slot;
      busy.job = job;
      busy.timer = setTimeout(() => {
        log.warn('A plan took too long', { timeoutMs });
        drop(busy, 'The plan took too long');
      }, timeoutMs);
      busy.thread.postMessage({ id: job.id, inputs: job.inputs });
    }
  }

  return {
    planner: inputs =>
      new Promise<Plan>((resolve, reject) => {
        if (closed) {
          reject(new PlanFailed('The plan threads are closed'));
          return;
        }
        queue.push({ id: nextId++, inputs, resolve, reject });
        dispatch();
      }),
    async close() {
      closed = true;
      for (const job of queue.splice(0)) job.reject(new PlanFailed('The plan threads are closed'));
      const ending = [...slots].map(slot => slot.thread.terminate());
      for (const slot of [...slots]) {
        slots.delete(slot);
        clearTimeout(slot.timer);
        slot.job?.reject(new PlanFailed('The plan threads are closed'));
      }
      await Promise.all(ending);
    },
  };
}

/** What a thread answers on: its `parentPort`. */
export interface PlanPort {
  on(event: 'message', listener: (request: PlanRequest) => void): unknown;
  postMessage(answer: PlanAnswer): void;
}

/**
 * Makes, in a plan thread, each plan asked of it, one at a time, and answers with it, or why it could not.
 *
 * @param port - Where it is asked, and answers
 */
export function servePlans(port: PlanPort): void {
  port.on('message', ({ id, inputs }) => {
    try {
      port.postMessage({ id, plan: planFrom(inputs) });
    } catch (error) {
      // As it reads: an error's name and message, such as "TypeError: …".
      port.postMessage({ id, error: String(error) });
    }
  });
}
