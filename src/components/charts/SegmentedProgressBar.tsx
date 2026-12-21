import { useEffect, useState } from 'react';

interface SegmentedProgressBarProps {
  percent: number;
  segments?: number;
  level?: 'safe' | 'warning' | 'exceeded';
  ariaLabel: string;
}

export function SegmentedProgressBar({
  percent,
  segments = 28,
  level = 'safe',
  ariaLabel,
}: SegmentedProgressBarProps) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setReady(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const clamped = Math.max(0, Math.min(100, percent));
  const filledCount = ready ? Math.round((clamped / 100) * segments) : 0;

  const activeBackground =
    level === 'exceeded'
      ? '#ff6b61'
      : level === 'warning'
        ? '#e59b37'
        : '#8538fd';

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="flex items-center gap-[3px] w-full h-7"
    >
      {Array.from({ length: segments }, (_, index) => {
        const active = index < filledCount;
        return (
          <span
            key={index}
            className="flex-1 h-full rounded-[3px] transition-[opacity,background-color,transform] duration-260 ease-[var(--ease-taksa)]"
            style={{
              backgroundColor: active ? activeBackground : 'var(--taksa-tick-inactive)',
              transform: active ? 'scaleY(1)' : 'scaleY(0.84)',
              transitionDelay: active ? `${index * 12}ms` : '0ms',
            }}
          />
        );
      })}
    </div>
  );
}
