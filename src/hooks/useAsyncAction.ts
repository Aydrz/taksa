import { useCallback, useEffect, useRef, useState } from 'react';
import { createActionLock, createKeyedActionLock } from '../utils/asyncLock';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface AsyncActionOptions {
  /** Minimum loading feedback duration in ms so local IndexedDB writes feel intentional and clear. */
  minDurationMs?: number;
}

/**
 * Guards an async form submission or action against double clicks,
 * providing synchronous re-entry locking plus reactive loading state.
 */
export function useAsyncAction(options: AsyncActionOptions = {}) {
  const { minDurationMs = 320 } = options;
  const lockRef = useRef(createActionLock());
  const mountedRef = useRef(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = useCallback(
    async <T,>(task: () => Promise<T>): Promise<T | undefined> => {
      if (lockRef.current.isLocked()) {
        return undefined;
      }
      setBusy(true);
      const effectiveDelay = prefersReducedMotion() ? 0 : minDurationMs;
      try {
        const result = await lockRef.current.run(task, effectiveDelay);
        return result.value;
      } finally {
        if (mountedRef.current) {
          setBusy(false);
        }
      }
    },
    [minDurationMs],
  );

  return { busy, run };
}

/**
 * Per-key double-click guard for row-level actions (e.g. list delete, toggle, or confirm buttons).
 */
export function useKeyedAsyncAction(options: AsyncActionOptions = {}) {
  const { minDurationMs = 180 } = options;
  const lockRef = useRef(createKeyedActionLock());
  const mountedRef = useRef(true);
  const [busyKeys, setBusyKeys] = useState<string[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const isBusy = useCallback((key: string) => busyKeys.includes(key), [busyKeys]);

  const run = useCallback(
    async <T,>(key: string, task: () => Promise<T>): Promise<T | undefined> => {
      if (lockRef.current.isLocked(key)) {
        return undefined;
      }
      setBusyKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
      const effectiveDelay = prefersReducedMotion() ? 0 : minDurationMs;
      try {
        const result = await lockRef.current.run(key, task, effectiveDelay);
        return result.value;
      } finally {
        if (mountedRef.current) {
          setBusyKeys((prev) => prev.filter((item) => item !== key));
        }
      }
    },
    [minDurationMs],
  );

  return {
    isBusy,
    hasAnyBusy: busyKeys.length > 0,
    run,
  };
}
