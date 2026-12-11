import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle, HandCoins, Plus } from '@phosphor-icons/react';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { useTaksa } from '../hooks/useTaksaStore';
import type { Debt, DebtKind } from '../types/finance';
import { formatMoney, formatNumberInput, formatShortDate, parseNumberInput } from '../utils/format';
import { SegmentedProgressBar } from '../components/charts/SegmentedProgressBar';
import { ActionButton } from '../components/ui/ActionButton';
import { BottomSheet } from '../components/ui/BottomSheet';
import { TaksaSelect } from '../components/ui/TaksaSelect';
import { WalletAvatar } from '../components/wallet/WalletAvatar';

export function DebtsPage() {
  const { settings, activeBook, wallets, debts, createDebt, recordDebtPayment } = useTaksa();
  const [tab, setTab] = useState<DebtKind>('payable');
  const [createOpen, setCreateOpen] = useState(false);
  const [personName, setPersonName] = useState('');
  const [principalText, setPrincipalText] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');

  const [payingDebt, setPayingDebt] = useState<Debt | null>(null);
  const [payAmountText, setPayAmountText] = useState('');
  const [payNote, setPayNote] = useState('');
  const [syncWallet, setSyncWallet] = useState(true);
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');
  const createDebtAction = useAsyncAction();
  const payDebtAction = useAsyncAction();

  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';

  const visibleDebts = useMemo(
    () =>
      debts
        .filter((d) => d.kind === tab)
        .sort((a, b) => (a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === 'open' ? -1 : 1)),
    [debts, tab],
  );

  const openTotal = useMemo(
    () =>
      visibleDebts
        .filter((d) => d.status === 'open')
        .reduce((sum, d) => sum + Math.max(0, d.principalAmount - d.paidAmount), 0),
    [visibleDebts],
  );

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const principalAmount = parseNumberInput(principalText);
    if (!personName.trim() || principalAmount <= 0 || createDebtAction.busy) return;
    const created = await createDebtAction.run(async () => {
      await createDebt({
        kind: tab,
        personName,
        principalAmount,
        dueDate: dueDate || null,
        note,
      });
      return true;
    });
    if (created) {
      setPersonName('');
      setPrincipalText('');
      setDueDate('');
      setNote('');
      setCreateOpen(false);
    }
  };

  const handlePay = async (e: FormEvent) => {
    e.preventDefault();
    if (!payingDebt || payDebtAction.busy) return;
    const amount = parseNumberInput(payAmountText);
    if (amount <= 0) return;
    const done = await payDebtAction.run(async () => {
      await recordDebtPayment({
        debtId: payingDebt.id,
        amount,
        walletId: syncWallet ? (walletId || wallets[0]?.id || null) : null,
        syncWallet,
        note: payNote,
      });
      return true;
    });
    if (done) {
      setPayingDebt(null);
      setPayAmountText('');
      setPayNote('');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3 pt-1">
        <h1 className="taksa-title text-[34px] text-ink">
          <span className="block">Utang</span>
          <span className="block taksa-title-muted">Piutang</span>
        </h1>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="taksa-cta-pill min-h-[42px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          <Plus size={15} weight="bold" aria-hidden="true" />
          Catat
        </button>
      </div>

      <div role="tablist" aria-label="Pilih utang atau piutang" className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-surface border border-[var(--taksa-border-subtle)]">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'payable'}
          onClick={() => setTab('payable')}
          className={`min-h-[42px] rounded-full text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-200 ease-[var(--ease-taksa)] active:scale-[0.98] ${
            tab === 'payable' ? 'taksa-cta-pill' : 'text-muted hover:text-ink'
          }`}
        >
          Utang Saya
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'receivable'}
          onClick={() => setTab('receivable')}
          className={`min-h-[42px] rounded-full text-xs font-semibold transition-[background-color,color,box-shadow,transform] duration-200 ease-[var(--ease-taksa)] active:scale-[0.98] ${
            tab === 'receivable' ? 'taksa-cta-pill' : 'text-muted hover:text-ink'
          }`}
        >
          Piutang (Tagihan)
        </button>
      </div>

      <div className="taksa-card p-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted">
            {tab === 'payable' ? 'Total Sisa Kewajiban' : 'Total Sisa Tagihan Klien/Teman'}
          </p>
          <p className="taksa-num text-2xl font-bold text-ink mt-0.5">
            {formatMoney(openTotal, currency, { masked })}
          </p>
        </div>
        <span className="w-11 h-11 rounded-2xl bg-surface-alt flex items-center justify-center text-primary">
          <HandCoins size={21} weight="duotone" aria-hidden="true" />
        </span>
      </div>

      {visibleDebts.length === 0 ? (
        <div className="taksa-card p-6 text-center flex flex-col items-center gap-3">
          <p className="text-sm font-semibold text-ink">
            {tab === 'payable' ? 'Tidak ada catatan utang' : 'Tidak ada catatan piutang'}
          </p>
          <p className="text-xs text-muted max-w-[280px]">
            Catat pinjaman atau tagihan usaha beserta cicilan bertahap hingga status berubah lunas.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="min-h-[46px] px-5 rounded-full bg-[#8538FD] text-white text-sm font-semibold"
          >
            Tambah Catatan
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visibleDebts.map((debt) => {
            const remaining = Math.max(0, debt.principalAmount - debt.paidAmount);
            const pct = Math.min(100, Math.round((debt.paidAmount / debt.principalAmount) * 100));

            return (
              <div key={debt.id} className="taksa-card p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-ink truncate">{debt.personName}</p>
                    <p className="text-xs text-muted mt-0.5">
                      {debt.dueDate ? `Jatuh tempo ${formatShortDate(debt.dueDate)}` : 'Tanpa tenggat'}
                      {debt.note ? ` · ${debt.note}` : ''}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 inline-flex items-center gap-1 ${
                      debt.status === 'paid'
                        ? 'bg-success/15 text-success'
                        : 'bg-warning/15 text-warning'
                    }`}
                  >
                    {debt.status === 'paid' ? (
                      <>
                        <CheckCircle size={14} weight="fill" aria-hidden="true" />
                        Lunas
                      </>
                    ) : (
                      'Berjalan'
                    )}
                  </span>
                </div>

                <SegmentedProgressBar
                  percent={pct}
                  segments={18}
                  ariaLabel={`Progres pelunasan ${debt.personName}`}
                />

                <div className="flex items-center justify-between gap-2 text-xs taksa-num">
                  <span className="text-muted">
                    Terbayar: {formatMoney(debt.paidAmount, currency, { masked })} /{' '}
                    {formatMoney(debt.principalAmount, currency, { masked })}
                  </span>
                  {debt.status === 'open' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setWalletId(wallets[0]?.id ?? '');
                        setPayAmountText(formatNumberInput(String(remaining)));
                        setPayNote('');
                        setPayingDebt(debt);
                      }}
                      className="min-h-[40px] px-4 rounded-full bg-[#8538FD] text-white font-semibold"
                    >
                      Bayar Cicilan
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        busy={createDebtAction.busy}
        title={tab === 'payable' ? 'Catat Utang Baru' : 'Catat Piutang Baru'}
      >
        <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-4">
          <div>
            <label htmlFor="d-person" className="block text-xs text-muted mb-1">
              Nama Pihak
            </label>
            <input
              id="d-person"
              type="text"
              required
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="Misal: Rekan Usaha atau Klien"
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="d-principal" className="block text-xs text-muted mb-1">
              Nominal Pokok ({currency})
            </label>
            <input
              id="d-principal"
              type="text"
              inputMode="numeric"
              required
              value={principalText}
              onChange={(e) => setPrincipalText(formatNumberInput(e.target.value))}
              placeholder="500.000"
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-base font-semibold taksa-num text-ink"
            />
          </div>
          <div>
            <label htmlFor="d-due" className="block text-xs text-muted mb-1">
              Jatuh Tempo (opsional)
            </label>
            <input
              id="d-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="d-note" className="block text-xs text-muted mb-1">
              Catatan (opsional)
            </label>
            <input
              id="d-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Keterangan singkat"
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>
          <ActionButton
            type="submit"
            loading={createDebtAction.busy}
            loadingLabel="Menyimpan catatan..."
            className="w-full min-h-[50px] text-sm"
          >
            Simpan Catatan
          </ActionButton>
        </form>
      </BottomSheet>

      <BottomSheet
        open={payingDebt !== null}
        onClose={() => setPayingDebt(null)}
        busy={payDebtAction.busy}
        title="Catat Cicilan"
        subtitle={payingDebt?.personName}
      >
        <form onSubmit={(e) => void handlePay(e)} className="flex flex-col gap-4">
          <div>
            <label htmlFor="p-amount" className="block text-xs text-muted mb-1">
              Nominal Pembayaran ({currency})
            </label>
            <input
              id="p-amount"
              type="text"
              inputMode="numeric"
              required
              value={payAmountText}
              onChange={(e) => setPayAmountText(formatNumberInput(e.target.value))}
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-lg font-semibold taksa-num text-ink"
            />
          </div>
          <label className="flex items-center gap-2.5 text-xs text-ink min-h-[44px]">
            <input
              type="checkbox"
              checked={syncWallet}
              onChange={(e) => setSyncWallet(e.target.checked)}
              className="w-5 h-5 accent-[#8538FD]"
            />
            Sinkronkan sebagai transaksi dompet
          </label>
          {syncWallet ? (
            <div>
              <label htmlFor="p-wallet" className="block text-xs text-muted mb-1">
                Dompet
              </label>
              <TaksaSelect
                id="p-wallet"
                label="Dompet"
                sheetTitle="Pilih Dompet"
                value={walletId}
                onChange={setWalletId}
                options={wallets.map((w) => ({
                  value: w.id,
                  label: w.name,
                  description: formatMoney(w.currentBalance, currency, { masked }),
                  icon: <WalletAvatar wallet={w} size="sm" />,
                }))}
              />
            </div>
          ) : null}
          <div>
            <label htmlFor="p-note" className="block text-xs text-muted mb-1">
              Catatan cicilan (opsional)
            </label>
            <input
              id="p-note"
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="Misal: Cicilan tahap 1"
              className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>
          <ActionButton
            type="submit"
            loading={payDebtAction.busy}
            loadingLabel="Menyimpan cicilan..."
            className="w-full min-h-[50px] text-sm"
          >
            Simpan Pembayaran
          </ActionButton>
        </form>
      </BottomSheet>
    </div>
  );
}
