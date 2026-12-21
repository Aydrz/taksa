import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowsLeftRight,
  CaretDown,
  CaretLeft,
  Check,
  CreditCard,
  Eye,
  EyeSlash,
  GearSix,
  HandCoins,
  House,
  ListChecks,
  Moon,
  PencilSimple,
  PiggyBank,
  Plus,
  Pulse,
  Repeat,
  Sun,
  Trash,
} from '@phosphor-icons/react';
import { BOOK_CURRENCY_OPTIONS, BOOK_ICON_OPTIONS } from '../../data/bookOptions';
import { useAsyncAction, useKeyedAsyncAction } from '../../hooks/useAsyncAction';
import { useTaksa, type ActiveTab } from '../../hooks/useTaksaStore';
import type { Book } from '../../types/finance';
import { formatNumberInput, parseNumberInput } from '../../utils/format';
import { ActionButton, LoadingSpinner } from '../ui/ActionButton';
import { BottomSheet } from '../ui/BottomSheet';
import { CategoryIcon } from '../ui/CategoryIcon';
import { TaksaMark } from '../ui/TaksaMark';
import { TaksaSelect } from '../ui/TaksaSelect';
import { UndoToast } from '../ui/UndoToast';
import { AmbientBackdrop } from './AmbientBackdrop';
import { FloatingBottomDock } from './FloatingBottomDock';

const DESKTOP_NAV: Array<{ tab: ActiveTab; label: string; icon: (active: boolean) => ReactNode }> = [
  { tab: 'home', label: 'Beranda', icon: (a) => <House size={19} weight={a ? 'duotone' : 'regular'} aria-hidden="true" /> },
  { tab: 'history', label: 'Riwayat', icon: (a) => <ArrowsLeftRight size={19} weight={a ? 'bold' : 'regular'} aria-hidden="true" /> },
  { tab: 'budget', label: 'Analitik & Anggaran', icon: (a) => <Pulse size={19} weight={a ? 'bold' : 'regular'} aria-hidden="true" /> },
  { tab: 'plans', label: 'Rencana Arus Kas', icon: (a) => <ListChecks size={19} weight={a ? 'duotone' : 'regular'} aria-hidden="true" /> },
  { tab: 'wallets', label: 'Dompet & Buku', icon: (a) => <CreditCard size={19} weight={a ? 'duotone' : 'regular'} aria-hidden="true" /> },
  { tab: 'recurring', label: 'Transaksi Rutin', icon: (a) => <Repeat size={19} weight={a ? 'bold' : 'regular'} aria-hidden="true" /> },
  { tab: 'goals', label: 'Target Tabungan', icon: (a) => <PiggyBank size={19} weight={a ? 'duotone' : 'regular'} aria-hidden="true" /> },
  { tab: 'debts', label: 'Utang & Piutang', icon: (a) => <HandCoins size={19} weight={a ? 'duotone' : 'regular'} aria-hidden="true" /> },
  { tab: 'settings', label: 'Pengaturan', icon: (a) => <GearSix size={19} weight={a ? 'duotone' : 'regular'} aria-hidden="true" /> },
];

