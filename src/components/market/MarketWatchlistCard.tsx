import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowsClockwise,
  Check,
  Coins,
  CurrencyBtc,
  CurrencyDollar,
  SlidersHorizontal,
  TrendDown,
  TrendUp,
} from '@phosphor-icons/react';
import {
  DEFAULT_WATCHLIST_IDS,
  fetchRealtimeMarkets,
  formatClockHHMM,
  formatMarketIdr,
  MARKET_CATALOG,
  readCachedMarketSnapshot,
  readCachedMarketSnapshotSync,
  readWatchlist,
  readWatchlistSync,
  writeWatchlist,
  type MarketAssetMeta,
  type MarketCategory,
  type MarketSnapshot,
} from '../../data/marketService';
import { AnimatedMoney } from '../ui/AnimatedMoney';
import { BottomSheet } from '../ui/BottomSheet';

const CATEGORY_LABELS: Record<MarketCategory, string> = {
  metal: 'Logam Mulia',
  forex: 'Valas (Kurs IDR)',
  crypto: 'Kripto (IDR)',
};

const REFRESH_INTERVAL_MS = 60_000;

interface MarketWatchlistCardProps {
  masked?: boolean;
  sectionIndex?: number;
}

export function MarketWatchlistCard({ masked = false, sectionIndex = 4 }: MarketWatchlistCardProps) {
  const [watchlistIds, setWatchlistIds] = useState<string[]>(() => readWatchlistSync());
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(() =>
    readCachedMarketSnapshotSync(),
  );
  const [loading, setLoading] = useState(false);
  const [isLiveFresh, setIsLiveFresh] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [storedList, storedSnap] = await Promise.all([
        readWatchlist(),
        readCachedMarketSnapshot(),
      ]);
      if (!active) return;
      setWatchlistIds(storedList);
      if (storedSnap) {
        setSnapshot((prev) => prev ?? storedSnap);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const refreshMarkets = useCallback(async (manual = false) => {
    setLoading(true);
    if (manual) setErrorMsg(null);
    try {
      const next = await fetchRealtimeMarkets(snapshot);
      setSnapshot(next);
      setIsLiveFresh(true);
      setErrorMsg(null);
    } catch (err) {
      setIsLiveFresh(false);
      if (manual) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal memuat harga pasar. Menampilkan cache terakhir.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [snapshot]);

  useEffect(() => {
    void refreshMarkets(false);
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void refreshMarkets(false);
      }
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(id);
    // Intentionally trigger once on mount + interval; manual refresh handles user updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const catalogById = useMemo(
    () => new Map<string, MarketAssetMeta>(MARKET_CATALOG.map((m) => [m.id, m])),
    [],
  );

  const xauQuote = snapshot?.quotes['xau-idr'] ?? null;

  const secondaryItems = useMemo(() => {
    return watchlistIds
      .filter((id) => id !== 'xau-idr')
      .map((id) => catalogById.get(id))
      .filter((item): item is MarketAssetMeta => Boolean(item));
  }, [watchlistIds, catalogById]);

  const visibleSecondary = expanded ? secondaryItems : secondaryItems.slice(0, 4);

  const toggleAsset = async (id: string) => {
    if (id === 'xau-idr') return; // XAU/IDR is always pinned as primary spotlight
    const exists = watchlistIds.includes(id);
    const next = exists
      ? watchlistIds.filter((item) => item !== id)
      : [...watchlistIds, id];
    const saved = await writeWatchlist(next);
    setWatchlistIds(saved);
  };

  const resetDefaults = async () => {
    const saved = await writeWatchlist(DEFAULT_WATCHLIST_IDS);
    setWatchlistIds(saved);
  };

  const renderCategoryIcon = (cat: MarketCategory) => {
    if (cat === 'metal') return <Coins size={15} weight="duotone" className="text-warning" aria-hidden="true" />;
    if (cat === 'crypto') return <CurrencyBtc size={15} weight="duotone" className="text-primary" aria-hidden="true" />;
    return <CurrencyDollar size={15} weight="duotone" className="text-info" aria-hidden="true" />;
  };

  const statusText = snapshot
    ? `${isLiveFresh ? 'Live' : 'Tersimpan'} · ${formatClockHHMM(snapshot.updatedAt)}`
    : loading
      ? 'Memuat harga...'
      : 'Menunggu koneksi';

  return (
    <section
      aria-label="Harga emas realtime dan daftar market pilihan"
      style={{ '--section-i': sectionIndex } as CSSProperties}
      className="taksa-section-enter flex flex-col gap-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[15px] font-medium text-ink tracking-tight">Pasar & Emas</h2>
          <span className="taksa-num text-[11px] text-muted inline-flex items-center gap-1.5 truncate">
            {isLiveFresh ? <span className="taksa-live-dot shrink-0" aria-hidden="true" /> : null}
            <span>{statusText}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshMarkets(true)}
            aria-label="Perbarui harga pasar sekarang"
            className="w-8 h-8 rounded-[10px] bg-surface-alt border border-[var(--taksa-border-subtle)] flex items-center justify-center text-muted hover:text-ink active:scale-95 disabled:opacity-60 transition-[transform,color]"
          >
            <ArrowsClockwise
              size={14}
              weight="bold"
              aria-hidden="true"
              className={loading ? 'animate-spin text-primary' : ''}
            />
          </button>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="min-h-[32px] px-2.5 rounded-[10px] bg-surface-alt border border-[var(--taksa-border-subtle)] text-[11.5px] font-medium text-ink hover:border-[#8538FD]/50 inline-flex items-center gap-1 active:scale-95 transition-[transform,border-color]"
          >
            <SlidersHorizontal size={13} weight="regular" aria-hidden="true" />
            <span>Pilih</span>
          </button>
        </div>
      </div>

      <div className="taksa-card overflow-hidden">
        {/* Primary Spotlight: Realtime XAU/IDR per gram */}
        <div className="taksa-gold-head px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-warning/14 border border-warning/25 flex items-center justify-center shrink-0">
              <Coins size={19} weight="duotone" className="text-warning" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-[13.5px] font-semibold text-ink truncate">Emas Spot</p>
                <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md bg-warning/15 text-warning">
                  XAU/IDR
                </span>
              </div>
              <p className="taksa-num text-[11px] text-muted truncate mt-0.5">
                {snapshot?.xauUsdPerOz && snapshot?.usdIdrRate
                  ? `$${Math.round(snapshot.xauUsdPerOz).toLocaleString('en-US')}/oz · USD ${Math.round(snapshot.usdIdrRate).toLocaleString('id-ID')}`
                  : 'Spot 24K per gram'}
              </p>
            </div>
          </div>

          <div className="relative z-10 text-right shrink-0">
            <p className="taksa-num text-[15.5px] font-semibold text-ink leading-tight">
              {masked ? (
                'Rp ••••••'
              ) : xauQuote ? (
                <AnimatedMoney value={xauQuote.priceIdr} currency="IDR" durationMs={380} />
              ) : loading ? (
                'Memuat...'
              ) : (
                '-'
              )}
            </p>
            <div className="flex items-center justify-end gap-1 mt-0.5">
              <span className="text-[10.5px] text-muted">/gram</span>
              {typeof xauQuote?.change24hPct === 'number' ? (
                <span
                  className={`taksa-num text-[10.5px] font-semibold inline-flex items-center gap-0.5 ${
                    xauQuote.change24hPct >= 0 ? 'text-success' : 'text-danger'
                  }`}
                >
                  {xauQuote.change24hPct >= 0 ? (
                    <TrendUp size={11} weight="bold" aria-hidden="true" />
                  ) : (
                    <TrendDown size={11} weight="bold" aria-hidden="true" />
                  )}
                  {`${xauQuote.change24hPct >= 0 ? '+' : ''}${xauQuote.change24hPct.toFixed(1)}%`}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Selected Watchlist Rows */}
        {visibleSecondary.length > 0 ? (
          <div className="divide-y divide-[var(--taksa-border-subtle)] border-t border-[var(--taksa-border-subtle)]">
            {visibleSecondary.map((meta, idx) => {
              const quote = snapshot?.quotes[meta.id];
              const change = quote?.change24hPct;
              return (
                <div
                  key={meta.id}
                  style={{ '--stagger-i': Math.min(idx, 6) } as CSSProperties}
                  className="taksa-stagger px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-surface-alt/45 transition-colors duration-150"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-[10px] bg-[var(--taksa-well-bg)] flex items-center justify-center shrink-0">
                      {renderCategoryIcon(meta.category)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-ink truncate leading-snug">
                        {meta.pairLabel}
                      </p>
                      <p className="text-[11px] text-muted truncate">
                        {meta.name} · {meta.unitLabel}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="taksa-num text-[13.5px] font-semibold text-ink leading-snug">
                      {masked
                        ? 'Rp •••••'
                        : quote
                          ? formatMarketIdr(quote.priceIdr)
                          : loading
                            ? '...'
                            : '-'}
                    </p>
                    {typeof change === 'number' ? (
                      <p
                        className={`taksa-num text-[10.5px] font-medium ${
                          change >= 0 ? 'text-success' : 'text-danger'
                        }`}
                      >
                        {change >= 0 ? '+' : ''}
                        {change.toFixed(2)}% (24j)
                      </p>
                    ) : (
                      <p className="text-[10.5px] text-muted">{meta.symbol}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {secondaryItems.length > 4 ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="w-full py-2.5 border-t border-[var(--taksa-border-subtle)] text-xs font-medium text-primary hover:bg-surface-alt/60 transition-colors"
          >
            {expanded
              ? 'Ringkas daftar market'
              : `Lihat ${secondaryItems.length - 4} market lainnya`}
          </button>
        ) : null}

        {errorMsg ? (
          <p className="px-4 py-2 text-[11px] text-warning bg-warning/10 border-t border-[var(--taksa-border-subtle)]">
            {errorMsg}
          </p>
        ) : null}
      </div>

      {/* Watchlist Selector BottomSheet */}
      <BottomSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Atur Market Pilihan"
        subtitle="Pilih harga valas, logam mulia, atau kripto yang tampil di Beranda"
      >
        <div className="flex flex-col gap-4">
          {(['metal', 'forex', 'crypto'] as MarketCategory[]).map((cat) => {
            const items = MARKET_CATALOG.filter((m) => m.category === cat);
            return (
              <div
                key={cat}
                className="rounded-2xl bg-surface-alt/70 border border-[var(--taksa-border-subtle)] p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex items-center gap-2">
                  {renderCategoryIcon(cat)}
                  <span className="text-xs font-semibold text-ink">{CATEGORY_LABELS[cat]}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {items.map((item) => {
                    const selected = watchlistIds.includes(item.id);
                    const pinned = item.id === 'xau-idr';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={pinned}
                        aria-pressed={selected}
                        onClick={() => void toggleAsset(item.id)}
                        className={`min-h-[38px] px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                          selected
                            ? 'bg-ink text-bg font-semibold'
                            : 'bg-surface border border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                        } ${pinned ? 'opacity-85 cursor-default' : ''}`}
                      >
                        {selected ? <Check size={12} weight="bold" aria-hidden="true" /> : null}
                        <span>{item.pairLabel}</span>
                        <span className="opacity-70 text-[11px]">{item.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void resetDefaults()}
              className="min-h-[46px] rounded-full bg-surface-alt text-xs font-semibold text-muted hover:text-ink"
            >
              Reset Bawaan
            </button>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="taksa-cta-pill min-h-[46px] rounded-full text-xs font-semibold"
            >
              Selesai ({watchlistIds.length})
            </button>
          </div>
        </div>
      </BottomSheet>
    </section>
  );
}
