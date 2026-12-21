import { useMemo, useState } from 'react';
import {
  Check,
  Checks,
  ClipboardText,
  Sparkle,
  Trash,
} from '@phosphor-icons/react';
import { useAsyncAction, useKeyedAsyncAction } from '../../hooks/useAsyncAction';
import { useTaksa } from '../../hooks/useTaksaStore';
import { formatMoney } from '../../utils/format';
import { ActionButton, LoadingSpinner } from '../ui/ActionButton';
import { BottomSheet } from '../ui/BottomSheet';
import { CategoryIcon } from '../ui/CategoryIcon';
import { TaksaSelect } from '../ui/TaksaSelect';
import { WalletAvatar } from '../wallet/WalletAvatar';

const SAMPLE_BANK_TEXT =
  'myBCA: Transaksi Debit di Tokopedia sebesar Rp129.000 berhasil menggunakan kartu **** 4821.';

export function PendingReviewSheet() {
  const {
    settings,
    activeBook,
    wallets,
    categories,
    pendingCaptures,
    pendingReviewOpen,
    setPendingReviewOpen,
    stageFromNotificationText,
    updatePendingCapture,
    confirmPendingCapture,
    confirmAllPendingCaptures,
    dismissPendingCapture,
  } = useTaksa();

  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);

  const rowAction = useKeyedAsyncAction();
  const confirmAllAction = useAsyncAction();
  const parseAction = useAsyncAction();

  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';

  const activeCategoriesByType = useMemo(() => {
    const expense = categories.filter((c) => !c.isArchived && c.type === 'expense');
    const income = categories.filter((c) => !c.isArchived && c.type === 'income');
    return { expense, income };
  }, [categories]);

  const handleParseText = async () => {
    setPasteError(null);
    const trimmed = pasteText.trim();
    if (!trimmed) {
      setPasteError('Tempel teks notifikasi bank atau e-wallet terlebih dulu.');
      return;
    }
    const added = await parseAction.run(() => stageFromNotificationText(trimmed, 'paste'));
    if (added === 0) {
      setPasteError('Nominal transaksi tidak ditemukan atau pesan berupa kode OTP/keamanan.');
      return;
    }
    setPasteText('');
    setShowPasteBox(false);
  };

  return (
    <BottomSheet
      open={pendingReviewOpen}
      onClose={() => setPendingReviewOpen(false)}
      busy={confirmAllAction.busy || parseAction.busy}
      title="Perlu Dicek"
      subtitle="Konfirmasi transaksi sebelum masuk ke saldo buku kas"
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setPasteError(null);
              setShowPasteBox((prev) => !prev);
            }}
            aria-expanded={showPasteBox}
            className="min-h-[40px] px-3.5 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:border-[#8538FD]/60 transition-colors"
          >
            <ClipboardText size={15} weight="duotone" className="text-primary" aria-hidden="true" />
            <span>{showPasteBox ? 'Tutup Form Tempel' : 'Tempel Notifikasi Bank'}</span>
          </button>

          {pendingCaptures.length > 1 ? (
            <ActionButton
              type="button"
              loading={confirmAllAction.busy}
              loadingLabel="Mengonfirmasi..."
              onClick={() => void confirmAllAction.run(() => confirmAllPendingCaptures())}
              className="min-h-[40px] px-4 text-xs"
            >
              <Checks size={15} weight="bold" aria-hidden="true" />
              Konfirmasi Semua ({pendingCaptures.length})
            </ActionButton>
          ) : null}
        </div>

        {showPasteBox || pendingCaptures.length === 0 ? (
          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="bank-notif-paste" className="text-xs font-medium text-ink">
                Teks notifikasi bank atau e-wallet
              </label>
              <button
                type="button"
                onClick={() => {
                  setPasteText(SAMPLE_BANK_TEXT);
                  setPasteError(null);
                }}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Isi contoh
              </button>
            </div>
            <textarea
              id="bank-notif-paste"
              rows={3}
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value);
                setPasteError(null);
              }}
              placeholder="Tempel teks dari myBCA, Livin, BRImo, wondr, GoPay, OVO, DANA, atau mutasi singkat..."
              className="w-full rounded-xl bg-surface border border-[var(--taksa-border-subtle)] p-3 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-[#8538FD]"
            />
            <p className="text-[11px] text-muted">
              Diproses 100% di perangkat. Pesan OTP atau PIN otomatis dilewati.
            </p>
            {pasteError ? (
              <p role="alert" className="text-xs text-danger">
                {pasteError}
              </p>
            ) : null}
            <ActionButton
              type="button"
              loading={parseAction.busy}
              loadingLabel="Membaca teks..."
              onClick={() => void handleParseText()}
              className="w-full min-h-[44px] text-xs"
            >
              <Sparkle size={14} weight="bold" aria-hidden="true" />
              Baca &amp; Masukkan Antrean
            </ActionButton>
          </div>
        ) : null}

        {pendingCaptures.length === 0 ? (
          <div className="rounded-2xl bg-surface-alt/60 border border-[var(--taksa-border-subtle)] p-5 text-center">
            <p className="text-sm font-medium text-ink">Antrean bersih</p>
            <p className="text-xs text-muted mt-1">
              Tempel teks notifikasi bank, bagikan teks dari aplikasi lain, atau aktifkan tangkap notifikasi di Pengaturan.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {pendingCaptures.map((item) => {
              const busy = rowAction.isBusy(item.id) || confirmAllAction.busy;
              const catOptions =
                item.type === 'income' ? activeCategoriesByType.income : activeCategoriesByType.expense;
              const signed = item.type === 'income' ? item.amount : -item.amount;

              return (
                <article
                  key={item.id}
                  className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-3.5 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink truncate">{item.note}</p>
                      <p className="text-[11px] text-muted mt-0.5 truncate">
                        {item.sourceLabel ? `${item.sourceLabel} · ` : ''}
                        {item.date} {item.time}
                      </p>
                    </div>
                    <p
                      className={`taksa-num text-sm font-semibold shrink-0 ${
                        item.type === 'income' ? 'text-success' : 'text-danger'
                      }`}
                    >
                      {formatMoney(signed, currency, { masked, signed: true })}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {item.type !== 'transfer' ? (
                      <TaksaSelect
                        ariaLabel={`Pilih kategori untuk ${item.note}`}
                        sheetTitle="Pilih Kategori"
                        value={item.categoryId ?? catOptions[0]?.id ?? ''}
                        onChange={(val) => void updatePendingCapture(item.id, { categoryId: val })}
                        disabled={busy}
                        options={catOptions.map((c) => ({
                          value: c.id,
                          label: c.name,
                          icon: <CategoryIcon name={c.icon} size={15} color={c.color} />,
                        }))}
                      />
                    ) : null}

                    <TaksaSelect
                      ariaLabel={`Pilih dompet untuk ${item.note}`}
                      sheetTitle="Pilih Dompet"
                      value={item.walletId}
                      onChange={(val) => void updatePendingCapture(item.id, { walletId: val })}
                      disabled={busy}
                      options={wallets.map((w) => ({
                        value: w.id,
                        label: w.name,
                        icon: <WalletAvatar wallet={w} size="sm" />,
                      }))}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--taksa-border-subtle)]/70">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void rowAction.run(item.id, () => dismissPendingCapture(item.id))}
                      className="min-h-[38px] px-3 rounded-full text-xs font-medium text-muted hover:text-danger hover:bg-danger/10 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <Trash size={14} weight="regular" aria-hidden="true" />
                      Abaikan
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-busy={busy || undefined}
                      onClick={() => void rowAction.run(item.id, () => confirmPendingCapture(item.id))}
                      className="taksa-cta-pill min-h-[38px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform disabled:opacity-60"
                    >
                      {busy ? <LoadingSpinner size={13} /> : <Check size={14} weight="bold" aria-hidden="true" />}
                      Benar
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
