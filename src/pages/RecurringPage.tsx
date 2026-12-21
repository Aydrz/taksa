import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Bell, CalendarCheck, Check, Pause, Play, Plus, Repeat, Trash, X } from '@phosphor-icons/react';
import { todayIsoLocal } from '../data/defaultSeeds';
import {
  computeSubscriptionAudit,
  dismissSubCandidateKey,
  readDismissedSubCandidates,
} from '../data/subscriptionAudit';
import { useAsyncAction, useKeyedAsyncAction } from '../hooks/useAsyncAction';
import { useTaksa } from '../hooks/useTaksaStore';
import type {
  CategoryType,
  DetectedSubscriptionCandidate,
  RecurringFrequency,
  RecurringMode,
} from '../types/finance';
import { formatMoney, formatNumberInput, formatShortDate, parseNumberInput } from '../utils/format';
import { ActionButton, LoadingSpinner } from '../components/ui/ActionButton';
import { BottomSheet } from '../components/ui/BottomSheet';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { TaksaSelect } from '../components/ui/TaksaSelect';
import { WalletAvatar } from '../components/wallet/WalletAvatar';

const FREQ_LABEL: Record<RecurringFrequency, string> = {
  daily: 'Harian',
  weekly: 'Mingguan',
  monthly: 'Bulanan',
};

