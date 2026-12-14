import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { refreshSession } from '../src/lib/session.tsx';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

async function run(statuses: number[]) {
  const calls: unknown[][] = [];
  const pending = refreshSession(async (...args) => {
    calls.push(args);
    return new Response(null, { status: statuses[Math.min(calls.length, statuses.length) - 1]! });
  });
  await vi.runAllTimersAsync();
  return { calls, status: (await pending).status };
}

it('keeps trying while the winning cookie has not arrived yet', async () => {
  const { calls, status } = await run([409, 409, 200]);
  expect(status).toBe(200);
  expect(calls).toHaveLength(3);
  for (const call of calls) {
    expect(call).toEqual(['/api/auth/refresh', { method: 'POST', credentials: 'same-origin' }]);
  }
});

it('gives up after a bounded number of conflicts', async () => {
  const { calls, status } = await run([409]);
  expect(status).toBe(409);
  expect(calls).toHaveLength(4);
});

it('does not retry an ended session', async () => {
  const { calls, status } = await run([401]);
  expect(status).toBe(401);
  expect(calls).toHaveLength(1);
});
