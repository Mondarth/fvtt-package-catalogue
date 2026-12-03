import { describe, expect, it } from 'vitest';

import { createHandleError } from '../../../../src/lib/server/http/errors.js';
import { memoryLogger } from '../../support/logger.js';

import type { RequestEvent } from '@sveltejs/kit';

const eventWith = (locals: Partial<App.Locals>) =>
  ({ url: new URL('http://catalogue.test/admin/packages'), locals }) as unknown as RequestEvent;

describe('the error hook', () => {
  it("logs what is unexpected in the request's own log, and not what the website means", () => {
    const app = memoryLogger();
    const request = memoryLogger();
    const handleError = createHandleError(app);
    const error = new Error('Broken');
    void handleError({
      kind: 'unknown',
      error,
      event: eventWith({ log: request }),
    });
    void handleError({
      kind: 'framework',
      error: { status: 404, message: 'Not Found' },
      event: eventWith({ log: request }),
    });
    expect(request.lines).toEqual([
      expect.objectContaining({ level: 'error', message: 'Unexpected error', path: '/admin/packages' }),
    ]);
    expect(app.lines).toEqual([]);
  });

  // Regression: an error SvelteKit met loading a route, before any hook gave the request its log, broke the hook.
  it('logs in the application’s log what fails before the request has its own', () => {
    const app = memoryLogger();
    void createHandleError(app)({
      kind: 'unknown',
      error: new Error('Invalid export'),
      event: eventWith({}),
    });
    expect(app.lines).toEqual([
      expect.objectContaining({ level: 'error', message: 'Unexpected error', path: '/admin/packages' }),
    ]);
  });
});