export function RecurringPage() {
  const {
    settings,
    activeBook,
    wallets,
    categories,
    transactions,
    recurringRules,
    createRecurringRule,
    toggleRecurringRule,
    deleteRecurringRule,
    confirmReminder,
  } = useTaksa();

  const [dismissedKeys, setDismissedKeys] = useState<string[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<CategoryType>('expense');
  const [amountText, setAmountText] = useState('');
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [mode, setMode] = useState<RecurringMode>('reminder');
  const [nextRunDate, setNextRunDate] = useState(todayIsoLocal());
  const saveRuleAction = useAsyncAction();
  const rowAction = useKeyedAsyncAction();

  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const todayISO = todayIsoLocal();

  const filteredCats = useMemo(
    () => categories.filter((c) => !c.isArchived && c.type === type),
    [categories, type],
  );
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  useEffect(() => {
    void readDismissedSubCandidates().then(setDismissedKeys);
  }, []);

  const audit = useMemo(
    () =>
      computeSubscriptionAudit(
        transactions,
        recurringRules,
        categories,
        activeBook?.id ?? '',
        todayISO,
        dismissedKeys,
      ),
    [activeBook?.id, categories, dismissedKeys, recurringRules, todayISO, transactions],
  );

  const handleTrackCandidate = async (cand: DetectedSubscriptionCandidate) => {
    const fallbackWallet = wallets.some((w) => w.id === cand.walletId)
      ? cand.walletId
      : wallets[0]?.id ?? '';
    const fallbackCat =
      cand.categoryId && categories.some((c) => c.id === cand.categoryId)
        ? cand.categoryId
        : categories.find((c) => !c.isArchived && c.type === 'expense')?.id ?? '';
    if (!fallbackWallet || !fallbackCat) return;

    await createRecurringRule({
      title: cand.title,
      type: 'expense',
      amount: cand.avgAmount,
      walletId: fallbackWallet,
      categoryId: fallbackCat,
      frequency: 'monthly',
      dayOfMonth: cand.typicalDay,
      mode: 'reminder',
      nextRunDate: cand.nextEstimatedDate,
    });
  };

  const handleDismissCandidate = async (key: string) => {
    const next = await dismissSubCandidateKey(key);
    setDismissedKeys(next);
  };

  const openNew = () => {
    setTitle('');
    setType('expense');
    setAmountText('');
    setWalletId(wallets[0]?.id ?? '');
    setCategoryId(categories.find((c) => !c.isArchived && c.type === 'expense')?.id ?? '');
    setFrequency('monthly');
    setMode('reminder');
    setNextRunDate(todayIsoLocal());
    setSheetOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saveRuleAction.busy) return;
    const amount = parseNumberInput(amountText);
    const chosenCat = categoryId || filteredCats[0]?.id;
    const chosenWallet = walletId || wallets[0]?.id;
    if (!title.trim() || amount <= 0 || !chosenCat || !chosenWallet) return;

    const dayOfMonth = Number(nextRunDate.slice(8, 10)) || 1;
    const saved = await saveRuleAction.run(async () => {
      await createRecurringRule({
        title,
        type,
        amount,
        walletId: chosenWallet,
        categoryId: chosenCat,
        frequency,
        dayOfMonth,
        mode,
        nextRunDate,
      });
      return true;
    });
    if (saved) {
      setSheetOpen(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3 pt-1">
        <h1 className="taksa-title text-[34px] text-ink">
          <span className="block">Transaksi</span>
          <span className="block taksa-title-muted">Rutin</span>
        </h1>
        <button
          type="button"
          onClick={openNew}
          className="taksa-cta-pill min-h-[42px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          <Plus size={15} weight="bold" aria-hidden="true" />
          Jadwal
        </button>
      </div>

      {/* Fixed Monthly Burden & Subscription Audit Summary */}
      <section aria-label="Audit langganan dan biaya tetap bulanan" className="taksa-card p-4 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted">Beban Tetap Bulanan (Aktif)</p>
            <p className="taksa-num text-[26px] font-semibold text-ink leading-tight mt-0.5">
              {formatMoney(audit.monthlyFixedExpense, currency, { masked })}
            </p>
            <p className="taksa-num text-[11.5px] text-muted mt-0.5">
              {audit.activeExpenseRuleCount} tagihan terjadwal
              {audit.monthlyFixedIncome > 0
                ? ` · Pemasukan tetap ${formatMoney(audit.monthlyFixedIncome, currency, { masked, compact: true })}/bln`
                : ''}
            </p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] flex items-center justify-center text-primary shrink-0">
            <CalendarCheck size={19} weight="duotone" aria-hidden="true" />
          </span>
        </div>

        {audit.detectedCandidates.length > 0 ? (
          <div className="pt-2.5 border-t border-[var(--taksa-border-subtle)] flex items-center justify-between gap-2 text-xs">
            <span className="text-muted">
              Terdeteksi {audit.detectedCandidates.length} potensi langganan belum dicatat
            </span>
            <span className="taksa-num font-semibold text-warning shrink-0">
              +{formatMoney(audit.detectedMonthlyEstimate, currency, { masked, compact: true })}/bln
            </span>
          </div>
        ) : null}
      </section>

      {/* Upcoming H-1 .. H-3 Bill Alerts */}
      {audit.upcomingH1Alerts.length > 0 ? (
        <section aria-label="Pengingat tagihan mendekati jatuh tempo" className="flex flex-col gap-2">
          <h2 className="text-xs font-semibold text-ink flex items-center gap-1.5 px-0.5">
            <Bell size={14} weight="duotone" className="text-warning" aria-hidden="true" />
            Mendekati Jatuh Tempo (H-1 s.d. H-3)
          </h2>
          <div className="taksa-card overflow-hidden divide-y divide-[var(--taksa-border-subtle)]">
            {audit.upcomingH1Alerts.map(({ rule, daysUntil }) => (
              <div key={rule.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink truncate">{rule.title}</p>
                  <p className="taksa-num text-[11.5px] text-muted">
                    {daysUntil === 1 ? 'Jatuh tempo besok (H-1)' : `${daysUntil} hari lagi`} ·{' '}
                    {formatShortDate(rule.nextRunDate)}
                  </p>
                </div>
                <span className="taksa-num text-sm font-semibold text-warning shrink-0">
                  {formatMoney(rule.amount, currency, { masked })}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Auto-Detected Subscriptions & Fixed Bills from Local History */}
      {audit.detectedCandidates.length > 0 ? (
        <section aria-label="Langganan terdeteksi dari riwayat" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-semibold text-ink">Terdeteksi dari Riwayat</h2>
            <span className="text-[11px] text-muted">100% analisis lokal</span>
          </div>
          <div className="taksa-card overflow-hidden divide-y divide-[var(--taksa-border-subtle)]">
            {audit.detectedCandidates.map((cand) => {
              const busy = rowAction.isBusy(`track-${cand.key}`);
              const cat = cand.categoryId ? categoryMap.get(cand.categoryId) : null;
              return (
                <div key={cand.key} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{cand.title}</p>
                    <p className="taksa-num text-[11.5px] text-muted truncate mt-0.5">
                      ~{formatMoney(cand.avgAmount, currency, { masked })}/bln · {cand.reason}
                      {cat ? ` · ${cat.name}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void rowAction.run(`track-${cand.key}`, () => handleTrackCandidate(cand))
                      }
                      className="taksa-cta-pill min-h-[36px] px-3 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1 active:scale-95 disabled:opacity-60"
                    >
                      {busy ? <LoadingSpinner size={12} /> : <Check size={13} weight="bold" aria-hidden="true" />}
                      <span>Jadikan Rutin</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Abaikan deteksi ${cand.title}`}
                      onClick={() => void handleDismissCandidate(cand.key)}
                      className="w-9 h-9 rounded-[10px] bg-surface-alt flex items-center justify-center text-muted hover:text-ink"
                    >
                      <X size={14} weight="bold" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {recurringRules.length === 0 ? (
        <div className="taksa-card p-6 text-center flex flex-col items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-surface-alt flex items-center justify-center text-primary">
            <Repeat size={21} weight="duotone" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-ink">Belum ada jadwal rutin</p>
          <p className="text-xs text-muted max-w-[280px]">
            Atur tagihan listrik, internet, kos, atau gaji rutin agar tercatat tepat waktu tanpa ganda.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="min-h-[46px] px-5 rounded-full bg-[#8538FD] text-white text-sm font-semibold"
          >
            Buat Jadwal Rutin
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {recurringRules.map((rule) => {
            const isDue = rule.isActive && rule.nextRunDate <= todayISO;
            return (
              <div key={rule.id} className="taksa-card p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-ink truncate">{rule.title}</p>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface-alt text-muted">
                        {FREQ_LABEL[rule.frequency]} · {rule.mode === 'auto' ? 'Otomatis' : 'Pengingat'}
                      </span>
                    </div>
                    <p className="text-xs text-muted mt-1">
                      Berikutnya: <strong className="text-ink">{formatShortDate(rule.nextRunDate)}</strong> ·{' '}
                      {walletMap.get(rule.walletId)?.name ?? 'Dompet'}
                    </p>
                  </div>
                  <p
                    className={`taksa-num text-sm font-semibold shrink-0 ${
                      rule.type === 'income' ? 'text-success' : 'text-danger'
                    }`}
                  >
                    {formatMoney(rule.type === 'income' ? rule.amount : -rule.amount, currency, {
                      masked,
                      signed: true,
                    })}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--taksa-border-subtle)]">
                  {isDue && rule.mode === 'reminder' ? (
                    <button
                      type="button"
                      disabled={rowAction.isBusy(`confirm-${rule.id}`)}
                      aria-busy={rowAction.isBusy(`confirm-${rule.id}`) || undefined}
                      onClick={() => void rowAction.run(`confirm-${rule.id}`, () => confirmReminder(rule.id))}
                      className="taksa-cta-pill min-h-[40px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 disabled:opacity-60"
                    >
                      {rowAction.isBusy(`confirm-${rule.id}`) ? (
                        <LoadingSpinner size={14} />
                      ) : (
                        <Bell size={14} weight="duotone" aria-hidden="true" />
                      )}
                      <span>{rowAction.isBusy(`confirm-${rule.id}`) ? 'Mencatat...' : 'Catat Sekarang'}</span>
                    </button>
                  ) : (
                    <span className="text-xs text-muted">
                      {rule.isActive ? 'Aktif' : 'Dijeda'}
                    </span>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={rowAction.isBusy(`toggle-${rule.id}`) || rowAction.isBusy(`del-${rule.id}`)}
                      aria-busy={rowAction.isBusy(`toggle-${rule.id}`) || undefined}
                      onClick={() =>
                        void rowAction.run(`toggle-${rule.id}`, () => toggleRecurringRule(rule.id, !rule.isActive))
                      }
                      aria-label={rule.isActive ? `Jeda ${rule.title}` : `Aktifkan ${rule.title}`}
                      className="w-10 h-10 rounded-full bg-surface-alt flex items-center justify-center text-ink active:scale-95 disabled:opacity-50 transition-[transform,opacity]"
                    >
                      {rowAction.isBusy(`toggle-${rule.id}`) ? (
                        <LoadingSpinner size={15} />
                      ) : rule.isActive ? (
                        <Pause size={16} weight="duotone" aria-hidden="true" />
                      ) : (
                        <Play size={16} weight="duotone" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={rowAction.isBusy(`del-${rule.id}`) || rowAction.isBusy(`toggle-${rule.id}`)}
                      aria-busy={rowAction.isBusy(`del-${rule.id}`) || undefined}
                      onClick={() =>
                        void rowAction.run(`del-${rule.id}`, () => deleteRecurringRule(rule.id))
                      }
                      aria-label={`Hapus ${rule.title}`}
                      className="w-10 h-10 rounded-full bg-surface-alt flex items-center justify-center text-muted hover:text-danger active:scale-95 disabled:opacity-50 transition-[transform,opacity,color]"
                    >
                      {rowAction.isBusy(`del-${rule.id}`) ? (
                        <LoadingSpinner size={15} />
                      ) : (
                        <Trash size={16} weight="duotone" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        busy={saveRuleAction.busy}
        title="Jadwal Rutin Baru"
      >
        <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-surface-alt">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  const first = categories.find((c) => !c.isArchived && c.type === t);
                  setCategoryId(first?.id ?? '');
                }}
                className={`min-h-[44px] rounded-xl text-sm font-semibold ${
                  type === t ? 'bg-[#8538FD] text-white' : 'text-muted'
                }`}
              >
                {t === 'expense' ? 'Pengeluaran' : 'Pemasukan'}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="rec-title" className="block text-xs text-muted mb-1">
              Nama Tagihan / Pemasukan
            </label>
            <input
              id="rec-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Misal: Internet Bulanan atau Gaji"
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>

          <div>
            <label htmlFor="rec-amount" className="block text-xs text-muted mb-1">
              Nominal ({currency})
            </label>
            <input
              id="rec-amount"
              type="text"
              inputMode="numeric"
              required
              value={amountText}
              onChange={(e) => setAmountText(formatNumberInput(e.target.value))}
              placeholder="350.000"
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-base font-semibold taksa-num text-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="rec-wallet" className="block text-xs text-muted mb-1">
                Dompet
              </label>
              <TaksaSelect
                id="rec-wallet"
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
            <div>
              <label htmlFor="rec-cat" className="block text-xs text-muted mb-1">
                Kategori
              </label>
              <TaksaSelect
                id="rec-cat"
                label="Kategori"
                sheetTitle="Pilih Kategori"
                value={categoryId}
                onChange={setCategoryId}
                options={filteredCats.map((c) => ({
                  value: c.id,
                  label: c.name,
                  icon: <CategoryIcon name={c.icon} size={16} color={c.color} />,
                }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="rec-freq" className="block text-xs text-muted mb-1">
                Frekuensi
              </label>
              <TaksaSelect
                id="rec-freq"
                label="Frekuensi"
                sheetTitle="Pilih Frekuensi"
                value={frequency}
                onChange={(val) => setFrequency(val as RecurringFrequency)}
                options={[
                  { value: 'daily', label: 'Harian', description: 'Berulang setiap hari' },
                  { value: 'weekly', label: 'Mingguan', description: 'Berulang tiap 7 hari' },
                  { value: 'monthly', label: 'Bulanan', description: 'Berulang tiap tanggal yang sama' },
                ]}
              />
            </div>
            <div>
              <label htmlFor="rec-date" className="block text-xs text-muted mb-1">
                Mulai / Jatuh Tempo
              </label>
              <input
                id="rec-date"
                type="date"
                value={nextRunDate}
                onChange={(e) => setNextRunDate(e.target.value)}
                className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rec-mode" className="block text-xs text-muted mb-1">
              Mode Pencatatan
            </label>
            <TaksaSelect
              id="rec-mode"
              label="Mode Pencatatan"
              sheetTitle="Pilih Mode Pencatatan"
              value={mode}
              onChange={(val) => setMode(val as RecurringMode)}
              options={[
                {
                  value: 'reminder',
                  label: 'Pengingat',
                  description: 'Konfirmasi 1 ketuk di Beranda saat jatuh tempo',
                },
                {
                  value: 'auto',
                  label: 'Otomatis',
                  description: 'Tercatat otomatis di buku kas saat jatuh tempo',
                },
              ]}
            />
          </div>

          <ActionButton
            type="submit"
            loading={saveRuleAction.busy}
            loadingLabel="Menyimpan jadwal..."
            className="w-full min-h-[50px] text-sm"
          >
            Simpan Jadwal
          </ActionButton>
        </form>
      </BottomSheet>
    </div>
  );
}
