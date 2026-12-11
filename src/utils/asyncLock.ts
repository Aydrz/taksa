export interface ActionLockResult<T> {
  skipped: boolean;
  value?: T;
}

export interface ActionLock {
  isLocked: () => boolean;
  run: <T>(task: () => Promise<T>, minDurationMs?: number) => Promise<ActionLockResult<T>>;
}

export interface KeyedActionLock {
  isLocked: (key: string) => boolean;
  run: <T>(key: string, task: () => Promise<T>, minDurationMs?: number) => Promise<ActionLockResult<T>>;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Synchronous in-flight mutex to eliminate double-click duplicate writes.
 * Checks and sets its lock flag before the first await so rapid clicks
 * within the same event-loop frame cannot re-enter the handler.
 */
export function createActionLock(): ActionLock {
  let locked = false;

  return {
    isLocked: () => locked,
    async run<T>(task: () => Promise<T>, minDurationMs = 0): Promise<ActionLockResult<T>> {
      if (locked) {
        return { skipped: true };
      }
      locked = true;
      const startedAt = Date.now();
      try {
        const value = await task();
        if (minDurationMs > 0) {
          const elapsed = Date.now() - startedAt;
          if (elapsed < minDurationMs) {
            await waitMs(minDurationMs - elapsed);
          }
        }
        return { skipped: false, value };
      } finally {
        locked = false;
      }
    },
  };
}

/**
 * Per-item synchronous mutex for list actions (e.g. confirm reminder,
 * archive wallet, delete budget, toggle recurring rule).
 */
export function createKeyedActionLock(): KeyedActionLock {
  const activeKeys = new Set<string>();

  return {
    isLocked: (key: string) => activeKeys.has(key),
    async run<T>(
      key: string,
      task: () => Promise<T>,
      minDurationMs = 0,
    ): Promise<ActionLockResult<T>> {
      if (activeKeys.has(key)) {
        return { skipped: true };
      }
      activeKeys.add(key);
      const startedAt = Date.now();
      try {
        const value = await task();
        if (minDurationMs > 0) {
          const elapsed = Date.now() - startedAt;
          if (elapsed < minDurationMs) {
            await waitMs(minDurationMs - elapsed);
          }
        }
        return { skipped: false, value };
      } finally {
        activeKeys.delete(key);
      }
    },
  };
}
