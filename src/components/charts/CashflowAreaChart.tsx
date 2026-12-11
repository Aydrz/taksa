import { useId, useMemo, useState } from 'react';
import type { MonthlyTrendPoint, Transaction } from '../../types/finance';
import { formatMoney } from '../../utils/format';

interface CashflowAreaChartProps {
  trend: MonthlyTrendPoint[];
  transactions: Transaction[];
  selectedMonth: string;
  currency: string;
  masked?: boolean;
}

type RangeKey = '1B' | '3B' | '6B';

interface ChartBucket {
  key: string;
  label: string;
  income: number;
  expense: number;
  net: number;
  activity: number;
}

export function CashflowAreaChart({
  trend,
  transactions,
  selectedMonth,
  currency,
  masked = false,
}: CashflowAreaChartProps) {
  const [range, setRange] = useState<RangeKey>('1B');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const gradId = useId();

  const points: ChartBucket[] = useMemo(() => {
    if (range === '1B') {
      const monthTx = transactions
        .filter((tx) => !tx.deletedAt && tx.date.startsWith(selectedMonth))
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

      // Group into up to 8 chronological points across the month
      if (monthTx.length >= 2) {
        const recent = monthTx.slice(-8);
        const uniqueDates = new Set(recent.map((t) => t.date));
        const uniqueTimes = new Set(recent.map((t) => t.time.slice(0, 5)));
        let running = 0;
        return recent.map((tx, idx) => {
          const inc = tx.type === 'income' ? tx.amount : 0;
          const exp =
            tx.type === 'expense'
              ? tx.amount
              : tx.type === 'transfer'
                ? tx.adminFee
                : 0;
          running += inc - exp;
          const dayPart = tx.date.slice(8, 10);
          const timePart = tx.time.slice(0, 5);
          const label =
            uniqueDates.size > 1
              ? `${dayPart}/${selectedMonth.slice(5, 7)}`
              : uniqueTimes.size > 1
                ? timePart
                : `#${idx + 1}`;
          return {
            key: `${tx.id}-${idx}`,
            label,
            income: inc,
            expense: exp,
            net: Math.max(0, running),
            activity: tx.amount + tx.adminFee,
          };
        });
      }
      // Fallback to 6-week / 6-month trend when fewer than 2 transactions exist this month
      return trend.slice(-4).map((item) => ({
        key: item.month,
        label: item.label,
        income: item.income,
        expense: item.expense,
        net: Math.max(0, item.income - item.expense),
        activity: item.income + item.expense,
      }));
    }

    const slice = range === '3B' ? trend.slice(-3) : trend;
    return slice.map((item) => ({
      key: item.month,
      label: item.label,
      income: item.income,
      expense: item.expense,
      net: Math.max(0, item.income - item.expense),
      activity: item.income + item.expense,
    }));
  }, [range, selectedMonth, transactions, trend]);

  const activeIndex =
    selectedIdx !== null && selectedIdx < points.length ? selectedIdx : Math.max(0, points.length - 1);
  const activePoint = points[activeIndex] ?? points[points.length - 1];

  const maxLineVal = Math.max(1, ...points.map((p) => Math.max(p.net, p.income, p.expense)));
  const maxActivity = Math.max(1, ...points.map((p) => p.activity));

  const W = 320;
  const H = 122;
  const padX = 12;
  const topY = 22;
  const baseY = 106;

  const coords = points.map((p, i) => {
    const x =
      points.length <= 1
        ? W / 2
        : padX + (i / (points.length - 1)) * (W - padX * 2);
    const val = p.net > 0 ? p.net : Math.max(p.expense, p.income);
    const ratio = val > 0 ? val / maxLineVal : 0.08;
    const y = baseY - Math.max(0.1, Math.min(1, ratio)) * (baseY - topY);
    return { x, y, point: p };
  });

  const linePath = coords
    .map((c, i) => {
      if (i === 0) return `M ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
      const prev = coords[i - 1];
      const midX = ((prev.x + c.x) / 2).toFixed(1);
      return `C ${midX} ${prev.y.toFixed(1)}, ${midX} ${c.y.toFixed(1)}, ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
    })
    .join(' ');

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`
      : '';

  const activeCoord = coords[activeIndex] ?? coords[coords.length - 1];

  const eqBars = useMemo(() => {
    const count = 28;
    return Array.from({ length: count }, (_, idx) => {
      const mapped = Math.floor((idx / count) * Math.max(1, points.length));
      const p = points[Math.min(mapped, points.length - 1)];
      const baseRatio = p ? p.activity / maxActivity : 0.1;
      const wave = 0.45 + 0.55 * Math.abs(Math.sin((idx + 1) * 1.25));
      const heightPct = Math.max(16, Math.min(100, Math.round((0.18 + baseRatio * 0.82) * wave * 100)));
      const belongsToSelected = mapped === activeIndex;
      return { idx, heightPct, belongsToSelected };
    });
  }, [points, maxActivity, activeIndex]);

  const xLabels = useMemo(() => {
    if (points.length <= 6) return points.map((p, idx) => ({ idx, label: p.label, key: p.key }));
    const step = Math.ceil(points.length / 5);
    return points
      .map((p, idx) => ({ idx, label: p.label, key: p.key }))
      .filter((_item, i, arr) => i % step === 0 || i === arr.length - 1);
  }, [points]);

  return (
    <div className="flex flex-col gap-3.5">
      {/* Range Pills (exact Behance 1B / 3B / 6B pill row) */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          {(['1B', '3B', '6B'] as RangeKey[]).map((key) => {
            const active = range === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setRange(key);
                  setSelectedIdx(null);
                }}
                className={`min-h-[30px] px-3 rounded-full text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[#8538FD] text-white shadow-[0_4px_14px_rgba(133,56,253,0.4)]'
                    : 'bg-[var(--taksa-well-bg)] text-muted hover:text-ink'
                }`}
              >
                {key}
              </button>
            );
          })}
        </div>

        {/* Floating metric tooltip pill */}
        {activePoint ? (
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--taksa-well-bg)] border border-[var(--taksa-border-subtle)] px-3 py-1 text-[11px] taksa-num">
            <span className="text-ink font-medium">{activePoint.label}</span>
            {activePoint.income > 0 ? (
              <span className="text-success">
                +{formatMoney(activePoint.income, currency, { masked, compact: true })}
              </span>
            ) : null}
            {activePoint.expense > 0 ? (
              <span className="text-danger">
                -{formatMoney(activePoint.expense, currency, { masked, compact: true })}
              </span>
            ) : null}
            {activePoint.income === 0 && activePoint.expense === 0 ? (
              <span className="text-muted">Rp 0</span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Glowing Purple Mountain Area Chart */}
      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-[132px] overflow-visible"
          role="img"
          aria-label="Grafik area arus kas"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8B46FF" stopOpacity="0.54" />
              <stop offset="70%" stopColor="#6E1FF5" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#6E1FF5" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {[32, 69, 106].map((y) => (
            <line
              key={y}
              x1={padX}
              y1={y}
              x2={W - padX}
              y2={y}
              stroke="var(--taksa-border-subtle)"
              strokeDasharray="2 4"
            />
          ))}

          {areaPath ? <path d={areaPath} fill={`url(#${gradId})`} /> : null}
          {linePath ? (
            <path
              d={linePath}
              fill="none"
              stroke="#9D62FF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {activeCoord ? (
            <g>
              <line
                x1={activeCoord.x}
                y1={activeCoord.y}
                x2={activeCoord.x}
                y2={baseY}
                stroke="rgba(157, 98, 255, 0.55)"
                strokeDasharray="3 3"
                strokeWidth="1.2"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r="7"
                fill="rgba(157, 98, 255, 0.28)"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r="3.5"
                fill="#FFFFFF"
                stroke="#8538FD"
                strokeWidth="2"
              />
            </g>
          ) : null}

          {coords.map((c, idx) => (
            <g
              key={c.point.key}
              onClick={() => setSelectedIdx(idx)}
              className="cursor-pointer"
            >
              <rect
                x={c.x - 18}
                y={0}
                width={36}
                height={H}
                fill="transparent"
              />
            </g>
          ))}
        </svg>
      </div>

      {/* Equalizer activity strip + labels */}
      <div className="flex flex-col gap-2">
        <div className="flex items-end gap-[3px] h-7 px-0.5" aria-hidden="true">
          {eqBars.map((bar) => (
            <span
              key={bar.idx}
              className="flex-1 rounded-full transition-colors"
              style={{
                height: `${bar.heightPct}%`,
                backgroundColor: bar.belongsToSelected
                  ? 'rgba(156, 116, 253, 0.72)'
                  : 'var(--taksa-tick-inactive)',
              }}
            />
          ))}
        </div>
        <div className="flex items-center justify-between px-0.5">
          {xLabels.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSelectedIdx(item.idx)}
              className={`text-[10.5px] transition-colors ${
                item.idx === activeIndex ? 'text-ink font-medium' : 'text-muted'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