export function MobileShell({ children }: { children: ReactNode }) {
  const {
    settings,
    switchingBook,
    books,
    activeBook,
    activeTab,
    setActiveTab,
    switchBook,
    createBook,
    updateBook,
    deleteBook,
    togglePrivacyBlur,
    setTheme,
    openQuickAdd,
    bookSwitcherOpen,
    setBookSwitcherOpen,
  } = useTaksa();

  const [bookFormMode, setBookFormMode] = useState<'none' | 'create' | 'edit'>('none');
  const [editingBookObj, setEditingBookObj] = useState<Book | null>(null);
  const [confirmDeleteBookObj, setConfirmDeleteBookObj] = useState<Book | null>(null);
  const [bookName, setBookName] = useState('');
  const [bookCurrency, setBookCurrency] = useState('IDR');
  const [bookIcon, setBookIcon] = useState('Briefcase');
  const [bookBalance, setBookBalance] = useState('');
  const [bookError, setBookError] = useState<string | null>(null);
  const saveBookAction = useAsyncAction();
  const deleteBookAction = useAsyncAction();
  const switchBookAction = useKeyedAsyncAction({ minDurationMs: 140 });

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  const openBookModal = () => {
    setBookFormMode('none');
    setEditingBookObj(null);
    setConfirmDeleteBookObj(null);
    setBookError(null);
    setBookSwitcherOpen(true);
  };

  const openInlineCreateBook = () => {
    setBookFormMode('create');
    setEditingBookObj(null);
    setConfirmDeleteBookObj(null);
    setBookName('');
    setBookCurrency('IDR');
    setBookIcon('Briefcase');
    setBookBalance('');
    setBookError(null);
  };

  const openInlineEditBook = (book: Book) => {
    setBookFormMode('edit');
    setEditingBookObj(book);
    setConfirmDeleteBookObj(null);
    setBookName(book.name);
    setBookCurrency(book.currency);
    setBookIcon(book.icon || 'Briefcase');
    setBookBalance('');
    setBookError(null);
  };

  const handleSaveBook = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = bookName.trim();
    if (!trimmed) {
      setBookError('Nama buku kas wajib diisi.');
      return;
    }
    setBookError(null);
    const savedOk = await saveBookAction.run(async () => {
      try {
        if (bookFormMode === 'edit' && editingBookObj) {
          await updateBook(editingBookObj.id, {
            name: trimmed,
            currency: bookCurrency,
            icon: bookIcon,
          });
        } else {
          const created = await createBook(
            trimmed,
            bookCurrency,
            bookIcon,
            parseNumberInput(bookBalance),
          );
          await switchBook(created.id);
        }
        return true;
      } catch (err) {
        setBookError(err instanceof Error ? err.message : 'Gagal menyimpan buku kas.');
        return false;
      }
    });
    if (savedOk) {
      setBookName('');
      setBookBalance('');
      setEditingBookObj(null);
      setBookFormMode('none');
      if (bookFormMode === 'create') {
        setBookSwitcherOpen(false);
      }
    }
  };

  const handleConfirmDeleteInlineBook = async () => {
    if (!confirmDeleteBookObj || deleteBookAction.busy) return;
    setBookError(null);
    const deleted = await deleteBookAction.run(async () => {
      try {
        await deleteBook(confirmDeleteBookObj.id);
        return true;
      } catch (err) {
        setBookError(err instanceof Error ? err.message : 'Gagal menghapus buku kas.');
        return false;
      }
    });
    if (deleted) {
      setConfirmDeleteBookObj(null);
      setEditingBookObj(null);
      setBookFormMode('none');
    }
  };

  const isDark =
    settings?.theme === 'dark' ||
    (settings?.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const isHome = activeTab === 'home';

  return (
    <div className="relative min-h-[100dvh] bg-bg text-ink flex flex-col lg:flex-row">
      <AmbientBackdrop />
      {switchingBook ? (
        <div
          role="progressbar"
          aria-label="Memuat buku kas"
          className="no-print fixed top-0 inset-x-0 h-[2.5px] z-50 overflow-hidden bg-transparent pointer-events-none"
        >
          <div className="taksa-progress-bar h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#9C74FD] to-[#8538FD]" />
        </div>
      ) : null}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#8538FD] focus:text-white"
      >
        Langsung ke konten utama
      </a>

      {/* Desktop navigation rail */}
      <aside className="no-print relative z-10 hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-[100dvh] border-r border-[var(--taksa-border-subtle)] bg-surface/92 backdrop-blur-md px-4 py-6">
        <div className="flex items-center gap-2.5 px-2 mb-6">
          <TaksaMark size={26} />
          <span className="text-xl font-semibold tracking-tight">Taksa</span>
        </div>

        <button
          type="button"
          onClick={() => openQuickAdd('expense')}
          className="taksa-cta-pill w-full min-h-[48px] rounded-full font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition-transform mb-6"
        >
          <Plus size={18} weight="bold" aria-hidden="true" />
          Catat Transaksi
        </button>

        <nav aria-label="Navigasi desktop" className="flex flex-col gap-1 flex-1 overflow-y-auto">
          {DESKTOP_NAV.map((item) => {
            const active = activeTab === item.tab;
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => setActiveTab(item.tab)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[44px] px-3.5 rounded-full flex items-center gap-3 text-sm transition-colors ${
                  active
                    ? 'bg-surface-alt text-ink font-medium border border-[var(--taksa-border-subtle)]'
                    : 'text-muted hover:text-ink hover:bg-surface-alt/50'
                }`}
              >
                <span className={active ? 'text-[#9C74FD]' : 'text-muted'}>{item.icon(active)}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[var(--taksa-border-subtle)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void togglePrivacyBlur()}
            aria-label={settings?.privacyBlur ? 'Tampilkan nominal saldo' : 'Sembunyikan nominal saldo'}
            className="flex-1 min-h-[44px] px-3 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium text-ink flex items-center justify-center gap-2 hover:opacity-85"
          >
            {settings?.privacyBlur ? (
              <EyeSlash size={16} weight="regular" aria-hidden="true" />
            ) : (
              <Eye size={16} weight="regular" aria-hidden="true" />
            )}
            <span>{settings?.privacyBlur ? 'Disamarkan' : 'Blur Saldo'}</span>
          </button>
          <button
            type="button"
            onClick={() => void setTheme(isDark ? 'light' : 'dark')}
            aria-label={isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
            className="w-11 h-11 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] flex items-center justify-center text-ink hover:opacity-85"
          >
            {isDark ? <Sun size={18} weight="duotone" aria-hidden="true" /> : <Moon size={18} weight="duotone" aria-hidden="true" />}
          </button>
        </div>
      </aside>

      {/* Main viewport container */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Desktop subtle top bar */}
        <header className="no-print hidden lg:block sticky top-0 z-20 bg-bg/88 backdrop-blur-md px-6 pt-4 pb-3">
          <div className="max-w-[880px] mx-auto flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={openBookModal}
              aria-label={`Pilih buku kas aktif, saat ini ${activeBook ? `${activeBook.name} ${activeBook.currency}` : 'Pribadi'}`}
              aria-haspopup="dialog"
              aria-expanded={bookSwitcherOpen}
              className="taksa-circle-btn min-h-[42px] px-4 rounded-full text-sm font-medium text-ink inline-flex items-center gap-2 hover:opacity-90"
            >
              <span className="truncate">{activeBook ? `${activeBook.name} (${activeBook.currency})` : 'Pilih Buku'}</span>
              <CaretDown size={14} weight="bold" aria-hidden="true" className="text-muted shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => void togglePrivacyBlur()}
              aria-label={settings?.privacyBlur ? 'Tampilkan nominal saldo' : 'Samarkan nominal saldo'}
              aria-pressed={Boolean(settings?.privacyBlur)}
              className="taksa-circle-btn w-11 h-11 rounded-full flex items-center justify-center text-ink hover:opacity-90"
            >
              {settings?.privacyBlur ? (
                <EyeSlash size={18} weight="regular" aria-hidden="true" />
              ) : (
                <Eye size={18} weight="regular" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {/* Mobile minimalist Behance sub-page top chrome (hidden on Home where Hero owns the top) */}
        {!isHome ? (
          <header className="no-print lg:hidden px-5 pt-[max(0.85rem,env(safe-area-inset-top))] pb-1">
            <div className="max-w-[460px] mx-auto flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                aria-label="Kembali ke Beranda"
                className="taksa-circle-btn w-11 h-11 rounded-full flex items-center justify-center text-ink active:scale-95 transition-transform shrink-0"
              >
                <CaretLeft size={18} weight="bold" aria-hidden="true" />
              </button>

              <button
                type="button"
                id="book-switcher"
                onClick={openBookModal}
                aria-label={`Pilih buku kas aktif, saat ini ${activeBook ? `${activeBook.name} ${activeBook.currency}` : 'Pribadi'}`}
                aria-haspopup="dialog"
                aria-expanded={bookSwitcherOpen}
                className="taksa-circle-btn min-h-[40px] px-3.5 rounded-full text-xs font-medium text-ink inline-flex items-center gap-1.5 max-w-[180px]"
              >
                <span className="truncate">
                  {activeBook ? `${activeBook.name} (${activeBook.currency})` : 'Pilih Buku'}
                </span>
                <CaretDown size={13} weight="bold" aria-hidden="true" className="text-muted shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab(activeTab === 'settings' ? 'wallets' : 'settings')}
                aria-label="Pengaturan"
                className="taksa-circle-btn w-11 h-11 rounded-full flex items-center justify-center text-ink active:scale-95 transition-transform shrink-0"
              >
                <GearSix size={18} weight="regular" aria-hidden="true" />
              </button>
            </div>
          </header>
        ) : null}

        <main
          id="main-content"
          className={`flex-1 w-full max-w-[460px] lg:max-w-[880px] mx-auto px-5 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 ${
            isHome
              ? 'pt-[max(0.75rem,env(safe-area-inset-top))] lg:pt-2'
              : 'pt-3 lg:pt-2'
          }`}
        >
          {children}
        </main>
      </div>

      <UndoToast />
      <FloatingBottomDock />

      <BottomSheet
        open={bookSwitcherOpen}
        onClose={() => setBookSwitcherOpen(false)}
        busy={saveBookAction.busy || deleteBookAction.busy || switchBookAction.hasAnyBusy}
        title="Pilih Buku Kas"
        subtitle="Dompet, transaksi, dan anggaran terpisah di tiap buku"
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            {books.map((book) => {
              const isCurrent = book.id === activeBook?.id;
              const isSwitchingThis = switchBookAction.isBusy(book.id);
              return (
                <div
                  key={book.id}
                  className={`w-full min-h-[54px] px-3.5 py-2 rounded-2xl border flex items-center justify-between gap-2 transition-[colors,border-color] duration-150 ${
                    isCurrent
                      ? 'bg-[#8538FD]/14 border-[#8538FD] text-ink'
                      : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-ink hover:border-[#8538FD]/50'
                  }`}
                >
                  <button
                    type="button"
                    disabled={saveBookAction.busy || deleteBookAction.busy || switchBookAction.hasAnyBusy}
                    aria-busy={isSwitchingThis || undefined}
                    onClick={() =>
                      void switchBookAction
                        .run(book.id, async () => {
                          await switchBook(book.id);
                          return true;
                        })
                        .then((done) => {
                          if (done) setBookSwitcherOpen(false);
                        })
                    }
                    aria-current={isCurrent ? 'true' : undefined}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left active:scale-[0.99] disabled:opacity-70 transition-transform"
                  >
                    <span className="w-9 h-9 rounded-full bg-surface flex items-center justify-center shrink-0">
                      <CategoryIcon name={book.icon} size={17} color={isCurrent ? '#9C74FD' : undefined} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{book.name}</p>
                      <p className="text-xs text-muted">{isSwitchingThis ? 'Membuka buku...' : book.currency}</p>
                    </div>
                    {isSwitchingThis ? (
                      <LoadingSpinner size={16} className="text-primary shrink-0" />
                    ) : isCurrent ? (
                      <span className="w-6 h-6 rounded-full bg-[#8538FD] text-white flex items-center justify-center shrink-0">
                        <Check size={13} weight="bold" aria-hidden="true" />
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    disabled={saveBookAction.busy || deleteBookAction.busy || switchBookAction.hasAnyBusy}
                    onClick={() => openInlineEditBook(book)}
                    aria-label={`Ubah buku kas ${book.name}`}
                    className="w-9 h-9 rounded-full bg-surface text-muted hover:text-ink flex items-center justify-center shrink-0 active:scale-90 transition-[transform,color] disabled:opacity-50"
                  >
                    <PencilSimple size={14} weight="duotone" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>

          {confirmDeleteBookObj ? (
            <div className="taksa-panel-enter rounded-2xl bg-surface-alt border border-danger/40 p-4 flex flex-col gap-3">
              <div>
                <p className="text-sm font-semibold text-ink">Hapus "{confirmDeleteBookObj.name}"</p>
                <p className="text-xs text-muted mt-1 leading-relaxed">
                  Seluruh dompet, transaksi, anggaran, dan catatan utang di buku ini akan dihapus permanen.
                </p>
              </div>
              {bookError ? (
                <p role="alert" className="text-xs text-danger">
                  {bookError}
                </p>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={deleteBookAction.busy}
                  onClick={() => setConfirmDeleteBookObj(null)}
                  className="min-h-[44px] rounded-full bg-surface border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink disabled:opacity-50"
                >
                  Batal
                </button>
                <ActionButton
                  type="button"
                  variant="danger"
                  loading={deleteBookAction.busy}
                  loadingLabel="Menghapus..."
                  onClick={() => void handleConfirmDeleteInlineBook()}
                  className="min-h-[44px] text-xs px-3"
                >
                  Hapus Permanen
                </ActionButton>
              </div>
            </div>
          ) : bookFormMode !== 'none' ? (
            <form
              onSubmit={(e) => void handleSaveBook(e)}
              className="taksa-panel-enter rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink">
                  {bookFormMode === 'edit' ? `Ubah Buku "${editingBookObj?.name}"` : 'Buku Kas Baru'}
                </p>
                {bookFormMode === 'edit' && editingBookObj ? (
                  <button
                    type="button"
                    disabled={books.length <= 1 || saveBookAction.busy}
                    onClick={() => {
                      setBookError(null);
                      setConfirmDeleteBookObj(editingBookObj);
                    }}
                    aria-label="Hapus buku kas"
                    className="min-h-[32px] px-2.5 rounded-full bg-danger/12 text-danger text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-35"
                  >
                    <Trash size={12} weight="duotone" aria-hidden="true" />
                    Hapus
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto taksa-no-scrollbar pb-0.5">
                {BOOK_ICON_OPTIONS.map((opt) => {
                  const active = bookIcon === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={saveBookAction.busy}
                      onClick={() => setBookIcon(opt.id)}
                      aria-label={`Pilih ikon ${opt.label}`}
                      className={`shrink-0 min-h-[36px] px-2.5 rounded-xl border inline-flex items-center gap-1.5 text-[11px] font-medium ${
                        active
                          ? 'bg-[#8538FD]/16 border-[#8538FD] text-ink'
                          : 'bg-surface border-[var(--taksa-border-subtle)] text-muted'
                      }`}
                    >
                      <CategoryIcon name={opt.id} size={14} color={active ? '#9C74FD' : undefined} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <div>
                <label htmlFor="quick-book-name" className="block text-xs text-muted mb-1">
                  Nama Buku
                </label>
                <input
                  id="quick-book-name"
                  type="text"
                  autoFocus
                  disabled={saveBookAction.busy}
                  value={bookName}
                  onChange={(e) => {
                    setBookName(e.target.value);
                    setBookError(null);
                  }}
                  placeholder="Misal: Usaha atau Proyek"
                  maxLength={40}
                  className="w-full min-h-[44px] rounded-xl bg-surface border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink disabled:opacity-60"
                />
              </div>

              <div className={bookFormMode === 'edit' ? 'flex flex-col' : 'grid grid-cols-2 gap-2'}>
                <div>
                  <label htmlFor="quick-book-curr" className="block text-xs text-muted mb-1">
                    Mata Uang
                  </label>
                  <TaksaSelect
                    id="quick-book-curr"
                    label="Mata Uang"
                    sheetTitle="Pilih Mata Uang"
                    value={bookCurrency}
                    onChange={setBookCurrency}
                    disabled={saveBookAction.busy}
                    options={BOOK_CURRENCY_OPTIONS}
                  />
                </div>
                {bookFormMode === 'create' ? (
                  <div>
                    <label htmlFor="quick-book-balance" className="block text-xs text-muted mb-1">
                      Saldo Awal Tunai
                    </label>
                    <input
                      id="quick-book-balance"
                      type="text"
                      inputMode="numeric"
                      disabled={saveBookAction.busy}
                      value={bookBalance}
                      onChange={(e) => setBookBalance(formatNumberInput(e.target.value))}
                      placeholder="0"
                      className="w-full min-h-[46px] rounded-xl bg-surface border border-[var(--taksa-border-subtle)] px-3.5 text-sm taksa-num text-ink disabled:opacity-60"
                    />
                  </div>
                ) : null}
              </div>

              {bookError ? (
                <p role="alert" className="text-xs text-danger">
                  {bookError}
                </p>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={saveBookAction.busy}
                  onClick={() => {
                    setBookFormMode('none');
                    setEditingBookObj(null);
                  }}
                  className="min-h-[44px] rounded-full bg-surface border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink disabled:opacity-50"
                >
                  Batal
                </button>
                <ActionButton
                  type="submit"
                  loading={saveBookAction.busy}
                  loadingLabel={bookFormMode === 'edit' ? 'Menyimpan...' : 'Membuat...'}
                  className="min-h-[44px] text-xs px-3"
                >
                  {bookFormMode === 'edit' ? 'Simpan' : 'Buat & Aktifkan'}
                </ActionButton>
              </div>
            </form>
          ) : (
            <button
              type="button"
              disabled={switchBookAction.hasAnyBusy}
              onClick={openInlineCreateBook}
              className="taksa-cta-pill w-full min-h-[48px] rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.985] disabled:opacity-50"
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              Buat Buku Kas Baru
            </button>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
