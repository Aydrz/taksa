import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowsDownUp, CaretDoubleRight, CaretDown, Trash } from '@phosphor-icons/react';
import { currentTimeLocal, DEFAULT_CATEGORY_TEMPLATES, todayIsoLocal } from '../../data/defaultSeeds';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { useTaksa } from '../../hooks/useTaksaStore';
import type { Category, TransactionType } from '../../types/finance';
import { formatMoney, formatNumberInput, parseNumberInput } from '../../utils/format';
import { ActionButton } from '../ui/ActionButton';
import { BottomSheet } from '../ui/BottomSheet';
import { CategoryIcon } from '../ui/CategoryIcon';
import { WalletAvatar } from '../wallet/WalletAvatar';

const QUICK_AMOUNTS = [10_000, 20_000, 50_000, 100_000];

const DEFAULT_CATEGORY_ORDER = new Map<string, number>(
  DEFAULT_CATEGORY_TEMPLATES.map((tpl, idx) => [`${tpl.type}:${tpl.name}`, idx]),
);

function sortCategoriesByTemplateOrder(list: Category[]): Category[] {
  return [...list].sort((a, b) => {
    const orderA = DEFAULT_CATEGORY_ORDER.get(`${a.type}:${a.name}`) ?? 999;
    const orderB = DEFAULT_CATEGORY_ORDER.get(`${b.type}:${b.name}`) ?? 999;
    if (orderA !== orderB) return orderA - orderB;
    return a.name.localeCompare(b.name, 'id');
  });
}

