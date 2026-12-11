import { describe, expect, it } from 'vitest';
import { createActionLock, createKeyedActionLock } from '../../src/utils/asyncLock';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('createActionLock (double-click mutex)', () => {
  it('executes concurrent rapid clicks exactly once and skips overlaps', async () => {
    const lock = createActionLock();
    let executions = 0;

    const task = async () => {
      executions += 1;
      await delay(35);
      return 'saved';
    };

    const [r1, r2, r3] = await Promise.all([lock.run(task), lock.run(task), lock.run(task)]);

    expect(executions).toBe(1);
    expect(r1).toEqual({ skipped: false, value: 'saved' });
    expect(r2).toEqual({ skipped: true });
    expect(r3).toEqual({ skipped: true });
    expect(lock.isLocked()).toBe(false);
  });

  it('releases the lock when the task throws so the user can retry', async () => {
    const lock = createActionLock();
    let attempt = 0;

    await expect(
      lock.run(async () => {
        attempt += 1;
        throw new Error('Validation failed');
      }),
    ).rejects.toThrow('Validation failed');

    expect(lock.isLocked()).toBe(false);

    const retry = await lock.run(async () => {
      attempt += 1;
      return 'ok';
    });
    expect(attempt).toBe(2);
    expect(retry).toEqual({ skipped: false, value: 'ok' });
  });

  it('respects minimum feedback duration on successful completion', async () => {
    const lock = createActionLock();
    const start = Date.now();
    await lock.run(async () => 'done', 60);
    const elapsed = Date.now() - start;
    expect(elapsed).toBeGreaterThanOrEqual(50);
  });
});

describe('createKeyedActionLock (row-level mutex)', () => {
  it('blocks duplicate calls for the same key while allowing independent keys concurrently', async () => {
    const lock = createKeyedActionLock();
    const counts = new Map<string, number>();

    const runFor = (key: string) =>
      lock.run(key, async () => {
        counts.set(key, (counts.get(key) ?? 0) + 1);
        await delay(30);
        return key;
      });

    const [a1, a2, b1] = await Promise.all([runFor('row-a'), runFor('row-a'), runFor('row-b')]);

    expect(counts.get('row-a')).toBe(1);
    expect(counts.get('row-b')).toBe(1);
    expect(a1.skipped).toBe(false);
    expect(a2.skipped).toBe(true);
    expect(b1.skipped).toBe(false);
    expect(lock.isLocked('row-a')).toBe(false);
    expect(lock.isLocked('row-b')).toBe(false);
  });
});
