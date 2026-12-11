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
  const clamped = Math.max(0, Math.min(100, percent));
  const filledCount = Math.round((clamped / 100) * segments);

  const activeBackground =
    level === 'exceeded'
      ? 'linear-gradient(180deg, #ff9b94 0%, #ff6b61 100%)'
      : level === 'warning'
        ? 'linear-gradient(180deg, #f7c772 0%, #e59b37 100%)'
        : 'linear-gradient(180deg, #ba8fff 0%, #8538fd 55%, #691de8 100%)';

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
            className="flex-1 h-full rounded-[3px] transition-[opacity,background-color,transform] duration-300 ease-[var(--ease-taksa)]"
            style={{
              background: active ? activeBackground : 'var(--taksa-tick-inactive)',
              transitionDelay: active ? `${index * 12}ms` : '0ms',
              boxShadow:
                active && level === 'safe'
                  ? '0 0 8px rgba(133, 56, 253, 0.28)'
                  : undefined,
            }}
          />
        );
      })}
    </div>
  );
}
