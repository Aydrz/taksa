import { useState } from 'react';
import type { Wallet } from '../../types/finance';
import { formatMoney } from '../../utils/format';

interface WalletSourcesChartProps {
  wallets: Wallet[];
  currency: string;
  masked?: boolean;
}

export function WalletSourcesChart({ wallets, currency, masked = false }: WalletSourcesChartProps) {
  const visible = wallets.slice(0, 4);
  const highestIdx = visible.reduce(
    (best, w, i, arr) => (w.currentBalance > (arr[best]?.currentBalance ?? -Infinity) ? i : best),
    0,
  );
  const [selectedIdx, setSelectedIdx] = useState<number>(highestIdx);
  const safeIdx = Math.min(selectedIdx, Math.max(0, visible.length - 1));
  const maxVal = Math.max(1, ...visible.map((w) => Math.max(0, w.currentBalance)));

  return (
    <div className="flex flex-col justify-between gap-3 h-full">
      <div className="flex items-end justify-between gap-2.5 h-[138px] pt-7">
        {visible.map((wallet, idx) => {
          const active = idx === safeIdx;
          const heightPct = Math.max(
            24,
            Math.round((Math.max(0, wallet.currentBalance) / maxVal) * 100),
          );

          return (
            <button
              key={wallet.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className="flex-1 h-full flex flex-col items-center justify-end gap-2 group min-w-0"
            >
              <div className="relative w-full flex-1 flex flex-col items-center justify-end">
                {active ? (
                  <span className="taksa-panel-enter taksa-num absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-bg border border-[var(--taksa-border-subtle)] text-[10px] font-medium text-ink shadow-md z-10">
                    {formatMoney(wallet.currentBalance, currency, { masked, compact: true })}
                  </span>
                ) : null}

                <div
                  className={`relative w-full rounded-[12px] transition-[background-color,box-shadow,opacity] duration-200 ease-[var(--ease-taksa)] ${
                    active ? 'taksa-hatched-violet shadow-[0_6px_18px_rgba(125,43,250,0.4)]' : ''
                  }`}
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: active ? undefined : 'var(--taksa-tick-inactive)',
                  }}
                >
                  {active ? (
                    <span
                      className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white ring-2 ring-[#7D2BFA]"
                      aria-hidden="true"
                    />
                  ) : null}
                </div>
              </div>
              <span
                className={`text-[10.5px] truncate w-full text-center ${
                  active ? 'text-ink font-medium' : 'text-muted'
                }`}
              >
                {wallet.name.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
