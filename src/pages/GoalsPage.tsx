import { useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight, PiggyBank, Plus } from '@phosphor-icons/react';
import { todayIsoLocal } from '../data/defaultSeeds';
import { useAsyncAction } from '../hooks/useAsyncAction';
import { useTaksa } from '../hooks/useTaksaStore';
import type { SavingsGoal } from '../types/finance';
import { formatMoney, formatNumberInput, formatShortDate, parseNumberInput } from '../utils/format';
import { SegmentedProgressBar } from '../components/charts/SegmentedProgressBar';
import { ActionButton } from '../components/ui/ActionButton';
import { BottomSheet } from '../components/ui/BottomSheet';
import { TaksaSelect } from '../components/ui/TaksaSelect';
import { WalletAvatar } from '../components/wallet/WalletAvatar';

function computeGoalPace(goal: SavingsGoal): {
  remainingMonths: number;
  monthlyDeposit: number;
} | null {
  if (!goal.deadlineDate) return null;
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
  if (remaining === 0) return { remainingMonths: 0, monthlyDeposit: 0 };
  const now = new Date(todayIsoLocal());
  const due = new Date(goal.deadlineDate);
  const diffMonths =
    (due.getFullYear() - now.getFullYear()) * 12 + (due.getMonth() - now.getMonth());
  const remainingMonths = Math.max(1, diffMonths);
  return {
    remainingMonths,
    monthlyDeposit: Math.ceil(remaining / remainingMonths),
  };
}

