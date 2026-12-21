import { useEffect, useRef, useState } from 'react';
import { formatMoney } from '../../utils/format';
import { interpolateInteger } from '../../utils/motionMath';

interface AnimatedMoneyProps {
  value: number;
  currency: string;
  masked?: boolean;
  signed?: boolean;
  compact?: boolean;
  durationMs?: number;
  className?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smoothly rolls monetary figures between updates using ease-out cubic rAF interpolation.
 * Renders immediately on initial mount, when masked, or under prefers-reduced-motion.
 */
export function AnimatedMoney({
  value,
  currency,
  masked = false,
  signed = false,
  compact = false,
  durationMs = 420,
  className = '',
}: AnimatedMoneyProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    const startVal = currentRef.current;
    if (startVal === value || masked || prefersReducedMotion()) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const startedAt = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / durationMs);
      const next = interpolateInteger(startVal, value, progress);
      currentRef.current = next;
      setDisplayValue(next);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        currentRef.current = value;
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [durationMs, masked, value]);

  return (
    <span className={`taksa-num ${className}`.trim()}>
      {formatMoney(displayValue, currency, { masked, signed, compact })}
    </span>
  );
}
