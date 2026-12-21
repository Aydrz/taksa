import { useState, type CSSProperties } from 'react';
import type { PeriodReportBar } from '../../types/finance';
import { formatMoney } from '../../utils/format';

interface PeriodBarChartProps {
  bars: PeriodReportBar[];
  avgPerDay: number;
  flowType: 'expense' | 'income';
  currency: string;
  masked?: boolean;
}

export function PeriodBarChart({
  bars,
  avgPerDay,
  flowType,
  currency,
  masked = false,
}: PeriodBarChartProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  if (bars.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-muted">
        Belum ada data pada periode ini
      </div>
    );
  }

  const maxAmount = Math.max(1, avgPerDay, ...bars.map((b) => b.amount));
  const avgPercent = Math.min(96, Math.max(4, Math.round((avgPerDay / maxAmount) * 100)));
  const activeBar = selectedIdx !== null ? bars[selectedIdx] ?? null : null;
  const barSolidClass = flowType === 'income' ? 'bg-success' : 'bg-[#8538FD]';
  const barMutedClass = flowType === 'income' ? 'bg-success/55' : 'bg-[#8538FD]/55';
  const showEveryNth = bars.length > 16 ? 5 : bars.length > 10 ? 2 : 1;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted min-h-[18px]">
        <span>
          {activeBar ? `${activeBar.label} (${activeBar.key})` : 'Ketuk batang untuk detail'}
        </span>
        <span className="taksa-num font-medium text-ink">
          {activeBar
            ? formatMoney(activeBar.amount, currency, { masked })
            : avgPerDay > 0
              ? `Rata-rata ${formatMoney(avgPerDay, currency, { masked, compact: true })}/hari`
              : '-'}
        </span>
      </div>

      <div
        key={`${flowType}-${bars.length}-${bars[0]?.key ?? ''}`}
        className="relative h-[132px] pt-3 pb-1 flex items-end gap-[3px]"
      >
        {avgPerDay > 0 ? (
          <div
            aria-hidden="true"
            style={{ bottom: `${avgPercent}%` }}
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-muted/45"
          />
        ) : null}

        {bars.map((bar, idx) => {
          const heightPct = bar.amount > 0 ? Math.max(6, Math.round((bar.amount / maxAmount) * 100)) : 3;
          const isSelected = selectedIdx === idx;
          const isHighlighted = isSelected || (selectedIdx === null && bar.isCurrent);
          return (
            <button
              key={bar.key}
              type="button"
              aria-label={`${bar.label}: ${formatMoney(bar.amount, currency, { masked })}`}
              aria-pressed={isSelected}
              onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
              className="flex-1 h-full flex flex-col justify-end items-center group focus-visible:outline-2 focus-visible:outline-[#8538FD] rounded-sm"
            >
              <span
                style={{ height: `${heightPct}%`, '--bar-i': Math.min(idx, 24) } as CSSProperties}
                className={`taksa-bar-grow block w-full max-w-[18px] rounded-t-md transition-[opacity,background-color] duration-150 ${
                  bar.amount === 0
                    ? 'bg-surface-alt'
                    : isHighlighted
                      ? barSolidClass
                      : `${barMutedClass} group-hover:opacity-90`
                }`}
              />
            </button>
          );
        })}
      </div>

      <div className="relative h-4">
        {bars.map((bar, idx) => {
          const isFirst = idx === 0;
          const isLast = idx === bars.length - 1;
          const tooCloseToLast = !isLast && bars.length - 1 - idx < Math.ceil(showEveryNth * 0.6);
          const visible = isFirst || isLast || (!tooCloseToLast && idx % showEveryNth === 0);
          if (!visible) return null;
          const leftPct = ((idx + 0.5) / bars.length) * 100;
          const posStyle = isFirst
            ? { left: '0%' }
            : isLast
              ? { right: '0%' }
              : { left: `${leftPct}%`, transform: 'translateX(-50%)' };
          return (
            <span
              key={bar.key}
              style={posStyle}
              className={`absolute top-0 text-[10px] leading-none whitespace-nowrap taksa-num ${
                bar.isCurrent ? 'text-primary font-semibold' : 'text-muted'
              }`}
            >
              {bar.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
