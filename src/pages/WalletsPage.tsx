import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  Archive,
  ArrowsClockwise,
  ArrowsLeftRight,
  ImageSquare,
  PencilSimple,
  Plus,
  Sparkle,
  Trash,
} from '@phosphor-icons/react';
import { BOOK_CURRENCY_OPTIONS, BOOK_ICON_OPTIONS } from '../data/bookOptions';
import {
  computeGold24kValueIdr,
  formatGoldGrams,
  GOLD_PURITY_24K,
  GOLD_PURITY_LABEL,
  isGold24kWallet,
  parseGoldGramsInput,
} from '../data/goldValuation';
import {
  fetchRealtimeMarkets,
  formatClockHHMM,
  formatMarketIdr,
  readCachedMarketSnapshot,
  readCachedMarketSnapshotSync,
  type MarketSnapshot,
} from '../data/marketService';
import {
  detectWalletProviderFromName,
  getWalletProviderById,
  resolveWalletProvider,
  WALLET_PROVIDERS,
  type ProviderGroup,
} from '../data/walletProviders';
import { useAsyncAction, useKeyedAsyncAction } from '../hooks/useAsyncAction';
import { useTaksa } from '../hooks/useTaksaStore';
import type { Book, Wallet, WalletType } from '../types/finance';
import { formatMoney, formatNumberInput, parseNumberInput } from '../utils/format';
import { resizeImageToLogoDataUrl } from '../utils/imageResize';
import { applyEdgeResistance, resolveSwipeDirection } from '../utils/motionMath';
import { ActionButton, LoadingSpinner } from '../components/ui/ActionButton';
import { AnimatedMoney } from '../components/ui/AnimatedMoney';
import { BottomSheet } from '../components/ui/BottomSheet';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { TaksaSelect, type TaksaSelectOption } from '../components/ui/TaksaSelect';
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

