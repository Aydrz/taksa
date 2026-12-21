import { useMemo, useState, type FormEvent } from 'react';
import { Lightning, Plus, Trash } from '@phosphor-icons/react';
import { useAsyncAction, useKeyedAsyncAction } from '../../hooks/useAsyncAction';
import { useTaksa } from '../../hooks/useTaksaStore';
import { formatMoney, formatNumberInput, parseNumberInput } from '../../utils/format';
import { ActionButton, LoadingSpinner } from '../ui/ActionButton';
import { BottomSheet } from '../ui/BottomSheet';
import { CategoryIcon } from '../ui/CategoryIcon';
import { TaksaSelect } from '../ui/TaksaSelect';
import { WalletAvatar } from '../wallet/WalletAvatar';

export function QuickPresetsSheet() {
  const {
    presetsSheetOpen,
    setPresetsSheetOpen,
    activeBook,
    settings,
    wallets,
    categories,
    quickPresets,
    createQuickPreset,
    deleteQuickPreset,
  } = useTaksa();

  const [label, setLabel] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amountText, setAmountText] = useState('');
  const [walletId, setWalletId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const saveAction = useAsyncAction();
  const deleteAction = useKeyedAsyncAction();

  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';

  const filteredCategories = useMemo(
    () => categories.filter((c) => !c.isArchived && c.type === type),
    [categories, type],
  );
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const effectiveWalletId = walletId || wallets[0]?.id || '';
  const effectiveCategoryId =
    filteredCategories.some((c) => c.id === categoryId)
      ? categoryId
      : filteredCategories[0]?.id || '';

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (saveAction.busy) return;
    const trimmedLabel = label.trim();
    const amount = parseNumberInput(amountText);
    if (!trimmedLabel) {
      setFormError('Nama preset wajib diisi.');
      return;
    }
    if (amount <= 0) {
      setFormError('Nominal preset harus lebih dari 0.');
      return;
    }
    setFormError(null);
    const saved = await saveAction.run(async () => {
      await createQuickPreset({
        label: trimmedLabel,
        type,
        amount,
        walletId: effectiveWalletId || null,
        categoryId: effectiveCategoryId || null,
        note: note.trim() || trimmedLabel,
      });
      return true;
    });
    if (saved) {
      setLabel('');
      setAmountText('');
      setNote('');
    }
  };

  return (
    <BottomSheet
      open={presetsSheetOpen}
      onClose={() => setPresetsSheetOpen(false)}
      busy={saveAction.busy}
      title="Preset Transaksi 1-Tap"
      subtitle="Catat pengeluaran rutin tak terjadwal cukup satu ketuk"
    >
      <div className="flex flex-col gap-5">
        {/* Existing Presets List */}
        {quickPresets.length > 0 ? (
          <div className="rounded-2xl bg-surface-alt/60 border border-[var(--taksa-border-subtle)] overflow-hidden divide-y divide-[var(--taksa-border-subtle)]">
            {quickPresets.map((preset) => {
              const w = preset.walletId ? walletMap.get(preset.walletId) : wallets[0];
              const cat = preset.categoryId ? catMap.get(preset.categoryId) : null;
              const deleting = deleteAction.isBusy(preset.id);
              return (
                <div key={preset.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-surface border border-[var(--taksa-border-subtle)] flex items-center justify-center shrink-0">
                      <CategoryIcon
                        name={cat?.icon ?? 'Tag'}
                        size={16}
                        color={cat?.color ?? '#8538FD'}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{preset.label}</p>
                      <p className="taksa-num text-[11.5px] text-muted truncate">
                        <span className={preset.type === 'income' ? 'text-success font-medium' : 'text-ink font-medium'}>
                          {formatMoney(preset.type === 'income' ? preset.amount : -preset.amount, currency, {
                            masked,
                            signed: true,
                          })}
                        </span>
                        {w ? ` · ${w.name}` : ''}
                        {cat ? ` · ${cat.name}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={deleting}
                    aria-label={`Hapus preset ${preset.label}`}
                    onClick={() => void deleteAction.run(preset.id, () => deleteQuickPreset(preset.id))}
                    className="w-9 h-9 rounded-xl bg-surface border border-[var(--taksa-border-subtle)] flex items-center justify-center text-muted hover:text-danger active:scale-95 disabled:opacity-50 shrink-0"
                  >
                    {deleting ? (
                      <LoadingSpinner size={14} />
                    ) : (
                      <Trash size={15} weight="duotone" aria-hidden="true" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface-alt/60 border border-[var(--taksa-border-subtle)] p-4 text-center flex flex-col items-center gap-1.5">
            <Lightning size={20} weight="duotone" className="text-muted" aria-hidden="true" />
            <p className="text-xs text-muted">Belum ada preset di buku ini. Tambah preset di bawah.</p>
          </div>
        )}

        {/* Add New Preset Form */}
        <form onSubmit={(e) => void handleAdd(e)} className="flex flex-col gap-3.5 pt-1 border-t border-[var(--taksa-border-subtle)]">
          <p className="text-xs font-semibold text-ink">Tambah Preset Baru</p>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-alt">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                  type === t ? 'bg-ink text-bg' : 'text-muted hover:text-ink'
                }`}
              >
                {t === 'expense' ? 'Pengeluaran' : 'Pemasukan'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="preset-label" className="block text-xs text-muted mb-1">
                Nama Tombol
              </label>
              <input
                id="preset-label"
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Misal: Parkir"
                className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="preset-amount" className="block text-xs text-muted mb-1">
                Nominal ({currency})
              </label>
              <input
                id="preset-amount"
                type="text"
                inputMode="numeric"
                required
                value={amountText}
                onChange={(e) => setAmountText(formatNumberInput(e.target.value))}
                placeholder="2.000"
                className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm font-semibold taksa-num text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="preset-wallet" className="block text-xs text-muted mb-1">
                Dompet
              </label>
              <TaksaSelect
                id="preset-wallet"
                label="Dompet"
                sheetTitle="Pilih Dompet Preset"
                value={effectiveWalletId}
                onChange={setWalletId}
                options={wallets.map((w) => ({
                  value: w.id,
                  label: w.name,
                  description: formatMoney(w.currentBalance, currency, { masked }),
                  icon: <WalletAvatar wallet={w} size="sm" />,
                }))}
              />
            </div>
            <div>
              <label htmlFor="preset-cat" className="block text-xs text-muted mb-1">
                Kategori
              </label>
              <TaksaSelect
                id="preset-cat"
                label="Kategori"
                sheetTitle="Pilih Kategori Preset"
                value={effectiveCategoryId}
                onChange={setCategoryId}
                options={filteredCategories.map((c) => ({
                  value: c.id,
                  label: c.name,
                  icon: <CategoryIcon name={c.icon} size={16} color={c.color} />,
                }))}
              />
            </div>
          </div>

          <div>
            <label htmlFor="preset-note" className="block text-xs text-muted mb-1">
              Catatan Transaksi (opsional)
            </label>
            <input
              id="preset-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: Parkir motor harian"
              className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink"
            />
          </div>

          {formError ? (
            <p role="alert" className="text-xs text-danger">
              {formError}
            </p>
          ) : null}

          <ActionButton
            type="submit"
            loading={saveAction.busy}
            loadingLabel="Menyimpan preset..."
            className="w-full min-h-[46px] text-xs"
          >
            <Plus size={15} weight="bold" aria-hidden="true" />
            Tambah Preset
          </ActionButton>
        </form>
      </div>
    </BottomSheet>
  );
}