export function GoalsPage() {
  const { settings, activeBook, wallets, goals, createGoal, adjustGoal } = useTaksa();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [targetText, setTargetText] = useState('');
  const [currentText, setCurrentText] = useState('');
  const [deadline, setDeadline] = useState('');

  const [adjustGoalItem, setAdjustGoalItem] = useState<{ goal: SavingsGoal; mode: 'deposit' | 'withdraw' } | null>(null);
  const [deltaText, setDeltaText] = useState('');
  const [syncWallet, setSyncWallet] = useState(true);
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');
  const createGoalAction = useAsyncAction();
  const adjustGoalAction = useAsyncAction();

  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const targetAmount = parseNumberInput(targetText);
    if (!name.trim() || targetAmount <= 0 || createGoalAction.busy) return;
    const created = await createGoalAction.run(async () => {
      await createGoal({
        name,
        targetAmount,
        currentAmount: parseNumberInput(currentText),
        deadlineDate: deadline || null,
        icon: 'PiggyBank',
        color: '#8538FD',
      });
      return true;
    });
    if (created) {
      setName('');
      setTargetText('');
      setCurrentText('');
      setDeadline('');
      setCreateOpen(false);
    }
  };

  const handleAdjust = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjustGoalItem || adjustGoalAction.busy) return;
    const amt = parseNumberInput(deltaText);
    if (amt <= 0) return;
    const signed = adjustGoalItem.mode === 'deposit' ? amt : -amt;
    const done = await adjustGoalAction.run(async () => {
      await adjustGoal(
        adjustGoalItem.goal.id,
        signed,
        syncWallet ? (walletId || wallets[0]?.id || null) : null,
      );
      return true;
    });
    if (done) {
      setDeltaText('');
      setAdjustGoalItem(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3 pt-1">
        <h1 className="taksa-title text-[34px] text-ink">
          <span className="block">Target</span>
          <span className="block taksa-title-muted">Tabungan</span>
        </h1>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="taksa-cta-pill min-h-[42px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          <Plus size={15} weight="bold" aria-hidden="true" />
          Target
        </button>
      </div>

      {goals.length === 0 ? (
        <div className="taksa-card p-6 text-center flex flex-col items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-surface-alt flex items-center justify-center text-primary">
            <PiggyBank size={22} weight="duotone" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-ink">Belum ada kantong target</p>
          <p className="text-xs text-muted max-w-[280px]">
            Buat kantong dana darurat, perangkat kerja, atau modal usaha dan pantau progresnya.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="min-h-[46px] px-5 rounded-full bg-[#8538FD] text-white text-sm font-semibold"
          >
            Buat Target Pertama
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          {goals.map((goal) => {
            const pct = Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100));
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const pace = computeGoalPace(goal);
            const suggestedDeposit =
              pace && pace.monthlyDeposit > 0 && remaining > 0
                ? Math.min(remaining, pace.monthlyDeposit)
                : null;

            return (
              <div key={goal.id} className="taksa-card p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-ink truncate">{goal.name}</p>
                    <p className="taksa-num text-xs text-muted mt-0.5">
                      {formatMoney(goal.currentAmount, currency, { masked })} dari{' '}
                      {formatMoney(goal.targetAmount, currency, { masked })}
                    </p>
                  </div>
                  <span
                    className={`taksa-num text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                      goal.status === 'completed'
                        ? 'bg-success/15 text-success'
                        : 'bg-[#8538FD]/18 text-primary'
                    }`}
                  >
                    {pct}%
                  </span>
                </div>

                <SegmentedProgressBar
                  percent={pct}
                  segments={24}
                  ariaLabel={`Progres target ${goal.name}`}
                />

                <div className="flex items-center justify-between gap-2 text-xs text-muted flex-wrap taksa-num">
                  <span>Sisa: {formatMoney(remaining, currency, { masked })}</span>
                  {goal.deadlineDate ? (
                    <span>
                      Tenggat {formatShortDate(goal.deadlineDate)}
                      {pace && pace.remainingMonths > 0
                        ? ` · Sisa ${pace.remainingMonths} bln`
                        : ''}
                      {pace && pace.monthlyDeposit > 0
                        ? ` · ~${formatMoney(pace.monthlyDeposit, currency, { masked, compact: true })}/bln`
                        : ''}
                    </span>
                  ) : null}
                </div>

                {goal.status !== 'completed' && suggestedDeposit !== null ? (
                  <button
                    type="button"
                    onClick={() => {
                      setWalletId(wallets[0]?.id ?? '');
                      setDeltaText(formatNumberInput(String(suggestedDeposit)));
                      setAdjustGoalItem({ goal, mode: 'deposit' });
                    }}
                    className="min-h-[42px] px-3.5 rounded-2xl bg-[#8538FD]/14 border border-[#8538FD]/30 text-xs font-semibold text-primary hover:bg-[#8538FD]/20 active:scale-[0.99] transition-[background-color,transform] flex items-center justify-between gap-2 taksa-num"
                  >
                    <span>Sisihkan sesuai target bulan ini</span>
                    <span>
                      + {formatMoney(suggestedDeposit, currency, { masked, compact: true })}
                    </span>
                  </button>
                ) : null}

                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--taksa-border-subtle)]">
                  <button
                    type="button"
                    onClick={() => {
                      setWalletId(wallets[0]?.id ?? '');
                      setDeltaText('');
                      setAdjustGoalItem({ goal, mode: 'deposit' });
                    }}
                    className="taksa-cta-pill min-h-[44px] rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <ArrowDownLeft size={15} weight="bold" aria-hidden="true" />
                    Setor
                  </button>
                  <button
                    type="button"
                    disabled={goal.currentAmount <= 0}
                    onClick={() => {
                      setWalletId(wallets[0]?.id ?? '');
                      setDeltaText('');
                      setAdjustGoalItem({ goal, mode: 'withdraw' });
                    }}
                    className="min-h-[44px] rounded-full bg-surface-alt text-ink text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <ArrowUpRight size={15} weight="bold" aria-hidden="true" />
                    Tarik
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        busy={createGoalAction.busy}
        title="Target Tabungan Baru"
      >
        <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-4">
          <div>
            <label htmlFor="g-name" className="block text-xs text-muted mb-1">
              Nama Target
            </label>
            <input
              id="g-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Misal: Dana Darurat"
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="g-target" className="block text-xs text-muted mb-1">
                Nominal Target
              </label>
              <input
                id="g-target"
                type="text"
                inputMode="numeric"
                required
                value={targetText}
                onChange={(e) => setTargetText(formatNumberInput(e.target.value))}
                placeholder="5.000.000"
                className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm font-semibold taksa-num text-ink"
              />
            </div>
            <div>
              <label htmlFor="g-current" className="block text-xs text-muted mb-1">
                Sudah Terkumpul
              </label>
              <input
                id="g-current"
                type="text"
                inputMode="numeric"
                value={currentText}
                onChange={(e) => setCurrentText(formatNumberInput(e.target.value))}
                placeholder="0"
                className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm font-semibold taksa-num text-ink"
              />
            </div>
          </div>
          <div>
            <label htmlFor="g-due" className="block text-xs text-muted mb-1">
              Tenggat Waktu (opsional)
            </label>
            <input
              id="g-due"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>
          <ActionButton
            type="submit"
            loading={createGoalAction.busy}
            loadingLabel="Menyimpan target..."
            className="w-full min-h-[50px] text-sm"
          >
            Simpan Target
          </ActionButton>
        </form>
      </BottomSheet>

      <BottomSheet
        open={adjustGoalItem !== null}
        onClose={() => setAdjustGoalItem(null)}
        busy={adjustGoalAction.busy}
        title={adjustGoalItem?.mode === 'deposit' ? 'Setor ke Target' : 'Tarik dari Target'}
        subtitle={adjustGoalItem?.goal.name}
      >
        <form onSubmit={(e) => void handleAdjust(e)} className="flex flex-col gap-4">
          <div>
            <label htmlFor="g-delta" className="block text-xs text-muted mb-1">
              Nominal ({currency})
            </label>
            <input
              id="g-delta"
              type="text"
              inputMode="numeric"
              required
              value={deltaText}
              onChange={(e) => setDeltaText(formatNumberInput(e.target.value))}
              placeholder="250.000"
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
            Catat mutasi otomatis ke saldo dompet
          </label>

          {syncWallet ? (
            <div>
              <label htmlFor="g-wallet" className="block text-xs text-muted mb-1">
                Pilih Dompet
              </label>
              <TaksaSelect
                id="g-wallet"
                label="Pilih Dompet"
                sheetTitle="Pilih Dompet Sumber"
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

          <ActionButton
            type="submit"
            loading={adjustGoalAction.busy}
            loadingLabel={adjustGoalItem?.mode === 'deposit' ? 'Mencatat setoran...' : 'Mencatat penarikan...'}
            className="w-full min-h-[50px] text-sm"
          >
            Simpan
          </ActionButton>
        </form>
      </BottomSheet>
    </div>
  );
}
