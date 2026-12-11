interface RadialArcGaugeProps {
  percent: number;
  label: string;
  sublabel: string;
  level?: 'safe' | 'warning' | 'exceeded';
  segments?: number;
}

export function RadialArcGauge({
  percent,
  label,
  sublabel,
  level = 'safe',
  segments = 19,
}: RadialArcGaugeProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const activeCount = Math.round((clamped / 100) * segments);
  const activeColor =
    level === 'exceeded'
      ? 'var(--bi-danger)'
      : level === 'warning'
        ? 'var(--bi-warning)'
        : '#9958ff';

  return (
    <div className="flex flex-col items-center text-center min-w-0">
      <div className="relative w-[94px] h-[58px]">
        <svg viewBox="0 0 120 74" width="94" height="58" aria-hidden="true">
          {Array.from({ length: segments }, (_, i) => {
            const ratio = segments > 1 ? i / (segments - 1) : 0;
            const angleDeg = -180 + ratio * 180;
            const rad = (angleDeg * Math.PI) / 180;
            const rInner = 37;
            const rOuter = 49;
            const x1 = 60 + rInner * Math.cos(rad);
            const y1 = 60 + rInner * Math.sin(rad);
            const x2 = 60 + rOuter * Math.cos(rad);
            const y2 = 60 + rOuter * Math.sin(rad);
            const filled = i < activeCount;

            return (
              <line
                key={i}
                x1={x1.toFixed(1)}
                y1={y1.toFixed(1)}
                x2={x2.toFixed(1)}
                y2={y2.toFixed(1)}
                stroke={filled ? activeColor : 'var(--taksa-tick-inactive)'}
                strokeWidth="3.1"
                strokeLinecap="round"
                style={{ transitionDelay: filled ? `${i * 16}ms` : '0ms' }}
                className="transition-[stroke] duration-300 ease-[var(--ease-taksa)]"
              />
            );
          })}
        </svg>
        <div className="absolute inset-x-0 bottom-0.5 flex flex-col items-center">
          <span className="taksa-num text-[11.5px] font-medium text-ink">{Math.round(percent)}%</span>
        </div>
      </div>
      <p className="text-[11.5px] font-normal text-ink truncate max-w-full mt-1">{label}</p>
      <p className="taksa-num text-[10.5px] text-muted truncate max-w-full">{sublabel}</p>
    </div>
  );
}
