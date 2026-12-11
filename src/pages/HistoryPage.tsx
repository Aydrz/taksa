import { useMemo, useState, type CSSProperties } from 'react';
import { MagnifyingGlass, SlidersHorizontal, X } from '@phosphor-icons/react';
import { filterTransactions } from '../data/balanceEngine';
import { todayIsoLocal } from '../data/defaultSeeds';
import { useTaksa } from '../hooks/useTaksaStore';
import type { Transaction, TransactionType } from '../types/finance';
import { formatDayHeading, formatMoney, formatMonthLabel } from '../utils/format';
import { BottomSheet } from '../components/ui/BottomSheet';
import { CategoryIcon } from '../components/ui/CategoryIcon';

export function HistoryPage() {
  const {
    settings,
    activeBook,
    wallets,
    categories,
    transactions,
    openQuickAdd,
  } = useTaksa();

  const [typeFilter, setTypeFilter] = useState<TransactionType | 'all'>('all');
  const [walletFilter, setWalletFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const todayISO = todayIsoLocal();

  const availableMonths = useMemo(() => {
    const set = new Set(transactions.map((t) => t.date.slice(0, 7)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const filtered = useMemo(
    () =>
      filterTransactions(transactions, categories, {
        type: typeFilter,
        walletId: walletFilter,
        categoryId: categoryFilter,
        month: monthFilter,
        search,
      }),
    [transactions, categories, typeFilter, walletFilter, categoryFilter, monthFilter, search],
  );

  const groupedByDay = useMemo(() => {
    const map = new Map<string, { items: Transaction[]; net: number }>();
    for (const tx of filtered) {
      const entry = map.get(tx.date) ?? { items: [], net: 0 };
      entry.items.push(tx);
      if (tx.type === 'income') entry.net += tx.amount;
      if (tx.type === 'expense') entry.net -= tx.amount;
      if (tx.type === 'transfer' && tx.adminFee > 0) entry.net -= tx.adminFee;
      map.set(tx.date, entry);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const activeExtraFilterCount =
    (walletFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (monthFilter !== 'all' ? 1 : 0);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);

  const resetFilters = () => {
    setTypeFilter('all');
    setWalletFilter('all');
    setCategoryFilter('all');
    setMonthFilter('all');
    setSearch('');
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Behance Two-Tone Editorial Header */}
      <h1 className="taksa-title text-[34px] text-ink pt-1">
        <span>Riwayat </span>
        <span className="taksa-title-muted">Transaksi</span>
      </h1>

      {/* Search bar + Filter sliders circle */}
      <div className="flex items-center gap-2.5">
        <div className="taksa-card flex-1 min-w-0 flex items-center gap-2.5 rounded-full px-4 min-h-[46px]">
          <MagnifyingGlass size={17} weight="regular" className="text-muted shrink-0" aria-hidden="true" />
          <label htmlFor="history-search" className="sr-only">
            Cari transaksi
          </label>
          <input
            id="history-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari catatan atau kategori"
            className="w-full bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          aria-label="Buka filter lanjutan"
          className="taksa-circle-btn relative w-12 h-12 rounded-full flex items-center justify-center text-ink active:scale-95 transition-transform shrink-0"
        >
          <SlidersHorizontal size={18} weight="regular" aria-hidden="true" />
          {activeExtraFilterCount > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 min-w-[20px] h-5 px-1 rounded-full bg-[#8538FD] text-white text-[10.5px] font-bold flex items-center justify-center taksa-num">
              {activeExtraFilterCount}
            </span>
          ) : null}
        </button>
      </div>

      {/* Type filter pills (Behance Recent Activity pill row) */}
      <div className="flex items-center gap-2 overflow-x-auto taksa-no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: 'Semua' },
            { id: 'expense', label: 'Keluar' },
            { id: 'income', label: 'Masuk' },
            { id: 'transfer', label: 'Transfer' },
          ] as const
        ).map((tab) => {
          const active = typeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              aria-pressed={active}
              className={`shrink-0 min-h-[40px] px-4 rounded-full text-xs font-medium transition-[background-color,color,border-color,transform] duration-200 ease-[var(--ease-taksa)] active:scale-95 ${
                active
                  ? 'taksa-cta-pill'
                  : 'taksa-circle-btn text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Daily grouped floating pill-cards (Behance pure dark cards) */}
      {groupedByDay.length === 0 ? (
        <div className="taksa-card p-6 text-center flex flex-col items-center gap-3">
          <p className="text-sm font-medium text-ink">
            {transactions.length === 0
              ? 'Belum ada riwayat transaksi'
              : 'Tidak ada transaksi yang cocok dengan filter'}
          </p>
          <p className="text-xs text-muted">
            {transactions.length === 0
              ? 'Catat transaksi pertama agar arus kas harian muncul di sini.'
              : 'Ubah kata kunci pencarian atau reset filter untuk melihat seluruh data.'}
          </p>
          {transactions.length > 0 ? (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[44px] px-5 rounded-full bg-surface-alt text-xs font-medium text-ink"
            >
              Reset Filter
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openQuickAdd('expense')}
              className="taksa-cta-pill min-h-[46px] px-5 rounded-full text-sm font-semibold"
            >
              Catat Transaksi
            </button>
          )}
        </div>
      ) : (
        <div key={`${typeFilter}-${walletFilter}-${categoryFilter}-${monthFilter}`} className="flex flex-col gap-5">
          {groupedByDay.map(([dateISO, group], groupIdx) => (
            <section
              key={dateISO}
              aria-label={formatDayHeading(dateISO, todayISO)}
              style={{ '--stagger-i': Math.min(groupIdx, 5) } as CSSProperties}
              className="taksa-stagger flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-medium text-muted">
                  {formatDayHeading(dateISO, todayISO)}
                </h2>
                <span className="taksa-num text-xs font-medium text-muted">
                  {formatMoney(group.net, currency, { masked, signed: true })}
                </span>
              </div>

              <div className="flex flex-col gap-2.5">
                {group.items.map((tx, txIdx) => {
                  const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : null;
                  const fromW = walletMap.get(tx.walletId);
                  const toW = tx.toWalletId ? walletMap.get(tx.toWalletId) : null;
                  const title =
                    tx.type === 'transfer'
                      ? `${fromW?.name ?? 'Dompet'} -> ${toW?.name ?? 'Dompet'}`
                      : tx.note || cat?.name || 'Transaksi';
                  const signed =
                    tx.type === 'income' ? tx.amount : tx.type === 'expense' ? -tx.amount : tx.amount;

                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => openQuickAdd(tx.type, tx)}
                      aria-label={`Ubah atau hapus transaksi ${title}`}
                      style={{ '--stagger-i': Math.min(txIdx, 6) } as CSSProperties}
                      className="taksa-tx-card taksa-stagger w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:border-[#8538FD]/35 active:scale-[0.985] transition-[transform,border-color] duration-200 ease-[var(--ease-taksa)]"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-11 h-11 rounded-full bg-[var(--taksa-well-bg)] flex items-center justify-center shrink-0">
                          <CategoryIcon
                            name={tx.type === 'transfer' ? 'ArrowLeftRight' : (cat?.icon ?? 'Tag')}
                            size={18}
                            color={tx.type === 'transfer' ? '#A67EFF' : cat?.color}
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[14.5px] font-medium text-ink truncate leading-snug">
                            {title}
                          </p>
                          <p className="text-[11.5px] text-muted truncate mt-0.5">
                            {tx.time} · {fromW?.name ?? '-'}
                            {tx.note && cat ? ` · ${cat.name}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`taksa-num text-[14.5px] font-semibold leading-snug ${
                            tx.type === 'income'
                              ? 'text-success'
                              : tx.type === 'expense'
                                ? 'text-danger'
                                : 'text-ink'
                          }`}
                        >
                          {tx.type === 'transfer'
                            ? formatMoney(tx.amount, currency, { masked })
                            : formatMoney(signed, currency, { masked, signed: true })}
                        </p>
                        {tx.adminFee > 0 ? (
                          <p className="taksa-num text-[11px] text-muted mt-0.5">
                            Biaya {formatMoney(tx.adminFee, currency, { masked })}
                          </p>
                        ) : (
                          <p className="text-[11px] text-muted mt-0.5 truncate max-w-[100px]">
                            {tx.type === 'transfer' ? 'Transfer' : (cat?.name ?? '-')}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Behance-Exact Filter Pill Sheet (selected chips turn solid white with x mark) */}
      <BottomSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filter"
      >
        <div className="flex flex-col gap-4">
          {/* Wallets Chip Group */}
          <div className="rounded-2xl bg-surface-alt/70 border border-[var(--taksa-border-subtle)] p-4 flex flex-col gap-2.5">
            <span className="text-xs font-medium text-muted">Dompet</span>
            <div className="flex flex-wrap gap-2">
              {wallets.map((w) => {
                const selected = walletFilter === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWalletFilter(selected ? 'all' : w.id)}
                    className={`min-h-[38px] px-3.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      selected
                        ? 'bg-ink text-bg font-semibold'
                        : 'bg-surface border border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                    }`}
                  >
                    <span>{w.name}</span>
                    {selected ? <X size={13} weight="bold" aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Categories Chip Group */}
          <div className="rounded-2xl bg-surface-alt/70 border border-[var(--taksa-border-subtle)] p-4 flex flex-col gap-2.5">
            <span className="text-xs font-medium text-muted">Kategori</span>
            <div className="flex flex-wrap gap-2">
              {categories
                .filter((c) => !c.isArchived)
                .map((c) => {
                  const selected = categoryFilter === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategoryFilter(selected ? 'all' : c.id)}
                      className={`min-h-[38px] px-3.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                        selected
                          ? 'bg-ink text-bg font-semibold'
                          : 'bg-surface border border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                      }`}
                    >
                      <span>{c.name}</span>
                      {selected ? <X size={13} weight="bold" aria-hidden="true" /> : null}
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Period Chip Group */}
          {availableMonths.length > 0 ? (
            <div className="rounded-2xl bg-surface-alt/70 border border-[var(--taksa-border-subtle)] p-4 flex flex-col gap-2.5">
              <span className="text-xs font-medium text-muted">Periode Bulan</span>
              <div className="flex flex-wrap gap-2">
                {availableMonths.map((m) => {
                  const selected = monthFilter === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMonthFilter(selected ? 'all' : m)}
                      className={`min-h-[38px] px-3.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                        selected
                          ? 'bg-ink text-bg font-semibold'
                          : 'bg-surface border border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                      }`}
                    >
                      <span>{formatMonthLabel(m)}</span>
                      {selected ? <X size={13} weight="bold" aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Behance Bottom Action Row: Reset + Luminous Violet Apply(N) */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[48px] rounded-full text-sm font-medium text-muted hover:text-ink hover:bg-surface-alt transition-colors"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setFilterSheetOpen(false)}
              className="taksa-cta-pill min-h-[48px] rounded-full text-sm font-semibold"
            >
              Terapkan ({filtered.length})
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
