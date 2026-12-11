import { useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react';
import {
  Archive,
  ArrowsLeftRight,
  BookOpen,
  ImageSquare,
  PencilSimple,
  Plus,
  Sparkle,
  Trash,
} from '@phosphor-icons/react';
import {
  detectWalletProviderFromName,
  getWalletProviderById,
  resolveWalletProvider,
  WALLET_PROVIDERS,
  type ProviderGroup,
} from '../data/walletProviders';
import { useAsyncAction, useKeyedAsyncAction } from '../hooks/useAsyncAction';
import { useTaksa } from '../hooks/useTaksaStore';
import type { Wallet, WalletType } from '../types/finance';
import { formatMoney, formatNumberInput, parseNumberInput } from '../utils/format';
import { resizeImageToLogoDataUrl } from '../utils/imageResize';
import { applyEdgeResistance, resolveSwipeDirection } from '../utils/motionMath';
import { ActionButton, LoadingSpinner } from '../components/ui/ActionButton';
import { AnimatedMoney } from '../components/ui/AnimatedMoney';
import { BottomSheet } from '../components/ui/BottomSheet';
import { ProviderLogo } from '../components/wallet/ProviderLogo';
import { WalletAvatar } from '../components/wallet/WalletAvatar';
import { WalletCardVisual } from '../components/wallet/WalletCardVisual';

const WALLET_TYPE_LABEL: Record<WalletType, string> = {
  cash: 'Tunai',
  bank: 'Rekening Bank',
  ewallet: 'E-Wallet',
  savings: 'Tabungan',
  investment: 'Investasi & Emas',
  other: 'Lainnya',
};

const WALLET_COLORS = ['#8538FD', '#39D98A', '#66B2FD', '#E8A43E', '#FF7066'];

const PROVIDER_TABS: Array<{ id: ProviderGroup; label: string }> = [
  { id: 'bank', label: 'Bank' },
  { id: 'digital', label: 'Digital' },
  { id: 'ewallet', label: 'E-Wallet' },
  { id: 'invest', label: 'Investasi' },
  { id: 'cash', label: 'Kas & Kustom' },
];

export function WalletsPage() {
  const {
    settings,
    books,
    activeBook,
    wallets,
    allWallets,
    switchBook,
    createBook,
    createWallet,
    updateWallet,
    openQuickAdd,
  } = useTaksa();

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const swipeRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    startedAt: number;
    lockedAxis: 'x' | 'y' | null;
  }>({ pointerId: null, startX: 0, startY: 0, startedAt: 0, lockedAxis: null });
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [slideDir, setSlideDir] = useState<'next' | 'prev' | 'swap'>('swap');
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);
  const [editingWalletId, setEditingWalletId] = useState<string | null>(null);
  const [wName, setWName] = useState('');
  const [wType, setWType] = useState<WalletType>('bank');
  const [wProvider, setWProvider] = useState<string>('bni');
  const [wProviderLocked, setWProviderLocked] = useState(false);
  const [providerTab, setProviderTab] = useState<ProviderGroup>('bank');
  const [wLastFour, setWLastFour] = useState('');
  const [wCustomLogo, setWCustomLogo] = useState<string | undefined>(undefined);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [wBalance, setWBalance] = useState('');
  const [wColor, setWColor] = useState('#8538FD');

  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  const [bName, setBName] = useState('');
  const [bCurrency, setBCurrency] = useState('IDR');
  const [bInitial, setBInitial] = useState('');
  const saveWalletAction = useAsyncAction();
  const createBookAction = useAsyncAction();
  const logoUploadAction = useAsyncAction({ minDurationMs: 120 });
  const rowAction = useKeyedAsyncAction();

  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const safeIdx = Math.min(selectedIdx, Math.max(0, wallets.length - 1));
  const activeWallet = wallets[safeIdx] ?? null;
  const archivedWallets = allWallets.filter((w) => w.isArchived);

  const visibleProviders = useMemo(
    () => WALLET_PROVIDERS.filter((p) => p.group === providerTab),
    [providerTab],
  );

  const previewWallet: Wallet = useMemo(
    () => ({
      id: 'preview',
      bookId: activeBook?.id ?? 'preview',
      name: wName.trim() || getWalletProviderById(wProvider)?.name || 'Dompet Baru',
      type: wType,
      initialBalance: 0,
      currentBalance: 0,
      color: wColor,
      icon:
        wType === 'cash'
          ? 'Banknote'
          : wType === 'ewallet'
            ? 'Smartphone'
            : wType === 'investment'
              ? 'PiggyBank'
              : 'Landmark',
      provider: wProvider,
      lastFour: wLastFour || undefined,
      customLogoDataUrl: wCustomLogo,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
    }),
    [activeBook?.id, wColor, wCustomLogo, wLastFour, wName, wProvider, wType],
  );

  const openNewWallet = () => {
    setEditingWalletId(null);
    setWName('');
    setWType('bank');
    setWProvider('bni');
    setWProviderLocked(false);
    setProviderTab('bank');
    setWLastFour('');
    setWCustomLogo(undefined);
    setLogoError(null);
    setWBalance('');
    setWColor('#F15A23');
    setWalletSheetOpen(true);
  };

  const openEditWallet = () => {
    if (!activeWallet) return;
    const resolved = resolveWalletProvider(activeWallet);
    setEditingWalletId(activeWallet.id);
    setWName(activeWallet.name);
    setWType(activeWallet.type);
    setWProvider(activeWallet.provider ?? resolved?.id ?? 'custom');
    setWProviderLocked(true);
    setProviderTab(resolved?.group ?? 'cash');
    setWLastFour(activeWallet.lastFour ?? '');
    setWCustomLogo(activeWallet.customLogoDataUrl);
    setLogoError(null);
    setWBalance('');
    setWColor(activeWallet.color);
    setWalletSheetOpen(true);
  };

  const handleSelectProvider = (providerId: string) => {
    setWProvider(providerId);
    setWProviderLocked(true);
    if (providerId === 'custom') {
      setWColor('#8538FD');
      return;
    }
    const spec = getWalletProviderById(providerId);
    if (!spec) return;
    setWType(spec.defaultWalletType);
    setWColor(spec.accentColor);
    const currentTrim = wName.trim();
    const matchesOldPreset = WALLET_PROVIDERS.some((p) => p.name.toLowerCase() === currentTrim.toLowerCase());
    if (!currentTrim || matchesOldPreset) {
      setWName(spec.name);
    }
  };

  const handleNameChange = (nextName: string) => {
    setWName(nextName);
    if (!wProviderLocked) {
      const detected = detectWalletProviderFromName(nextName);
      if (detected) {
        setWProvider(detected.id);
        setWType(detected.defaultWalletType);
        setWColor(detected.accentColor);
        setProviderTab(detected.group);
      }
    }
  };

  const handleLogoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setLogoError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await logoUploadAction.run(async () => {
      try {
        const dataUrl = await resizeImageToLogoDataUrl(file);
        setWCustomLogo(dataUrl);
      } catch (err) {
        setLogoError(err instanceof Error ? err.message : 'Gagal memuat logo gambar.');
      }
    });
  };

  const selectCardIndex = (nextIdx: number) => {
    const bounded = Math.max(0, Math.min(wallets.length - 1, nextIdx));
    if (bounded === safeIdx) return;
    setSlideDir(bounded > safeIdx ? 'next' : 'prev');
    setSelectedIdx(bounded);
  };

  const handleCardPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (wallets.length <= 1 || e.button !== 0) return;
    swipeRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startedAt: performance.now(),
      lockedAxis: null,
    };
  };

  const handleCardPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = swipeRef.current;
    if (s.pointerId !== e.pointerId) return;
    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;
    if (!s.lockedAxis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      if (s.lockedAxis === 'x') {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
      }
    }
    if (s.lockedAxis === 'x') {
      setDragX(applyEdgeResistance(dx, safeIdx, wallets.length));
    }
  };

  const finishCardSwipe = (e: PointerEvent<HTMLDivElement>) => {
    const s = swipeRef.current;
    if (s.pointerId !== e.pointerId) return;
    const dx = e.clientX - s.startX;
    const elapsed = performance.now() - s.startedAt;
    const wasHorizontal = s.lockedAxis === 'x';
    s.pointerId = null;
    s.lockedAxis = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
    setDragX(0);

    if (wasHorizontal) {
      const dir = resolveSwipeDirection(dx, elapsed, safeIdx, wallets.length);
      if (dir === 'next') selectCardIndex(safeIdx + 1);
      if (dir === 'prev') selectCardIndex(safeIdx - 1);
    }
  };

  const handleCardKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (wallets.length <= 1) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectCardIndex(safeIdx + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectCardIndex(safeIdx - 1);
    }
  };

  const handleSaveWallet = async (e: FormEvent) => {
    e.preventDefault();
    if (!wName.trim() || saveWalletAction.busy || logoUploadAction.busy) return;
    const icon =
      wType === 'cash'
        ? 'Banknote'
        : wType === 'bank'
          ? 'Landmark'
          : wType === 'ewallet'
            ? 'Smartphone'
            : wType === 'savings' || wType === 'investment'
              ? 'PiggyBank'
              : 'Wallet';

    const saved = await saveWalletAction.run(async () => {
      if (editingWalletId) {
        await updateWallet(editingWalletId, {
          name: wName,
          type: wType,
          color: wColor,
          icon,
          provider: wProvider,
          lastFour: wLastFour,
          customLogoDataUrl: wCustomLogo ?? '',
        });
      } else {
        await createWallet({
          name: wName,
          type: wType,
          initialBalance: parseNumberInput(wBalance),
          color: wColor,
          icon,
          provider: wProvider,
          lastFour: wLastFour || undefined,
          customLogoDataUrl: wCustomLogo,
        });
      }
      return true;
    });
    if (saved) {
      setWalletSheetOpen(false);
    }
  };

  const handleCreateBook = async (e: FormEvent) => {
    e.preventDefault();
    if (!bName.trim() || createBookAction.busy) return;
    const created = await createBookAction.run(async () => {
      await createBook(bName, bCurrency, 'Briefcase', parseNumberInput(bInitial));
      return true;
    });
    if (created) {
      setBName('');
      setBInitial('');
      setSelectedIdx(0);
      setBookSheetOpen(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Behance Stacked Editorial Two-Tone Title */}
      <h1 className="taksa-title text-[34px] text-ink pt-1">
        <span className="block">Kelola</span>
        <span className="block taksa-title-muted">Dompet</span>
      </h1>

      {/* 1:1 Behance Card Management Deck with Authentic Bank, E-Wallet & Investment Cards */}
      {activeWallet ? (
        <section aria-label="Kartu dompet terpilih" className="flex flex-col items-center gap-5">
          {/* Stacked peeking deck illusion */}
          <div className="w-full flex flex-col items-center">
            {wallets.length > 2 ? (
              <div
                aria-hidden="true"
                className="w-[84%] h-3 rounded-t-2xl bg-white/[0.04] border-t border-x border-white/[0.06] -mb-1.5"
              />
            ) : null}
            {wallets.length > 1 ? (
              <div
                aria-hidden="true"
                className="w-[92%] h-3 rounded-t-2xl bg-white/[0.06] border-t border-x border-white/[0.08] -mb-1.5"
              />
            ) : null}

            <div
              role="region"
              aria-roledescription="carousel"
              aria-label={
                wallets.length > 1
                  ? `Kartu ${activeWallet.name}, ${safeIdx + 1} dari ${wallets.length}. Geser kiri atau kanan untuk ganti kartu`
                  : `Kartu ${activeWallet.name}`
              }
              tabIndex={wallets.length > 1 ? 0 : undefined}
              onPointerDown={handleCardPointerDown}
              onPointerMove={handleCardPointerMove}
              onPointerUp={finishCardSwipe}
              onPointerCancel={finishCardSwipe}
              onKeyDown={handleCardKeyDown}
              className={`w-full touch-pan-y select-none focus-visible:rounded-[24px] ${
                wallets.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              <div
                key={activeWallet.id}
                className={`w-full ${
                  dragging
                    ? ''
                    : slideDir === 'next'
                      ? 'taksa-card-slide-next'
                      : slideDir === 'prev'
                        ? 'taksa-card-slide-prev'
                        : 'taksa-card-swap'
                }`}
                style={{
                  transform:
                    dragX !== 0
                      ? `translate3d(${dragX}px, 0, 0) rotate(${(dragX * 0.022).toFixed(2)}deg)`
                      : undefined,
                  transition: dragging ? 'none' : 'transform 220ms var(--ease-taksa)',
                }}
              >
                <WalletCardVisual
                  wallet={activeWallet}
                  bookName={activeBook?.name}
                  index={safeIdx}
                />
              </div>
            </div>
          </div>

          {/* Pagination indicators */}
          {wallets.length > 1 ? (
            <div className="flex items-center gap-1.5 -mt-1 flex-wrap justify-center" role="tablist" aria-label="Pilih dompet">
              {wallets.map((w, idx) => {
                const isSelected = idx === safeIdx;
                return (
                  <button
                    key={w.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={`Pilih dompet ${w.name}`}
                    onClick={() => selectCardIndex(idx)}
                    className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ease-[var(--ease-taksa)] ${
                      isSelected ? 'w-6 bg-ink' : 'w-1.5 bg-border hover:bg-muted'
                    }`}
                  />
                );
              })}
            </div>
          ) : null}

          {/* Centered Available Balance BELOW the Card (smoothly rolls on card swipe) */}
          <div className="flex flex-col items-center text-center gap-1">
            <span className="text-xs font-normal text-muted">Saldo Tersedia</span>
            <p className="taksa-num text-[34px] font-semibold tracking-[-0.03em] leading-none text-ink">
              <AnimatedMoney value={activeWallet.currentBalance} currency={currency} masked={masked} />
            </p>
          </div>

          {/* 4 Large Matte Circular Action Buttons */}
          <div className="grid grid-cols-4 gap-3.5 w-full max-w-[340px]">
            <button
              type="button"
              onClick={openNewWallet}
              className="flex flex-col items-center gap-2 text-[11.5px] text-muted hover:text-ink transition-colors"
            >
              <span className="taksa-circle-btn w-14 h-14 rounded-full flex items-center justify-center text-ink active:scale-95 transition-transform">
                <Plus size={20} weight="regular" aria-hidden="true" />
              </span>
              Tambah
            </button>
            <button
              type="button"
              onClick={() => openQuickAdd('transfer')}
              className="flex flex-col items-center gap-2 text-[11.5px] text-muted hover:text-ink transition-colors"
            >
              <span className="taksa-circle-btn w-14 h-14 rounded-full flex items-center justify-center text-ink active:scale-95 transition-transform">
                <ArrowsLeftRight size={20} weight="regular" aria-hidden="true" />
              </span>
              Transfer
            </button>
            <button
              type="button"
              onClick={openEditWallet}
              className="flex flex-col items-center gap-2 text-[11.5px] text-muted hover:text-ink transition-colors"
            >
              <span className="taksa-circle-btn w-14 h-14 rounded-full flex items-center justify-center text-ink active:scale-95 transition-transform">
                <PencilSimple size={19} weight="regular" aria-hidden="true" />
              </span>
              Ubah
            </button>
            <button
              type="button"
              disabled={wallets.length <= 1 || rowAction.isBusy(`archive-${activeWallet.id}`)}
              aria-busy={rowAction.isBusy(`archive-${activeWallet.id}`) || undefined}
              onClick={() => {
                if (wallets.length > 1) {
                  void rowAction.run(`archive-${activeWallet.id}`, async () => {
                    await updateWallet(activeWallet.id, { isArchived: true });
                    setSelectedIdx(0);
                  });
                }
              }}
              className="flex flex-col items-center gap-2 text-[11.5px] text-muted hover:text-ink disabled:opacity-40 transition-colors"
            >
              <span className="taksa-circle-btn w-14 h-14 rounded-full flex items-center justify-center text-ink active:scale-95 transition-transform">
                {rowAction.isBusy(`archive-${activeWallet.id}`) ? (
                  <LoadingSpinner size={18} />
                ) : (
                  <Archive size={19} weight="regular" aria-hidden="true" />
                )}
              </span>
              {rowAction.isBusy(`archive-${activeWallet.id}`) ? 'Mengarsip' : 'Arsip'}
            </button>
          </div>
        </section>
      ) : null}

      {/* All active wallets floating cards */}
      <section aria-label="Daftar seluruh dompet" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-medium text-ink">Dompet & Aset Buku {activeBook?.name}</h2>
        <div className="flex flex-col gap-2.5">
          {wallets.map((w, idx) => {
            const selected = idx === safeIdx;
            const prov = resolveWalletProvider(w);
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => selectCardIndex(idx)}
                className={`taksa-tx-card w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors ${
                  selected ? 'border-[#8538FD]/60' : 'hover:border-[#8538FD]/30'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <WalletAvatar wallet={w} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{w.name}</p>
                    <p className="text-xs text-muted truncate">
                      {prov ? prov.name : WALLET_TYPE_LABEL[w.type]}
                      {w.lastFour ? ` · •••• ${w.lastFour}` : ''}
                    </p>
                  </div>
                </div>
                <p className="taksa-num text-sm font-semibold text-ink shrink-0">
                  {formatMoney(w.currentBalance, currency, { masked })}
                </p>
              </button>
            );
          })}
        </div>

        {archivedWallets.length > 0 ? (
          <div className="mt-2 flex flex-col gap-2">
            <h3 className="text-xs font-medium text-muted">Dompet Diarsipkan</h3>
            {archivedWallets.map((w) => {
              const restoring = rowAction.isBusy(`restore-${w.id}`);
              return (
                <div key={w.id} className="taksa-tx-card px-4 py-3 flex items-center justify-between gap-3 opacity-80">
                  <span className="text-sm text-muted truncate">{w.name}</span>
                  <button
                    type="button"
                    disabled={restoring}
                    aria-busy={restoring || undefined}
                    onClick={() =>
                      void rowAction.run(`restore-${w.id}`, () => updateWallet(w.id, { isArchived: false }))
                    }
                    className="min-h-[38px] px-3.5 rounded-full bg-surface-alt text-xs font-medium text-ink inline-flex items-center gap-1.5 disabled:opacity-60 active:scale-95 transition-[transform,opacity]"
                  >
                    {restoring ? <LoadingSpinner size={13} /> : null}
                    <span>{restoring ? 'Mengaktifkan...' : 'Aktifkan'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Multi-Book Manager */}
      <section aria-label="Multi-buku kas" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-medium text-ink">Buku Kas</h2>
          <button
            type="button"
            onClick={() => setBookSheetOpen(true)}
            className="taksa-circle-btn min-h-[40px] px-3.5 rounded-full text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:border-[#8538FD]/50 transition-colors"
          >
            <Plus size={14} weight="bold" aria-hidden="true" />
            Buku Baru
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {books.map((book) => {
            const isActive = book.id === activeBook?.id;
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => {
                  void switchBook(book.id);
                  setSelectedIdx(0);
                }}
                className={`taksa-tx-card p-4 text-left flex items-center justify-between gap-3 transition-colors ${
                  isActive ? 'border-[#8538FD] bg-[#8538FD]/10' : 'hover:border-[#8538FD]/35'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-[var(--taksa-well-bg)] flex items-center justify-center shrink-0">
                    <BookOpen size={18} weight="duotone" className="text-primary" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{book.name}</p>
                    <p className="text-xs text-muted">Mata uang {book.currency}</p>
                  </div>
                </div>
                {isActive ? (
                  <span className="text-xs font-medium text-primary shrink-0">Aktif</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* Wallet Create/Edit Sheet with Live Preview, 37 Indonesian Providers & Offline Custom Logo Upload */}
      <BottomSheet
        open={walletSheetOpen}
        onClose={() => setWalletSheetOpen(false)}
        busy={saveWalletAction.busy || logoUploadAction.busy}
        title={editingWalletId ? 'Ubah Dompet' : 'Dompet & Aset Baru'}
        subtitle="Pilih bank, e-wallet, investasi, atau unggah logo kustom luring"
      >
        <form onSubmit={(e) => void handleSaveWallet(e)} className="flex flex-col gap-4">
          {/* Live Card Preview */}
          <div key={wProvider + (wCustomLogo ? '-custom' : '')} className="taksa-panel-enter scale-[0.98] origin-top -mb-1">
            <WalletCardVisual wallet={previewWallet} bookName={activeBook?.name} index={wallets.length} />
          </div>

          {/* Bank / Digital / E-Wallet / Investasi / Kas Tabs */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto taksa-no-scrollbar pb-0.5">
              {PROVIDER_TABS.map((t) => {
                const active = providerTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={saveWalletAction.busy}
                    onClick={() => setProviderTab(t.id)}
                    className={`shrink-0 min-h-[34px] px-3 rounded-full text-[11.5px] font-medium transition-[background-color,color,transform] duration-150 active:scale-95 disabled:opacity-60 ${
                      active ? 'bg-[#8538FD] text-white' : 'bg-surface-alt text-muted hover:text-ink'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div key={providerTab} className="taksa-panel-enter grid grid-cols-4 gap-2">
              {visibleProviders.map((prov) => {
                const selected = wProvider === prov.id;
                return (
                  <button
                    key={prov.id}
                    type="button"
                    disabled={saveWalletAction.busy}
                    onClick={() => handleSelectProvider(prov.id)}
                    className={`min-h-[68px] p-2 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-center transition-[transform,border-color,background-color,color] duration-150 active:scale-95 disabled:opacity-60 ${
                      selected
                        ? 'bg-[#8538FD]/16 border-[#8538FD] text-ink'
                        : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 overflow-hidden shadow-xs ${
                        prov.id === 'cash'
                          ? 'bg-[#E6FBF1] border border-[#39D98A]/35'
                          : (prov.badgeFullBleed ?? prov.isSquareIcon)
                            ? 'bg-white border border-black/8'
                            : 'bg-white border border-black/8 p-1.5'
                      }`}
                    >
                      <ProviderLogo providerId={prov.id} variant="badge" size={24} />
                    </span>
                    <span className="text-[10.5px] font-medium leading-tight line-clamp-1">
                      {prov.shortName}
                    </span>
                  </button>
                );
              })}

              {providerTab === 'cash' ? (
                <button
                  type="button"
                  disabled={saveWalletAction.busy}
                  onClick={() => handleSelectProvider('custom')}
                  className={`min-h-[68px] p-2 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-center transition-[transform,border-color,background-color,color] duration-150 active:scale-95 disabled:opacity-60 ${
                    wProvider === 'custom'
                      ? 'bg-[#8538FD]/16 border-[#8538FD] text-ink'
                      : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                  }`}
                >
                  <span className="w-8 h-8 rounded-full bg-[#8538FD]/20 text-primary flex items-center justify-center">
                    <Sparkle size={16} weight="duotone" aria-hidden="true" />
                  </span>
                  <span className="text-[10.5px] font-medium leading-tight">Kustom</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Offline Custom Logo Uploader (works for any bank, BPD, cooperative, or custom card) */}
          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {wCustomLogo ? (
                <span className="w-10 h-10 rounded-xl bg-surface border border-[var(--taksa-border-subtle)] p-1 flex items-center justify-center shrink-0 overflow-hidden">
                  <img src={wCustomLogo} alt="Pratinjau logo kustom" className="w-full h-full object-contain" />
                </span>
              ) : (
                <span className="w-10 h-10 rounded-xl bg-surface flex items-center justify-center text-primary shrink-0">
                  <ImageSquare size={19} weight="duotone" aria-hidden="true" />
                </span>
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink truncate">
                  {wCustomLogo ? 'Logo kustom aktif' : 'Unggah Logo Sendiri (opsional)'}
                </p>
                <p className="text-[11px] text-muted truncate">
                  Disimpan luring 128px (PNG/JPG/WebP/SVG)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={logoUploadAction.busy || saveWalletAction.busy}
                aria-busy={logoUploadAction.busy || undefined}
                onClick={() => logoInputRef.current?.click()}
                className="min-h-[36px] px-3 rounded-full bg-surface border border-[var(--taksa-border-subtle)] text-xs font-medium text-ink hover:border-[#8538FD] inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {logoUploadAction.busy ? <LoadingSpinner size={13} /> : null}
                <span>{logoUploadAction.busy ? 'Memproses...' : wCustomLogo ? 'Ganti' : 'Pilih'}</span>
              </button>
              {wCustomLogo ? (
                <button
                  type="button"
                  onClick={() => setWCustomLogo(undefined)}
                  aria-label="Hapus logo kustom"
                  className="w-9 h-9 rounded-full bg-danger/12 text-danger flex items-center justify-center hover:bg-danger/20"
                >
                  <Trash size={15} weight="duotone" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleLogoFileChange(e)}
              className="hidden"
              aria-label="Unggah berkas logo kustom"
            />
          </div>

          {logoError ? (
            <p role="alert" className="text-xs text-danger -mt-2">
              {logoError}
            </p>
          ) : null}

          <div>
            <label htmlFor="w-name" className="block text-xs text-muted mb-1">
              Nama Dompet / Rekening / Aset
            </label>
            <input
              id="w-name"
              type="text"
              required
              value={wName}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Misal: Bibit SBN, Pegadaian Emas, atau Bank BNI"
              className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="w-type" className="block text-xs text-muted mb-1">
                Jenis Aset
              </label>
              <select
                id="w-type"
                value={wType}
                onChange={(e) => setWType(e.target.value as WalletType)}
                className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink"
              >
                {Object.entries(WALLET_TYPE_LABEL).map(([val, lbl]) => (
                  <option key={val} value={val}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="w-last4" className="block text-xs text-muted mb-1">
                4 Digit Akhir (opsional)
              </label>
              <input
                id="w-last4"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={wLastFour}
                onChange={(e) => setWLastFour(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="2859"
                className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm tracking-[0.2em] taksa-num text-ink"
              />
            </div>
          </div>

          {!editingWalletId ? (
            <div>
              <label htmlFor="w-bal" className="block text-xs text-muted mb-1">
                Saldo / Nilai Aset Awal ({currency})
              </label>
              <input
                id="w-bal"
                type="text"
                inputMode="numeric"
                value={wBalance}
                onChange={(e) => setWBalance(formatNumberInput(e.target.value))}
                placeholder="0"
                className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-base font-semibold taksa-num text-ink"
              />
            </div>
          ) : null}

          {wProvider === 'custom' ? (
            <div>
              <span className="block text-xs text-muted mb-2">Warna Aksen Kustom</span>
              <div className="flex items-center gap-3">
                {WALLET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Pilih warna ${hex}`}
                    onClick={() => setWColor(hex)}
                    className={`w-10 h-10 rounded-full transition-transform ${
                      wColor === hex ? 'scale-110 ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          ) : null}

          <ActionButton
            type="submit"
            loading={saveWalletAction.busy}
            disabled={logoUploadAction.busy}
            loadingLabel={editingWalletId ? 'Menyimpan perubahan...' : 'Menyimpan dompet...'}
            className="w-full min-h-[50px] text-sm"
          >
            {editingWalletId ? 'Simpan Perubahan' : 'Simpan Dompet'}
          </ActionButton>
        </form>
      </BottomSheet>

      {/* New Book Sheet */}
      <BottomSheet
        open={bookSheetOpen}
        onClose={() => setBookSheetOpen(false)}
        busy={createBookAction.busy}
        title="Buku Kas Baru"
      >
        <form onSubmit={(e) => void handleCreateBook(e)} className="flex flex-col gap-4">
          <p className="text-xs text-muted">
            Pisahkan pencatatan pribadi, usaha sampingan, atau proyek dalam buku kas terpisah.
          </p>
          <div>
            <label htmlFor="b-name" className="block text-xs text-muted mb-1">
              Nama Buku Kas
            </label>
            <input
              id="b-name"
              type="text"
              required
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              placeholder="Misal: Usaha Sampingan"
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="b-curr" className="block text-xs text-muted mb-1">
                Mata Uang
              </label>
              <select
                id="b-curr"
                value={bCurrency}
                onChange={(e) => setBCurrency(e.target.value)}
                className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink"
              >
                <option value="IDR">IDR (Rp)</option>
                <option value="USD">USD ($)</option>
                <option value="SGD">SGD (S$)</option>
                <option value="MYR">MYR (RM)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
            <div>
              <label htmlFor="b-init" className="block text-xs text-muted mb-1">
                Saldo Awal Tunai
              </label>
              <input
                id="b-init"
                type="text"
                inputMode="numeric"
                value={bInitial}
                onChange={(e) => setBInitial(formatNumberInput(e.target.value))}
                placeholder="0"
                className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm taksa-num text-ink"
              />
            </div>
          </div>
          <ActionButton
            type="submit"
            loading={createBookAction.busy}
            loadingLabel="Membuat buku kas..."
            className="w-full min-h-[50px] text-sm"
          >
            Buat Buku Kas
          </ActionButton>
        </form>
      </BottomSheet>
    </div>
  );
}