export function QuickAddSheet() {
  const {
    quickAddOpen,
    quickAddMode,
    editingTransaction,
    closeQuickAdd,
    wallets,
    categories,
    activeBook,
    saveTransaction,
    deleteTransactionWithUndo,
  } = useTaksa();

  const [type, setType] = useState<TransactionType>('expense');
  const [amountText, setAmountText] = useState('');
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [adminFeeText, setAdminFeeText] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(todayIsoLocal());
  const [time, setTime] = useState(currentTimeLocal());
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [openPicker, setOpenPicker] = useState<'from' | 'to' | null>(null);
  const [swapSpin, setSwapSpin] = useState(false);
  const saveAction = useAsyncAction();
  const deleteAction = useAsyncAction();
  const isBusy = saveAction.busy || deleteAction.busy;

  const latestWalletsRef = useRef(wallets);
  const latestCategoriesRef = useRef(categories);
  latestWalletsRef.current = wallets;
  latestCategoriesRef.current = categories;

  const activeCategories = useMemo(
    () =>
      sortCategoriesByTemplateOrder(
        categories.filter((c) => !c.isArchived && c.type === (type === 'income' ? 'income' : 'expense')),
      ),
    [categories, type],
  );

  useEffect(() => {
    if (!quickAddOpen) return;
    const currentWallets = latestWalletsRef.current;
    const currentCategories = latestCategoriesRef.current;
    setFormError(null);
    setOpenPicker(null);
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountText(formatNumberInput(String(editingTransaction.amount)));
      setWalletId(editingTransaction.walletId);
      setToWalletId(editingTransaction.toWalletId ?? currentWallets[1]?.id ?? '');
      setAdminFeeText(editingTransaction.adminFee > 0 ? formatNumberInput(String(editingTransaction.adminFee)) : '');
      setCategoryId(editingTransaction.categoryId ?? '');
      setDate(editingTransaction.date);
      setTime(editingTransaction.time);
      setNote(editingTransaction.note);
    } else {
      const nextType = quickAddMode;
      setType(nextType);
      setAmountText('');
      setWalletId(currentWallets[0]?.id ?? '');
      setToWalletId(currentWallets[1]?.id ?? currentWallets[0]?.id ?? '');
      setAdminFeeText('');
      const sortedFirstCats = sortCategoriesByTemplateOrder(
        currentCategories.filter((c) => !c.isArchived && c.type === (nextType === 'income' ? 'income' : 'expense')),
      );
      setCategoryId(sortedFirstCats[0]?.id ?? '');
      setDate(todayIsoLocal());
      setTime(currentTimeLocal());
      setNote('');
    }
  }, [quickAddOpen, quickAddMode, editingTransaction]);

  useEffect(() => {
    if (type === 'transfer') return;
    if (!activeCategories.some((c) => c.id === categoryId)) {
      setCategoryId(activeCategories[0]?.id ?? '');
    }
  }, [activeCategories, categoryId, type]);

  const handleQuickIncrement = (delta: number) => {
    const current = parseNumberInput(amountText);
    setAmountText(formatNumberInput(String(current + delta)));
    setFormError(null);
  };

  const handleSwapWallets = () => {
    setSwapSpin((s) => !s);
    setWalletId(toWalletId);
    setToWalletId(walletId);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setFormError(null);
    const amount = parseNumberInput(amountText);
    if (amount <= 0) {
      setFormError('Masukkan nominal lebih dari 0.');
      return;
    }
    if (!walletId) {
      setFormError('Pilih dompet terlebih dulu.');
      return;
    }
    if (type === 'transfer') {
      if (!toWalletId) {
        setFormError('Tambahkan minimal 2 dompet untuk melakukan transfer.');
        return;
      }
      if (toWalletId === walletId) {
        setFormError('Dompet asal dan dompet tujuan harus berbeda.');
        return;
      }
    }

    const saved = await saveAction.run(async () => {
      try {
        await saveTransaction(
          {
            type,
            amount,
            walletId,
            toWalletId: type === 'transfer' ? toWalletId : null,
            adminFee: type === 'transfer' ? parseNumberInput(adminFeeText) : 0,
            categoryId: type === 'transfer' ? null : (categoryId || null),
            date,
            time,
            note,
          },
          editingTransaction?.id,
        );
        return true;
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
        return false;
      }
    });
    if (saved) {
      closeQuickAdd();
    }
  };

  const handleDeleteCurrent = async () => {
    if (!editingTransaction || isBusy) return;
    const deleted = await deleteAction.run(async () => {
      await deleteTransactionWithUndo(editingTransaction.id);
      return true;
    });
    if (deleted) {
      closeQuickAdd();
    }
  };

  const currency = activeBook?.currency ?? 'IDR';
  const fromWallet = wallets.find((w) => w.id === walletId);
  const toWallet = wallets.find((w) => w.id === toWalletId);
  const parsedAmount = parseNumberInput(amountText);

  return (
    <BottomSheet
      open={quickAddOpen}
      onClose={closeQuickAdd}
      busy={isBusy}
      title={editingTransaction ? 'Ubah Transaksi' : type === 'transfer' ? 'Transfer Dompet' : 'Catat Transaksi'}
      subtitle={activeBook ? `Buku ${activeBook.name}` : undefined}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3.5">
        <div role="tablist" aria-label="Jenis transaksi" className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)]">
          {(
            [
              { id: 'expense', label: 'Keluar' },
              { id: 'income', label: 'Masuk' },
              { id: 'transfer', label: 'Transfer' },
            ] as const
          ).map((item) => {
            const active = type === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                disabled={isBusy}
                aria-selected={active}
                onClick={() => setType(item.id)}
                className={`min-h-[42px] rounded-full text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-200 ease-[var(--ease-taksa)] active:scale-[0.98] disabled:opacity-60 ${
                  active ? 'taksa-cta-pill' : 'text-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {type === 'transfer' ? (
          /* 1:1 Behance Smart Exchange Stacked Dual Cards + Central Glowing Orb Swap */
          <div key="mode-transfer" className="taksa-panel-enter flex flex-col gap-2.5">
            <div className="relative flex flex-col gap-2">
              {/* Top Card: EXCHANGE FROM */}
              <div className="taksa-card p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <label htmlFor="tx-amount" className="block text-[10.5px] uppercase tracking-wider text-muted mb-1">
                      Dari Dompet
                    </label>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-base font-medium text-muted">
                        {currency === 'IDR' ? 'Rp' : currency}
                      </span>
                      <input
                        id="tx-amount"
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        value={amountText}
                        onChange={(e) => {
                          setAmountText(formatNumberInput(e.target.value));
                          setFormError(null);
                        }}
                        placeholder="0"
                        className="w-full bg-transparent text-[26px] font-semibold taksa-num text-ink focus:outline-none leading-none"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    id="tx-from-wallet"
                    aria-label="Pilih dompet asal"
                    aria-expanded={openPicker === 'from'}
                    onClick={() => setOpenPicker((p) => (p === 'from' ? null : 'from'))}
                    className="shrink-0 max-w-[152px] h-9 px-3 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:border-[#8538FD]/60 transition-colors"
                  >
                    <WalletAvatar wallet={fromWallet} size="sm" />
                    <span className="truncate">{fromWallet?.name ?? 'Pilih'}</span>
                    <CaretDown size={13} weight="bold" className="text-muted shrink-0" aria-hidden="true" />
                  </button>
                </div>

                {openPicker === 'from' ? (
                  <div className="taksa-panel-enter flex flex-wrap gap-1.5 pt-2 border-t border-[var(--taksa-border-subtle)]">
                    {wallets.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          setWalletId(w.id);
                          setOpenPicker(null);
                        }}
                        className={`min-h-[34px] px-3 rounded-full text-xs font-medium transition-colors ${
                          w.id === walletId
                            ? 'bg-ink text-bg font-semibold'
                            : 'bg-surface-alt text-muted hover:text-ink'
                        }`}
                      >
                        {w.name}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="flex items-center justify-between pt-2.5 border-t border-[var(--taksa-border-subtle)] text-xs taksa-num">
                  <span className="text-muted">Saldo</span>
                  <span className="text-ink font-medium">
                    {formatMoney(fromWallet?.currentBalance ?? 0, currency)}
                  </span>
                </div>
              </div>

              {/* Central Floating Radiant Swap Orb */}
              <div className="flex justify-center -my-5 z-10">
                <button
                  type="button"
                  onClick={handleSwapWallets}
                  aria-label="Tukar dompet asal dan tujuan"
                  className="taksa-orb-btn w-12 h-12 rounded-full text-white flex items-center justify-center border-4 border-surface active:scale-95 transition-transform"
                >
                  <ArrowsDownUp
                    size={18}
                    weight="bold"
                    aria-hidden="true"
                    className={`transition-transform duration-300 ease-[var(--ease-taksa)] ${
                      swapSpin ? 'rotate-180' : 'rotate-0'
                    }`}
                  />
                </button>
              </div>

              {/* Bottom Card: TO */}
              <div className="taksa-card p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <span className="block text-[10.5px] uppercase tracking-wider text-muted mb-1">
                      Ke Dompet
                    </span>
                    <p className="text-[26px] font-semibold taksa-num text-ink leading-none truncate">
                      {formatMoney(parsedAmount, currency)}
                    </p>
                  </div>
                  <button
                    type="button"
                    id="tx-to-wallet"
                    aria-label="Pilih dompet tujuan"
                    aria-expanded={openPicker === 'to'}
                    onClick={() => setOpenPicker((p) => (p === 'to' ? null : 'to'))}
                    className="shrink-0 max-w-[152px] h-9 px-3 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:border-[#8538FD]/60 transition-colors"
                  >
                    <WalletAvatar wallet={toWallet} size="sm" />
                    <span className="truncate">{toWallet?.name ?? 'Pilih'}</span>
                    <CaretDown size={13} weight="bold" className="text-muted shrink-0" aria-hidden="true" />
                  </button>
                </div>

                {openPicker === 'to' ? (
                  <div className="taksa-panel-enter flex flex-wrap gap-1.5 pt-2 border-t border-[var(--taksa-border-subtle)]">
                    {wallets.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          setToWalletId(w.id);
                          setOpenPicker(null);
                        }}
                        className={`min-h-[34px] px-3 rounded-full text-xs font-medium transition-colors ${
                          w.id === toWalletId
                            ? 'bg-ink text-bg font-semibold'
                            : 'bg-surface-alt text-muted hover:text-ink'
                        }`}
                      >
                        {w.name}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="flex items-center justify-between pt-2.5 border-t border-[var(--taksa-border-subtle)] text-xs taksa-num">
                  <span className="text-muted">Saldo</span>
                  <span className="text-ink font-medium">
                    {formatMoney(toWallet?.currentBalance ?? 0, currency)}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickIncrement(val)}
                  className="min-h-[40px] rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium taksa-num text-ink hover:border-[#8538FD] active:scale-95 transition-[transform,border-color]"
                >
                  +{val / 1000}rb
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="tx-admin-fee" className="block text-xs text-muted mb-1">
                Biaya Admin (opsional)
              </label>
              <input
                id="tx-admin-fee"
                type="text"
                inputMode="numeric"
                value={adminFeeText}
                onChange={(e) => setAdminFeeText(formatNumberInput(e.target.value))}
                placeholder="0"
                className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm taksa-num text-ink"
              />
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <label htmlFor="tx-amount" className="text-xs font-medium text-muted">
                Nominal ({currency})
              </label>
              <div className="taksa-card flex items-center gap-2 px-4 py-3">
                <span className="text-lg font-medium text-muted">{currency === 'IDR' ? 'Rp' : currency}</span>
                <input
                  id="tx-amount"
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  value={amountText}
                  onChange={(e) => {
                    setAmountText(formatNumberInput(e.target.value));
                    setFormError(null);
                  }}
                  placeholder="0"
                  className="w-full bg-transparent text-3xl font-semibold taksa-num text-ink focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                {QUICK_AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleQuickIncrement(val)}
                    className="min-h-[40px] rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium taksa-num text-ink hover:border-[#8538FD] active:scale-95 transition-[transform,border-color]"
                  >
                    +{val / 1000}rb
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">Dompet</span>
              <div className="flex gap-2 overflow-x-auto taksa-no-scrollbar pb-1">
                {wallets.map((w) => {
                  const selected = walletId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWalletId(w.id)}
                      className={`shrink-0 min-h-[42px] px-3.5 rounded-full border text-xs font-medium flex items-center gap-2 transition-colors ${
                        selected
                          ? 'taksa-cta-pill border-transparent'
                          : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-ink'
                      }`}
                    >
                      <WalletAvatar wallet={w} size="sm" />
                      <span>{w.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">Kategori</span>
              <div className="grid grid-cols-4 gap-2">
                {activeCategories.map((cat) => {
                  const selected = categoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`min-h-[66px] p-2 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-center transition-colors ${
                        selected
                          ? 'bg-[#8538FD]/18 border-[#8538FD] text-ink'
                          : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                      }`}
                    >
                      <CategoryIcon name={cat.icon} size={18} color={selected ? '#B28DFF' : cat.color} />
                      <span className="text-[11px] font-medium leading-tight line-clamp-1">
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="tx-date" className="block text-xs text-muted mb-1">
              Tanggal
            </label>
            <input
              id="tx-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="tx-time" className="block text-xs text-muted mb-1">
              Jam
            </label>
            <input
              id="tx-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink"
            />
          </div>
        </div>

        <div>
          <label htmlFor="tx-note" className="block text-xs text-muted mb-1">
            Catatan singkat (opsional)
          </label>
          <input
            id="tx-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Misal: Kopi pagi atau bayar listrik"
            maxLength={120}
            className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
          />
        </div>

        {formError ? (
          <p role="alert" className="text-xs font-medium text-danger bg-danger/10 rounded-xl px-3.5 py-2.5">
            {formError}
          </p>
        ) : null}

        {/* Behance Signature Pill CTA with Right Chevron Well */}
        <ActionButton
          type="submit"
          loading={saveAction.busy}
          disabled={deleteAction.busy}
          loadingLabel={
            editingTransaction
              ? 'Menyimpan perubahan...'
              : type === 'transfer'
                ? 'Memproses transfer...'
                : 'Menyimpan transaksi...'
          }
          rightBadge={<CaretDoubleRight size={18} weight="bold" />}
          className="w-full min-h-[54px] text-sm px-14"
        >
          {editingTransaction
            ? 'Simpan Perubahan'
            : type === 'transfer'
              ? 'Simpan Transfer'
              : 'Simpan Transaksi'}
        </ActionButton>

        {editingTransaction ? (
          <ActionButton
            type="button"
            variant="danger"
            loading={deleteAction.busy}
            disabled={saveAction.busy}
            loadingLabel="Menghapus transaksi..."
            onClick={() => void handleDeleteCurrent()}
            className="w-full min-h-[46px] text-xs"
          >
            <Trash size={15} weight="duotone" aria-hidden="true" />
            Hapus Transaksi
          </ActionButton>
        ) : null}
      </form>
    </BottomSheet>
  );
}