const ASSET_TYPE_OPTIONS: TaksaSelectOption[] = [
  { value: 'bank', label: 'Rekening Bank', description: 'Bank konvensional, syariah, BPD, atau digital' },
  { value: 'ewallet', label: 'E-Wallet', description: 'GoPay, DANA, OVO, ShopeePay, LinkAja' },
  { value: 'cash', label: 'Tunai', description: 'Uang kas fisik dan brankas' },
  { value: 'savings', label: 'Tabungan', description: 'Rekening atau kantong simpanan terpisah' },
  { value: 'investment', label: 'Investasi & Emas', description: 'Reksa dana, saham, emas, atau kripto' },
  { value: 'other', label: 'Lainnya', description: 'Aset atau instrumen keuangan khusus' },
];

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
    transactions,
    switchBook,
    createBook,
    updateBook,
    deleteBook,
    createWallet,
    updateWallet,
    deleteWallet,
    openQuickAdd,
    notify,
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

  // Wallet Create / Edit sheet state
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
  const [wGoldEnabled, setWGoldEnabled] = useState(false);
  const [wGoldGrams, setWGoldGrams] = useState('');
  const [walletError, setWalletError] = useState<string | null>(null);
  const [marketSnapshot, setMarketSnapshot] = useState<MarketSnapshot | null>(() =>
    readCachedMarketSnapshotSync(),
  );
  const [deletingWalletTarget, setDeletingWalletTarget] = useState<Wallet | null>(null);
  const [deleteWalletError, setDeleteWalletError] = useState<string | null>(null);

  // Book Create / Edit / Delete sheet state
  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [bName, setBName] = useState('');
  const [bCurrency, setBCurrency] = useState('IDR');
  const [bIcon, setBIcon] = useState('Briefcase');
  const [bInitial, setBInitial] = useState('');
  const [bookError, setBookError] = useState<string | null>(null);
  const [deletingBookTarget, setDeletingBookTarget] = useState<Book | null>(null);
  const [deleteBookError, setDeleteBookError] = useState<string | null>(null);

  const saveWalletAction = useAsyncAction();
  const deleteWalletAction = useAsyncAction();
  const saveBookAction = useAsyncAction();
  const deleteBookAction = useAsyncAction();
  const logoUploadAction = useAsyncAction({ minDurationMs: 120 });
  const refreshSpotAction = useAsyncAction();
  const syncGoldAction = useAsyncAction();
  const rowAction = useKeyedAsyncAction();

  useEffect(() => {
    let active = true;
    void (async () => {
      const cached = await readCachedMarketSnapshot();
      if (!active) return;
      if (cached) {
        setMarketSnapshot(cached);
      }
      const updatedMs = cached?.updatedAt ? new Date(cached.updatedAt).getTime() : 0;
      const isStale = !cached?.quotes['xau-idr'] || Date.now() - updatedMs > 300_000;
      if (isStale) {
        try {
          const fresh = await fetchRealtimeMarkets(cached);
          if (active) setMarketSnapshot(fresh);
        } catch {
          // Offline-safe: keep cached gold spot rate without error banner.
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const liveGoldQuote = marketSnapshot?.quotes['xau-idr'] ?? null;
  const liveGoldSpotIdr = liveGoldQuote?.priceIdr ?? 0;
  const parsedFormGoldGrams = useMemo(() => parseGoldGramsInput(wGoldGrams), [wGoldGrams]);
  const estimatedGoldFormIdr = useMemo(
    () => computeGold24kValueIdr(parsedFormGoldGrams, liveGoldSpotIdr),
    [liveGoldSpotIdr, parsedFormGoldGrams],
  );

  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const safeIdx = Math.min(selectedIdx, Math.max(0, wallets.length - 1));
  const activeWallet = wallets[safeIdx] ?? null;
  const archivedWallets = allWallets.filter((w) => w.isArchived);
  const dragLift = Math.min(1, Math.abs(dragX) / 96);

  const visibleProviders = useMemo(
    () => WALLET_PROVIDERS.filter((p) => p.group === providerTab),
    [providerTab],
  );

  const linkedTxCountForDelete = useMemo(() => {
    if (!deletingWalletTarget) return 0;
    return transactions.filter(
      (tx) => tx.walletId === deletingWalletTarget.id || tx.toWalletId === deletingWalletTarget.id,
    ).length;
  }, [deletingWalletTarget, transactions]);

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
      goldGrams: wType === 'investment' && wGoldEnabled && parsedFormGoldGrams > 0 ? parsedFormGoldGrams : undefined,
      goldPurity: wType === 'investment' && wGoldEnabled && parsedFormGoldGrams > 0 ? GOLD_PURITY_24K : undefined,
      isArchived: false,
      createdAt: '',
      updatedAt: '',
    }),
    [
      activeBook?.id,
      parsedFormGoldGrams,
      wColor,
      wCustomLogo,
      wGoldEnabled,
      wLastFour,
      wName,
      wProvider,
      wType,
    ],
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
    setWalletError(null);
    setWBalance('');
    setWColor('#F15A23');
    setWGoldEnabled(false);
    setWGoldGrams('');
    setWalletSheetOpen(true);
  };

  const openEditWallet = (target: Wallet | null = activeWallet) => {
    if (!target) return;
    const resolved = resolveWalletProvider(target);
    const hasGold = isGold24kWallet(target);
    setEditingWalletId(target.id);
    setWName(target.name);
    setWType(target.type);
    setWProvider(target.provider ?? resolved?.id ?? 'custom');
    setWProviderLocked(true);
    setProviderTab(resolved?.group ?? 'cash');
    setWLastFour(target.lastFour ?? '');
    setWCustomLogo(target.customLogoDataUrl);
    setLogoError(null);
    setWalletError(null);
    setWBalance(target.initialBalance > 0 ? formatNumberInput(String(target.initialBalance)) : '0');
    setWColor(target.color);
    setWGoldEnabled(hasGold || target.provider === 'emas24k');
    setWGoldGrams(
      hasGold
        ? new Intl.NumberFormat('id-ID', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 4,
          }).format(target.goldGrams!)
        : '',
    );
    setWalletSheetOpen(true);
  };

  const openNewBook = () => {
    setEditingBookId(null);
    setBName('');
    setBCurrency('IDR');
    setBIcon('Briefcase');
    setBInitial('');
    setBookError(null);
    setBookSheetOpen(true);
  };

  const openEditBook = (book: Book) => {
    setEditingBookId(book.id);
    setBName(book.name);
    setBCurrency(book.currency);
    setBIcon(book.icon || 'Briefcase');
    setBInitial('');
    setBookError(null);
    setBookSheetOpen(true);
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
    if (providerId === 'emas24k') {
      setWGoldEnabled(true);
    } else if (spec.defaultWalletType !== 'investment') {
      setWGoldEnabled(false);
    }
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
        if (detected.id === 'emas24k') {
          setWGoldEnabled(true);
        }
      }
    }
  };

  const handleGoldGramsChange = (raw: string) => {
    setWGoldGrams(raw);
    const grams = parseGoldGramsInput(raw);
    if (grams > 0 && liveGoldSpotIdr > 0) {
      const autoIdr = computeGold24kValueIdr(grams, liveGoldSpotIdr);
      if (autoIdr > 0) {
        setWBalance(formatNumberInput(String(autoIdr)));
      }
    }
  };

  const handleAddGoldChip = (deltaGrams: number) => {
    const nextGrams = Math.round((parseGoldGramsInput(wGoldGrams) + deltaGrams) * 10_000) / 10_000;
    const formatted = new Intl.NumberFormat('id-ID', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 4,
    }).format(nextGrams);
    handleGoldGramsChange(formatted);
  };

  const handleRefreshSpotInSheet = async () => {
    if (refreshSpotAction.busy) return;
    await refreshSpotAction.run(async () => {
      try {
        const fresh = await fetchRealtimeMarkets(marketSnapshot);
        setMarketSnapshot(fresh);
        const freshSpot = fresh.quotes['xau-idr']?.priceIdr ?? 0;
        const grams = parseGoldGramsInput(wGoldGrams);
        if (grams > 0 && freshSpot > 0) {
          setWBalance(formatNumberInput(String(computeGold24kValueIdr(grams, freshSpot))));
        }
      } catch {
        notify('Gagal memuat harga spot XAU/IDR. Periksa koneksi internet.');
      }
    });
  };

  const handleSyncActiveGoldSpot = async (wallet: Wallet) => {
    if (!isGold24kWallet(wallet) || syncGoldAction.busy) return;
    await syncGoldAction.run(async () => {
      let spot = liveGoldSpotIdr;
      try {
        const fresh = await fetchRealtimeMarkets(marketSnapshot);
        setMarketSnapshot(fresh);
        spot = fresh.quotes['xau-idr']?.priceIdr ?? spot;
      } catch {
        // Offline-safe: fall back to cached spot if available.
      }
      if (spot <= 0) {
        notify('Harga spot XAU/IDR belum tersedia saat luring.');
        return;
      }
      const targetIdr = computeGold24kValueIdr(wallet.goldGrams!, spot);
      const txDelta = wallet.currentBalance - wallet.initialBalance;
      const nextInitial = Math.max(0, targetIdr - txDelta);
      await updateWallet(wallet.id, { initialBalance: nextInitial });
    });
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
    setWalletError(null);

    const useGold24k = wType === 'investment' && wGoldEnabled;
    const parsedGrams = useGold24k ? parseGoldGramsInput(wGoldGrams) : 0;
    if (useGold24k && parsedGrams <= 0) {
      setWalletError('Masukkan berat emas 24K (99,9%) lebih dari 0 gram.');
      return;
    }

    const parsedManualBalance = parseNumberInput(wBalance);
    const resolvedInitialBalance =
      useGold24k && parsedManualBalance <= 0 && liveGoldSpotIdr > 0
        ? computeGold24kValueIdr(parsedGrams, liveGoldSpotIdr)
        : parsedManualBalance;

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
      try {
        if (editingWalletId) {
          await updateWallet(editingWalletId, {
            name: wName,
            type: wType,
            color: wColor,
            icon,
            provider: wProvider,
            lastFour: wLastFour,
            customLogoDataUrl: wCustomLogo ?? '',
            goldGrams: useGold24k ? parsedGrams : undefined,
            goldPurity: useGold24k ? GOLD_PURITY_24K : undefined,
            initialBalance: resolvedInitialBalance,
          });
        } else {
          await createWallet({
            name: wName,
            type: wType,
            initialBalance: resolvedInitialBalance,
            color: wColor,
            icon,
            provider: wProvider,
            lastFour: wLastFour || undefined,
            customLogoDataUrl: wCustomLogo,
            goldGrams: useGold24k ? parsedGrams : undefined,
            goldPurity: useGold24k ? GOLD_PURITY_24K : undefined,
          });
        }
        return true;
      } catch (err) {
        setWalletError(err instanceof Error ? err.message : 'Gagal menyimpan dompet.');
        return false;
      }
    });
    if (saved) {
      setWalletSheetOpen(false);
    }
  };

  const handleArchiveFromDeletePrompt = async () => {
    if (!deletingWalletTarget || deleteWalletAction.busy) return;
    setDeleteWalletError(null);
    const archived = await deleteWalletAction.run(async () => {
      try {
        await updateWallet(deletingWalletTarget.id, { isArchived: true });
        return true;
      } catch (err) {
        setDeleteWalletError(err instanceof Error ? err.message : 'Gagal mengarsipkan dompet.');
        return false;
      }
    });
    if (archived) {
      setDeletingWalletTarget(null);
      setWalletSheetOpen(false);
      setSelectedIdx(0);
    }
  };

  const handleConfirmDeleteWallet = async () => {
    if (!deletingWalletTarget || deleteWalletAction.busy) return;
    setDeleteWalletError(null);
    const deleted = await deleteWalletAction.run(async () => {
      try {
        await deleteWallet(deletingWalletTarget.id);
        return true;
      } catch (err) {
        setDeleteWalletError(err instanceof Error ? err.message : 'Gagal menghapus dompet.');
        return false;
      }
    });
    if (deleted) {
      setDeletingWalletTarget(null);
      setWalletSheetOpen(false);
      setSelectedIdx(0);
    }
  };

  const handleSaveBook = async (e: FormEvent) => {
    e.preventDefault();
    if (!bName.trim() || saveBookAction.busy) return;
    setBookError(null);
    const saved = await saveBookAction.run(async () => {
      try {
        if (editingBookId) {
          await updateBook(editingBookId, {
            name: bName,
            currency: bCurrency,
            icon: bIcon,
          });
        } else {
          await createBook(bName, bCurrency, bIcon, parseNumberInput(bInitial));
        }
        return true;
      } catch (err) {
        setBookError(err instanceof Error ? err.message : 'Gagal menyimpan buku kas.');
        return false;
      }
    });
    if (saved) {
      setBName('');
      setBInitial('');
      setSelectedIdx(0);
      setBookSheetOpen(false);
    }
  };

  const handleConfirmDeleteBook = async () => {
    if (!deletingBookTarget || deleteBookAction.busy) return;
    setDeleteBookError(null);
    const deleted = await deleteBookAction.run(async () => {
      try {
        await deleteBook(deletingBookTarget.id);
        return true;
      } catch (err) {
        setDeleteBookError(err instanceof Error ? err.message : 'Gagal menghapus buku kas.');
        return false;
      }
    });
    if (deleted) {
      setDeletingBookTarget(null);
      setBookSheetOpen(false);
      setSelectedIdx(0);
    }
  };

  const editingWalletObj = editingWalletId
    ? allWallets.find((w) => w.id === editingWalletId) ?? null
    : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Behance Stacked Editorial Two-Tone Title */}
      <h1 className="taksa-title text-[34px] text-ink pt-1">
        <span className="block">Kelola</span>
        <span className="block taksa-title-muted">Dompet</span>
      </h1>

      {/* 1:1 Behance Card Management Deck with Parallax Stack & Authentic Bank Cards */}
      {activeWallet ? (
        <section aria-label="Kartu dompet terpilih" className="flex flex-col items-center gap-5">
          {/* Interactive Stacked Peeking Deck */}
          <div className="relative w-full flex flex-col items-center">
            {wallets.length > 2 ? (
              <div
                aria-hidden="true"
                className="w-[84%] h-3 rounded-t-2xl bg-white/[0.04] border-t border-x border-white/[0.06] -mb-1.5"
                style={{
                  transform: `translate3d(0, ${(1 - dragLift) * 1.5}px, 0) scaleX(${(0.97 + dragLift * 0.025).toFixed(4)})`,
                  transition: dragging ? 'none' : 'transform 260ms var(--ease-taksa)',
                }}
              />
            ) : null}
            {wallets.length > 1 ? (
              <div
                aria-hidden="true"
                className="w-[92%] h-3 rounded-t-2xl bg-white/[0.06] border-t border-x border-white/[0.08] -mb-1.5"
                style={{
                  transform: `translate3d(0, ${(1 - dragLift) * 2}px, 0) scaleX(${(0.985 + dragLift * 0.015).toFixed(4)})`,
                  transition: dragging ? 'none' : 'transform 260ms var(--ease-taksa)',
                }}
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
                      ? `translate3d(${dragX}px, 0, 0) rotate(${(dragX * 0.024).toFixed(2)}deg)`
                      : undefined,
                  transition: dragging ? 'none' : 'transform 240ms var(--ease-taksa)',
                }}
              >
                <WalletCardVisual
                  wallet={activeWallet}
                  bookName={activeBook?.name}
                  index={safeIdx}
                  masked={masked}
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
                    className={`h-1.5 rounded-full transition-[width,background-color] duration-220 ease-[var(--ease-taksa)] ${
                      isSelected ? 'w-6 bg-ink' : 'w-1.5 bg-border hover:bg-muted'
                    }`}
                  />
                );
              })}
            </div>
          ) : null}

          {/* Centered Available Balance BELOW the Card */}
          <div className="flex flex-col items-center text-center gap-1.5">
            <span className="text-xs font-normal text-muted">
              {isGold24kWallet(activeWallet) ? 'Nilai Estimasi Emas 24K' : 'Saldo Tersedia'}
            </span>
            <p className="taksa-num text-[34px] font-semibold tracking-[-0.03em] leading-none text-ink">
              <AnimatedMoney value={activeWallet.currentBalance} currency={currency} masked={masked} />
            </p>
            {isGold24kWallet(activeWallet) ? (
              <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                <span className="taksa-num text-xs font-medium px-2.5 py-1 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-ink">
                  {formatGoldGrams(activeWallet.goldGrams!, masked)} · {GOLD_PURITY_LABEL}
                </span>
                <button
                  type="button"
                  disabled={syncGoldAction.busy}
                  aria-busy={syncGoldAction.busy || undefined}
                  onClick={() => void handleSyncActiveGoldSpot(activeWallet)}
                  className="min-h-[30px] px-2.5 rounded-full bg-[#8538FD]/14 text-primary text-[11.5px] font-semibold inline-flex items-center gap-1 hover:bg-[#8538FD]/22 active:scale-95 disabled:opacity-60 transition-colors"
                >
                  {syncGoldAction.busy ? (
                    <LoadingSpinner size={12} />
                  ) : (
                    <ArrowsClockwise size={12} weight="bold" aria-hidden="true" />
                  )}
                  <span>Sinkron Spot</span>
                </button>
              </div>
            ) : null}
            {isGold24kWallet(activeWallet) && liveGoldSpotIdr > 0 ? (
              <p className="taksa-num text-[11px] text-muted">
                Spot XAU/IDR {formatMarketIdr(liveGoldSpotIdr)}/g
                {liveGoldQuote?.updatedAt ? ` · ${formatClockHHMM(liveGoldQuote.updatedAt)}` : ''}
              </p>
            ) : null}
          </div>

          {/* 4 Large Matte Circular Action Buttons (Behance 1:1) */}
          <div className="grid grid-cols-4 gap-3.5 w-full max-w-[340px]">
            <button
              type="button"
              onClick={openNewWallet}
              className="flex flex-col items-center gap-2 text-[11.5px] text-muted hover:text-ink transition-colors"
            >
              <span className="taksa-circle-btn w-14 h-14 rounded-full flex items-center justify-center text-ink active:scale-92 transition-transform">
                <Plus size={20} weight="regular" aria-hidden="true" />
              </span>
              Tambah
            </button>
            <button
              type="button"
              onClick={() => openQuickAdd('transfer')}
              className="flex flex-col items-center gap-2 text-[11.5px] text-muted hover:text-ink transition-colors"
            >
              <span className="taksa-circle-btn w-14 h-14 rounded-full flex items-center justify-center text-ink active:scale-92 transition-transform">
                <ArrowsLeftRight size={20} weight="regular" aria-hidden="true" />
              </span>
              Transfer
            </button>
            <button
              type="button"
              onClick={() => openEditWallet(activeWallet)}
              className="flex flex-col items-center gap-2 text-[11.5px] text-muted hover:text-ink transition-colors"
            >
              <span className="taksa-circle-btn w-14 h-14 rounded-full flex items-center justify-center text-ink active:scale-92 transition-transform">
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
              <span className="taksa-circle-btn w-14 h-14 rounded-full flex items-center justify-center text-ink active:scale-92 transition-transform">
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

      {/* All active wallets floating cards with 1-tap Edit & Delete */}
      <section aria-label="Daftar seluruh dompet" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-medium text-ink">Dompet & Aset Buku {activeBook?.name}</h2>
          <button
            type="button"
            onClick={openNewWallet}
            className="taksa-circle-btn min-h-[38px] px-3 rounded-full text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:border-[#8538FD]/50 active:scale-95 transition-[transform,border-color]"
          >
            <Plus size={14} weight="bold" aria-hidden="true" />
            Dompet
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          {wallets.map((w, idx) => {
            const selected = idx === safeIdx;
            const prov = resolveWalletProvider(w);
            return (
              <div
                key={w.id}
                style={{ '--stagger-i': Math.min(idx, 6) } as CSSProperties}
                className={`taksa-tx-card taksa-stagger px-3.5 py-3 flex items-center gap-3 transition-[border-color,transform] duration-200 ${
                  selected ? 'border-[#8538FD]/60' : 'hover:border-[#8538FD]/30'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectCardIndex(idx)}
                  aria-label={`Pilih kartu ${w.name}`}
                  className="shrink-0 active:scale-95 transition-transform"
                >
                  <WalletAvatar wallet={w} size="md" />
                </button>

                <div className="min-w-0 flex-1 flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => selectCardIndex(idx)}
                    aria-label={`Buka detail kartu ${w.name}`}
                    className="w-full flex items-baseline justify-between gap-2 text-left"
                  >
                    <p className="text-sm font-medium text-ink truncate">{w.name}</p>
                    <p className="taksa-num text-sm font-semibold text-ink shrink-0">
                      {formatMoney(w.currentBalance, currency, { masked })}
                    </p>
                  </button>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => selectCardIndex(idx)}
                      className="text-xs text-muted truncate text-left min-w-0 flex-1 taksa-num"
                    >
                      {isGold24kWallet(w)
                        ? `${formatGoldGrams(w.goldGrams!, masked)} · Emas ${GOLD_PURITY_LABEL}`
                        : prov
                          ? prov.name
                          : WALLET_TYPE_LABEL[w.type]}
                      {w.lastFour ? ` · •••• ${w.lastFour}` : ''}
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditWallet(w)}
                        aria-label={`Ubah dompet ${w.name}`}
                        className="w-8 h-8 rounded-full bg-surface-alt/75 text-muted hover:text-ink flex items-center justify-center active:scale-90 transition-[transform,color]"
                      >
                        <PencilSimple size={14} weight="duotone" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={wallets.length <= 1}
                        onClick={() => {
                          setDeleteWalletError(null);
                          setDeletingWalletTarget(w);
                        }}
                        aria-label={`Hapus dompet ${w.name}`}
                        className="w-8 h-8 rounded-full bg-surface-alt/75 text-muted hover:text-danger disabled:opacity-30 flex items-center justify-center active:scale-90 transition-[transform,color]"
                      >
                        <Trash size={14} weight="duotone" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {archivedWallets.length > 0 ? (
          <div className="mt-2 flex flex-col gap-2">
            <h3 className="text-xs font-medium text-muted">Dompet Diarsipkan</h3>
            {archivedWallets.map((w) => {
              const restoring = rowAction.isBusy(`restore-${w.id}`);
              return (
                <div key={w.id} className="taksa-tx-card px-4 py-3 flex items-center justify-between gap-3 opacity-85">
                  <span className="text-sm text-muted truncate min-w-0">{w.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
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
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteWalletError(null);
                        setDeletingWalletTarget(w);
                      }}
                      aria-label={`Hapus permanen dompet ${w.name}`}
                      className="w-9 h-9 rounded-full bg-danger/12 text-danger hover:bg-danger/20 flex items-center justify-center active:scale-90 transition-[transform,background-color]"
                    >
                      <Trash size={15} weight="duotone" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Multi-Book Manager (Full CRUD) */}
      <section aria-label="Multi-buku kas" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-medium text-ink">Buku Kas</h2>
          <button
            type="button"
            onClick={openNewBook}
            className="taksa-circle-btn min-h-[40px] px-3.5 rounded-full text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:border-[#8538FD]/50 active:scale-95 transition-[transform,border-color]"
          >
            <Plus size={14} weight="bold" aria-hidden="true" />
            Buku Baru
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {books.map((book, idx) => {
            const isActive = book.id === activeBook?.id;
            return (
              <div
                key={book.id}
                style={{ '--stagger-i': Math.min(idx, 6) } as CSSProperties}
                className={`taksa-tx-card taksa-stagger p-3.5 flex items-center justify-between gap-2 transition-colors ${
                  isActive ? 'border-[#8538FD] bg-[#8538FD]/10' : 'hover:border-[#8538FD]/35'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    void switchBook(book.id);
                    setSelectedIdx(0);
                  }}
                  aria-label={`Buka buku kas ${book.name}`}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left active:scale-[0.99] transition-transform"
                >
                  <span className="w-10 h-10 rounded-full bg-[var(--taksa-well-bg)] flex items-center justify-center shrink-0">
                    <CategoryIcon
                      name={book.icon || 'Briefcase'}
                      size={18}
                      color={isActive ? '#9C74FD' : undefined}
                    />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-ink truncate">{book.name}</p>
                      {isActive ? (
                        <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#8538FD]/20 text-primary shrink-0">
                          Aktif
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted mt-0.5">Mata uang {book.currency}</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => openEditBook(book)}
                  aria-label={`Ubah buku kas ${book.name}`}
                  className="w-9 h-9 rounded-full bg-surface-alt/75 text-muted hover:text-ink flex items-center justify-center shrink-0 active:scale-90 transition-[transform,color]"
                >
                  <PencilSimple size={15} weight="duotone" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Wallet Create/Edit Sheet */}
      <BottomSheet
        open={walletSheetOpen}
        onClose={() => setWalletSheetOpen(false)}
        busy={saveWalletAction.busy || logoUploadAction.busy || deleteWalletAction.busy}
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

          {/* Offline Custom Logo Uploader */}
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
              <TaksaSelect
                id="w-type"
                label="Jenis Aset"
                sheetTitle="Pilih Jenis Aset"
                value={wType}
                onChange={(val) => {
                  const nextType = val as WalletType;
                  setWType(nextType);
                  if (nextType !== 'investment') {
                    setWGoldEnabled(false);
                  }
                }}
                disabled={saveWalletAction.busy}
                options={ASSET_TYPE_OPTIONS}
              />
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

          {wType === 'investment' ? (
            <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink">Aset Emas 24K (99,9%)</p>
                  <p className="text-[11px] text-muted mt-0.5">
                    Catat berat dalam gram, nilai Rupiah dihitung dari spot XAU/IDR
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={wGoldEnabled}
                  aria-label="Aktifkan satuan gram emas 24K 99,9%"
                  onClick={() => setWGoldEnabled((prev) => !prev)}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                    wGoldEnabled ? 'bg-[#8538FD]' : 'bg-surface border border-[var(--taksa-border)]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      wGoldEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {wGoldEnabled ? (
                <div className="flex flex-col gap-2.5 pt-2.5 border-t border-[var(--taksa-border-subtle)]">
                  <div>
                    <label htmlFor="w-gold-grams" className="block text-xs text-muted mb-1">
                      Berat Emas 24K / 99,9% (gram)
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="w-gold-grams"
                        type="text"
                        inputMode="decimal"
                        value={wGoldGrams}
                        onChange={(e) => handleGoldGramsChange(e.target.value)}
                        placeholder="Misal: 2,5"
                        className="w-full min-h-[46px] rounded-xl bg-surface border border-[var(--taksa-border-subtle)] pl-3.5 pr-12 text-base font-semibold taksa-num text-ink"
                      />
                      <span className="absolute right-3.5 text-xs font-semibold text-muted pointer-events-none">
                        gram
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      { label: '+0,5g', delta: 0.5 },
                      { label: '+1g', delta: 1 },
                      { label: '+5g', delta: 5 },
                      { label: '+10g', delta: 10 },
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => handleAddGoldChip(chip.delta)}
                        className="min-h-[34px] px-2.5 rounded-full bg-surface border border-[var(--taksa-border-subtle)] text-xs font-medium text-ink taksa-num hover:border-[#8538FD]/55 active:scale-95 transition-colors"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  <div className="rounded-xl bg-surface/80 border border-[var(--taksa-border-subtle)] px-3 py-2 flex items-center justify-between gap-2 text-[11.5px]">
                    <div className="min-w-0 taksa-num">
                      {liveGoldSpotIdr > 0 ? (
                        <>
                          <p className="text-muted truncate">
                            Spot XAU/IDR: <span className="text-ink font-semibold">{formatMarketIdr(liveGoldSpotIdr)}/g</span>
                          </p>
                          {estimatedGoldFormIdr > 0 ? (
                            <p className="text-primary font-semibold mt-0.5 truncate">
                              Estimasi: {formatMarketIdr(estimatedGoldFormIdr)}
                            </p>
                          ) : null}
                        </>
                      ) : (
                        <p className="text-muted">
                          Spot XAU/IDR belum tersedia (luring). Isi nilai manual di bawah.
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={refreshSpotAction.busy}
                      onClick={() => void handleRefreshSpotInSheet()}
                      aria-label="Segarkan harga spot emas XAU/IDR"
                      className="min-h-[32px] px-2.5 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-[11px] font-medium text-ink inline-flex items-center gap-1 shrink-0 hover:border-[#8538FD]/55 disabled:opacity-60"
                    >
                      {refreshSpotAction.busy ? (
                        <LoadingSpinner size={11} />
                      ) : (
                        <ArrowsClockwise size={12} weight="bold" aria-hidden="true" />
                      )}
                      <span>Spot</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div>
            <label htmlFor="w-bal" className="block text-xs text-muted mb-1">
              {wType === 'investment' && wGoldEnabled
                ? `Nilai Aset Emas (${currency}, otomatis dari spot)`
                : `Saldo / Nilai Aset Awal (${currency})`}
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
            {editingWalletId ? (
              <p className="text-[11px] text-muted mt-1">
                Saldo terkini akan otomatis dihitung ulang dari saldo awal dan riwayat transaksi.
              </p>
            ) : null}
          </div>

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

          {walletError ? (
            <p role="alert" className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2">
              {walletError}
            </p>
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

          {editingWalletObj ? (
            <button
              type="button"
              disabled={saveWalletAction.busy || (!editingWalletObj.isArchived && wallets.length <= 1)}
              onClick={() => {
                setDeleteWalletError(null);
                setDeletingWalletTarget(editingWalletObj);
              }}
              className="w-full min-h-[44px] rounded-full bg-danger/12 text-danger text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-danger/20 disabled:opacity-40"
            >
              <Trash size={15} weight="duotone" aria-hidden="true" />
              Hapus Dompet Ini
            </button>
          ) : null}
        </form>
      </BottomSheet>

      {/* Delete Wallet Confirmation Sheet */}
      <BottomSheet
        open={deletingWalletTarget !== null}
        onClose={() => setDeletingWalletTarget(null)}
        busy={deleteWalletAction.busy}
        title="Hapus Dompet"
        subtitle={deletingWalletTarget?.name}
      >
        {deletingWalletTarget ? (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-muted leading-relaxed">
              {linkedTxCountForDelete > 0
                ? `Dompet ini memiliki ${linkedTxCountForDelete} transaksi terkait. Menghapus permanen akan menghapus transaksi tersebut dan menyelaraskan ulang saldo transfer dompet lain.`
                : 'Dompet ini tidak memiliki transaksi dan akan dihapus permanen dari buku kas.'}
            </p>

            {deleteWalletError ? (
              <p role="alert" className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2">
                {deleteWalletError}
              </p>
            ) : null}

            <div className="flex flex-col gap-2">
              <ActionButton
                type="button"
                variant="danger"
                loading={deleteWalletAction.busy}
                loadingLabel="Menghapus..."
                onClick={() => void handleConfirmDeleteWallet()}
                className="w-full min-h-[48px] text-sm"
              >
                <Trash size={16} weight="duotone" aria-hidden="true" />
                Hapus Permanen
              </ActionButton>

              {!deletingWalletTarget.isArchived && wallets.length > 1 ? (
                <button
                  type="button"
                  disabled={deleteWalletAction.busy}
                  onClick={() => void handleArchiveFromDeletePrompt()}
                  className="w-full min-h-[46px] rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Archive size={15} weight="duotone" aria-hidden="true" />
                  Arsipkan Saja (Simpan Riwayat)
                </button>
              ) : null}

              <button
                type="button"
                disabled={deleteWalletAction.busy}
                onClick={() => setDeletingWalletTarget(null)}
                className="w-full min-h-[44px] rounded-full text-xs font-medium text-muted hover:text-ink"
              >
                Batal
              </button>
            </div>
          </div>
        ) : null}
      </BottomSheet>

      {/* Book Create / Edit Sheet (Full CRUD with Custom TaksaSelect Currency & Icon Picker) */}
      <BottomSheet
        open={bookSheetOpen}
        onClose={() => setBookSheetOpen(false)}
        busy={saveBookAction.busy || deleteBookAction.busy}
        title={editingBookId ? 'Ubah Buku Kas' : 'Buku Kas Baru'}
      >
        <form onSubmit={(e) => void handleSaveBook(e)} className="flex flex-col gap-4">
          <p className="text-xs text-muted">
            Pisahkan pencatatan pribadi, usaha sampingan, atau proyek dalam buku kas terpisah.
          </p>

          <div>
            <span className="block text-xs text-muted mb-2">Ikon Buku Kas</span>
            <div className="flex items-center gap-2 overflow-x-auto taksa-no-scrollbar pb-0.5">
              {BOOK_ICON_OPTIONS.map((opt) => {
                const selected = bIcon === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={saveBookAction.busy}
                    onClick={() => setBIcon(opt.id)}
                    aria-label={`Pilih ikon ${opt.label}`}
                    className={`shrink-0 min-h-[44px] px-3 rounded-2xl border inline-flex items-center gap-2 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-95 ${
                      selected
                        ? 'bg-[#8538FD]/16 border-[#8538FD] text-ink'
                        : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                    }`}
                  >
                    <CategoryIcon name={opt.id} size={16} color={selected ? '#9C74FD' : undefined} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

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
              maxLength={40}
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>

          <div className={editingBookId ? 'flex flex-col' : 'grid grid-cols-2 gap-3'}>
            <div>
              <label htmlFor="b-curr" className="block text-xs text-muted mb-1">
                Mata Uang
              </label>
              <TaksaSelect
                id="b-curr"
                label="Mata Uang"
                sheetTitle="Pilih Mata Uang"
                sheetSubtitle="Simbol mata uang yang dipakai pada seluruh kartu dan grafik"
                value={bCurrency}
                onChange={setBCurrency}
                disabled={saveBookAction.busy}
                options={BOOK_CURRENCY_OPTIONS}
              />
            </div>

            {!editingBookId ? (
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
                  className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm taksa-num text-ink"
                />
              </div>
            ) : null}
          </div>

          {bookError ? (
            <p role="alert" className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2">
              {bookError}
            </p>
          ) : null}

          <ActionButton
            type="submit"
            loading={saveBookAction.busy}
            loadingLabel={editingBookId ? 'Menyimpan buku kas...' : 'Membuat buku kas...'}
            className="w-full min-h-[50px] text-sm"
          >
            {editingBookId ? 'Simpan Perubahan' : 'Buat Buku Kas'}
          </ActionButton>

          {editingBookId ? (
            <button
              type="button"
              disabled={books.length <= 1 || saveBookAction.busy}
              onClick={() => {
                const target = books.find((b) => b.id === editingBookId) ?? null;
                if (target) {
                  setDeleteBookError(null);
                  setDeletingBookTarget(target);
                }
              }}
              className="w-full min-h-[44px] rounded-full bg-danger/12 text-danger text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-danger/20 disabled:opacity-40"
            >
              <Trash size={15} weight="duotone" aria-hidden="true" />
              {books.length <= 1 ? 'Buku Kas Terakhir Tidak Bisa Dihapus' : 'Hapus Buku Kas Ini'}
            </button>
          ) : null}
        </form>
      </BottomSheet>

      {/* Delete Book Confirmation Sheet */}
      <BottomSheet
        open={deletingBookTarget !== null}
        onClose={() => setDeletingBookTarget(null)}
        busy={deleteBookAction.busy}
        title="Hapus Buku Kas"
        subtitle={deletingBookTarget?.name}
      >
        {deletingBookTarget ? (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-muted leading-relaxed">
              Seluruh dompet, transaksi, kategori, anggaran, jadwal rutin, target tabungan, dan catatan utang di buku kas ini akan dihapus permanen dari perangkat.
            </p>
            {deleteBookError ? (
              <p role="alert" className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2">
                {deleteBookError}
              </p>
            ) : null}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={deleteBookAction.busy}
                onClick={() => setDeletingBookTarget(null)}
                className="min-h-[48px] rounded-full bg-surface-alt text-sm font-semibold text-ink disabled:opacity-50"
              >
                Batal
              </button>
              <ActionButton
                type="button"
                variant="danger"
                loading={deleteBookAction.busy}
                loadingLabel="Menghapus..."
                onClick={() => void handleConfirmDeleteBook()}
                className="min-h-[48px] text-sm"
              >
                Hapus Permanen
              </ActionButton>
            </div>
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}
