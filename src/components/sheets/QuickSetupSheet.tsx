import { useState, type FormEvent } from 'react';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { useTaksa } from '../../hooks/useTaksaStore';
import { formatNumberInput, parseNumberInput } from '../../utils/format';
import { ActionButton } from '../ui/ActionButton';
import { BottomSheet } from '../ui/BottomSheet';

export function QuickSetupSheet() {
  const { settings, activeBook, completeOnboarding } = useTaksa();
  const [bookName, setBookName] = useState(activeBook?.name ?? 'Pribadi');
  const [balanceText, setBalanceText] = useState('');
  const [activeIntent, setActiveIntent] = useState<'save' | 'skip' | null>(null);
  const setupAction = useAsyncAction();

  const open = Boolean(settings && !settings.onboardingCompleted);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setActiveIntent('save');
    try {
      await setupAction.run(() => completeOnboarding(bookName, parseNumberInput(balanceText)));
    } finally {
      setActiveIntent(null);
    }
  };

  const handleSkip = async () => {
    setActiveIntent('skip');
    try {
      await setupAction.run(() => completeOnboarding());
    } finally {
      setActiveIntent(null);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => void handleSkip()}
      busy={setupAction.busy}
      title="Mulai Buku Kas Taksa"
      subtitle="Setup kilat 1 langkah, bisa langsung dilewati"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
        <p className="text-sm text-muted leading-relaxed">
          Seluruh catatan tersimpan 100% di perangkat Anda tanpa akun atau koneksi internet.
        </p>

        <div>
          <label htmlFor="setup-book-name" className="block text-xs text-muted mb-1">
            Nama Buku Kas Pertama
          </label>
          <input
            id="setup-book-name"
            type="text"
            disabled={setupAction.busy}
            value={bookName}
            onChange={(e) => setBookName(e.target.value)}
            placeholder="Pribadi"
            maxLength={40}
            className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm font-medium text-ink disabled:opacity-60"
          />
        </div>

        <div>
          <label htmlFor="setup-balance" className="block text-xs text-muted mb-1">
            Saldo Awal Dompet Tunai (opsional)
          </label>
          <div className="flex items-center gap-2 rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5">
            <span className="text-sm font-semibold text-muted">Rp</span>
            <input
              id="setup-balance"
              type="text"
              inputMode="numeric"
              disabled={setupAction.busy}
              value={balanceText}
              onChange={(e) => setBalanceText(formatNumberInput(e.target.value))}
              placeholder="0"
              className="w-full min-h-[48px] bg-transparent text-lg font-semibold taksa-num text-ink focus:outline-none disabled:opacity-60"
            />
          </div>
        </div>

        <div className="flex items-center gap-2.5 pt-1">
          <ActionButton
            type="button"
            variant="secondary"
            loading={setupAction.busy && activeIntent === 'skip'}
            disabled={setupAction.busy}
            loadingLabel="Melewati..."
            onClick={() => void handleSkip()}
            className="flex-1 min-h-[48px] text-sm"
          >
            Lewati
          </ActionButton>
          <ActionButton
            type="submit"
            loading={setupAction.busy && activeIntent === 'save'}
            disabled={setupAction.busy}
            loadingLabel="Menyiapkan..."
            className="flex-1 min-h-[48px] text-sm"
          >
            Mulai Catat
          </ActionButton>
        </div>
      </form>
    </BottomSheet>
  );
}
