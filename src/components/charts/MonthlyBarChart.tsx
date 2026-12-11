import { useId, useState } from 'react';
import type { MonthlyTrendPoint } from '../../types/finance';
import { formatMoney } from '../../utils/format';

interface MonthlyBarChartProps {
  data: MonthlyTrendPoint[];
  currency: string;
  masked?: boolean;
}

export function MonthlyBarChart({ data, currency, masked = false }: MonthlyBarChartProps) {
  const [activeIndex, setActiveIndex] = useState(data.length - 1);
  const patternId = useId();
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.income, d.expense)),
  );
  const selected = data[Math.min(activeIndex, data.length - 1)] ?? data[data.length - 1];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted">
          Bulan <strong className="text-ink font-semibold">{selected?.label ?? '-'}</strong>
        </span>
        <div className="flex items-center gap-3 taksa-num">
          <span className="text-success font-medium">
            +{formatMoney(selected?.income ?? 0, currency, { masked, compact: true })}
          </span>
          <span className="text-danger font-medium">
            -{formatMoney(selected?.expense ?? 0, currency, { masked, compact: true })}
          </span>
        </div>
      </div>

      <div className="w-full">
        <svg viewBox="0 0 300 132" className="w-full h-[132px]" role="img" aria-label="Grafik tren pemasukan dan pengeluaran enam bulan terakhir">
          <defs>
            <pattern
              id={patternId}
              width="6"
              height="6"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <rect width="6" height="6" fill="#8538FD" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
            </pattern>
          </defs>
          {data.map((point, idx) => {
            const colWidth = 300 / Math.max(1, data.length);
            const cx = idx * colWidth + colWidth / 2;
            const barWidth = 14;
            const gap = 4;
            const maxBarH = 92;
            const inH = Math.max(point.income > 0 ? 8 : 4, Math.round((point.income / maxVal) * maxBarH));
            const outH = Math.max(point.expense > 0 ? 8 : 4, Math.round((point.expense / maxVal) * maxBarH));
            const isSelected = idx === activeIndex;

            return (
              <g
                key={point.month}
                onClick={() => setActiveIndex(idx)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - barWidth - gap / 2}
                  y={104 - inH}
                  width={barWidth}
                  height={inH}
                  rx={5}
                  fill={isSelected ? 'var(--bi-success)' : 'var(--taksa-tick-inactive)'}
                />
                <rect
                  x={cx + gap / 2}
                  y={104 - outH}
                  width={barWidth}
                  height={outH}
                  rx={5}
                  fill={isSelected ? `url(#${patternId})` : 'var(--bi-surface-alt)'}
                  stroke={isSelected ? 'none' : 'var(--taksa-border-subtle)'}
                />
                {isSelected ? (
                  <circle cx={cx + gap / 2 + barWidth / 2} cy={104 - outH - 5} r="2.5" fill="#FFFFFF" />
                ) : null}
                <text
                  x={cx}
                  y="124"
                  textAnchor="middle"
                  fontSize="10.5"
                  fill={isSelected ? 'var(--bi-text)' : 'var(--bi-text-muted)'}
                  fontWeight={isSelected ? '600' : '400'}
                >
                  {point.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
