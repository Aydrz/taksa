import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { currentMonthLocal, currentTimeLocal, todayIsoLocal } from '../data/defaultSeeds';
import { financeRepository } from '../data/indexedDbRepository';
import {
  registerNativeBackHandler,
  requestPersistentLocalStorage,
  syncNativeStatusBar,
} from '../utils/nativeAndroid';
import type {
  CreateCategoryInput,
  CreateDebtInput,
  CreateGoalInput,
  CreateRecurringRuleInput,
  CreateTransactionInput,
  CreateWalletInput,
  RecordDebtPaymentInput,
  UpsertBudgetInput,
} from '../data/repository';
import type {
  AppSettings,
  BackupPayloadV1,
  Book,
  Budget,
  Category,
  Debt,
  RecurringRule,
  SavingsGoal,
  ThemePreference,
  Transaction,
  Wallet,
} from '../types/finance';

export type ActiveTab =
  | 'home'
  | 'history'
  | 'budget'
  | 'more'
  | 'wallets'
  | 'recurring'
  | 'goals'
  | 'debts'
  | 'settings';

export interface UndoState {
  message: string;
  transactionId?: string;
}

interface TaksaContextValue {
  loading: boolean;
  switchingBook: boolean;
  error: string | null;
  settings: AppSettings | null;
  books: Book[];
  activeBook: Book | null;
  wallets: Wallet[];
  allWallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  recurringRules: RecurringRule[];
  dueReminders: RecurringRule[];
  goals: SavingsGoal[];
  debts: Debt[];
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  quickAddOpen: boolean;
  quickAddMode: 'expense' | 'income' | 'transfer';
  editingTransaction: Transaction | null;
  openQuickAdd: (mode?: 'expense' | 'income' | 'transfer', editTx?: Transaction | null) => void;
  closeQuickAdd: () => void;
  bookSwitcherOpen: boolean;
  setBookSwitcherOpen: (open: boolean) => void;
  isLocked: boolean;
  unlockApp: () => void;
  undoState: UndoState | null;
  dismissUndo: () => void;
  performUndoDelete: () => Promise<void>;
  notify: (message: string) => void;
  refreshAll: () => Promise<void>;

  switchBook: (bookId: string) => Promise<void>;
  createBook: (name: string, currency?: string, icon?: string, initialBalance?: number) => Promise<Book>;
  updateBook: (id: string, patch: Partial<Pick<Book, 'name' | 'currency' | 'icon' | 'isArchived'>>) => Promise<void>;
  deleteBook: (id: string) => Promise<void>;
  setTheme: (theme: ThemePreference) => Promise<void>;
  togglePrivacyBlur: () => Promise<void>;
  completeOnboarding: (bookName?: string, initialWalletBalance?: number) => Promise<void>;
  updateSecuritySettings: (patch: Partial<AppSettings>) => Promise<void>;

  saveTransaction: (input: Omit<CreateTransactionInput, 'bookId'>, editId?: string) => Promise<void>;
  deleteTransactionWithUndo: (id: string) => Promise<void>;
  createWallet: (input: Omit<CreateWalletInput, 'bookId'>) => Promise<void>;
  updateWallet: (
    id: string,
    patch: Partial<
      Pick<
        Wallet,
        'name' | 'type' | 'color' | 'icon' | 'provider' | 'lastFour' | 'customLogoDataUrl' | 'initialBalance' | 'isArchived'
      >
    >,
  ) => Promise<void>;
  deleteWallet: (id: string) => Promise<void>;
  createCategory: (input: Omit<CreateCategoryInput, 'bookId'>) => Promise<void>;
  updateCategory: (id: string, patch: Partial<Pick<Category, 'name' | 'icon' | 'color' | 'isArchived'>>) => Promise<void>;
  upsertBudget: (input: Omit<UpsertBudgetInput, 'bookId'>) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;
  createRecurringRule: (input: Omit<CreateRecurringRuleInput, 'bookId'>) => Promise<void>;
  toggleRecurringRule: (id: string, isActive: boolean) => Promise<void>;
  deleteRecurringRule: (id: string) => Promise<void>;
  confirmReminder: (ruleId: string) => Promise<void>;
  createGoal: (input: Omit<CreateGoalInput, 'bookId'>) => Promise<void>;
  adjustGoal: (goalId: string, delta: number, syncWalletId: string | null) => Promise<void>;
  createDebt: (input: Omit<CreateDebtInput, 'bookId'>) => Promise<void>;
  recordDebtPayment: (input: Omit<RecordDebtPaymentInput, 'date' | 'time'>) => Promise<void>;
  exportBackupPayload: () => Promise<BackupPayloadV1>;
  restoreBackupPayload: (payload: BackupPayloadV1) => Promise<void>;
}

const TaksaContext = createContext<TaksaContextValue | null>(null);

function applyThemeToDocument(pref: ThemePreference): void {
  try {
    localStorage.setItem('taksa_theme', pref);
  } catch {
    // Ignore storage quota or private mode restrictions.
  }
  const resolved =
    pref === 'system'
      ? window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark'
      : pref;
  document.documentElement.setAttribute('data-theme', resolved);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? '#000000' : '#fafafc');
  }
  void syncNativeStatusBar(resolved);
}

export function TaksaProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [switchingBook, setSwitchingBook] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [allWallets, setAllWallets] = useState<Wallet[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [dueReminders, setDueReminders] = useState<RecurringRule[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);

  const [selectedMonth, setSelectedMonth] = useState(currentMonthLocal());
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddMode, setQuickAddMode] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [bookSwitcherOpen, setBookSwitcherOpen] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [undoState, setUndoState] = useState<UndoState | null>(null);

  const undoTimerRef = useRef<number | null>(null);
  const initialLockCheckedRef = useRef(false);
  const switchLockRef = useRef(false);

  const notify = useCallback((message: string, transactionId?: string) => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoState({ message, transactionId });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoState(null);
      undoTimerRef.current = null;
    }, 5000);
  }, []);

  const dismissUndo = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(null);
  }, []);

  const loadBookData = useCallback(async (bookId: string, loadedSettings: AppSettings) => {
    const today = todayIsoLocal();
    const recurringResult = await financeRepository.processDueRecurringRules(bookId, today);
    const [
      bookList,
      walletList,
      categoryList,
      txList,
      budgetList,
      ruleList,
      goalList,
      debtList,
    ] = await Promise.all([
      financeRepository.listBooks(false),
      financeRepository.listWallets(bookId, true),
      financeRepository.listCategories(bookId, true),
      financeRepository.listTransactions(bookId, false),
      financeRepository.listBudgets(bookId),
      financeRepository.listRecurringRules(bookId),
      financeRepository.listGoals(bookId),
      financeRepository.listDebts(bookId),
    ]);

    setSettings(loadedSettings);
    setBooks(bookList);
    setAllWallets(walletList);
    setCategories(categoryList);
    setTransactions(txList);
    setBudgets(budgetList);
    setRecurringRules(ruleList);
    setDueReminders(recurringResult.dueReminders);
    setGoals(goalList);
    setDebts(debtList);

    if (recurringResult.autoCreated.length > 0) {
      notify(`${recurringResult.autoCreated.length} transaksi rutin dicatat otomatis.`);
    }
  }, [notify]);

  const refreshAll = useCallback(async () => {
    try {
      setError(null);
      const currentSettings = await financeRepository.ensureInitialized();
      applyThemeToDocument(currentSettings.theme);
      if (!initialLockCheckedRef.current) {
        initialLockCheckedRef.current = true;
        if (currentSettings.pinEnabled && currentSettings.pinHash && currentSettings.pinSalt) {
          setIsLocked(true);
        }
      }
      await loadBookData(currentSettings.activeBookId, currentSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data lokal IndexedDB.');
    } finally {
      setLoading(false);
    }
  }, [loadBookData]);

  useEffect(() => {
    void requestPersistentLocalStorage();
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    const moreSubTabs: ActiveTab[] = ['wallets', 'recurring', 'goals', 'debts', 'settings'];
    return registerNativeBackHandler(() => {
      if (quickAddOpen) {
        setQuickAddOpen(false);
        setEditingTransaction(null);
        return true;
      }
      if (bookSwitcherOpen) {
        setBookSwitcherOpen(false);
        return true;
      }
      const openDialogs = document.querySelectorAll('dialog.taksa-sheet[open]');
      if (openDialogs.length > 0) {
        const topDialog = openDialogs[openDialogs.length - 1] as HTMLDialogElement;
        topDialog.dispatchEvent(new Event('cancel', { cancelable: true }));
        return true;
      }
      if (moreSubTabs.includes(activeTab)) {
        setActiveTab('more');
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    });
  }, [activeTab, bookSwitcherOpen, quickAddOpen]);

  useEffect(() => {
    if (!settings || settings.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const handler = () => applyThemeToDocument('system');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [settings]);

  // Auto-lock when app stays hidden longer than autoLockMinutes.
  useEffect(() => {
    if (!settings?.pinEnabled || !settings.pinHash || settings.autoLockMinutes <= 0) return;
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
      } else if (hiddenAt !== null) {
        const elapsedMin = (Date.now() - hiddenAt) / 60_000;
        if (elapsedMin >= settings.autoLockMinutes) {
          setIsLocked(true);
        }
        hiddenAt = null;
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [settings?.pinEnabled, settings?.pinHash, settings?.autoLockMinutes]);

  const activeBook = useMemo(
    () => books.find((b) => b.id === settings?.activeBookId) ?? books[0] ?? null,
    [books, settings?.activeBookId],
  );

  const wallets = useMemo(() => allWallets.filter((w) => !w.isArchived), [allWallets]);

  const openQuickAdd = useCallback(
    (mode: 'expense' | 'income' | 'transfer' = 'expense', editTx: Transaction | null = null) => {
      setEditingTransaction(editTx);
      setQuickAddMode(editTx ? editTx.type : mode);
      setQuickAddOpen(true);
    },
    [],
  );

  const closeQuickAdd = useCallback(() => {
    setQuickAddOpen(false);
    setEditingTransaction(null);
  }, []);

  const switchBook = useCallback(
    async (bookId: string) => {
      if (switchLockRef.current) return;
      switchLockRef.current = true;
      setSwitchingBook(true);
      try {
        const updated = await financeRepository.updateSettings({ activeBookId: bookId });
        await loadBookData(bookId, updated);
      } finally {
        switchLockRef.current = false;
        setSwitchingBook(false);
      }
    },
    [loadBookData],
  );

  const createBook = useCallback(
    async (name: string, currency = 'IDR', icon = 'Briefcase', initialBalance = 0) => {
      const created = await financeRepository.createBook(name, currency, icon, initialBalance);
      const updated = await financeRepository.updateSettings({ activeBookId: created.id });
      await loadBookData(created.id, updated);
      notify(`Buku kas "${created.name}" dibuat.`);
      return created;
    },
    [loadBookData, notify],
  );

  const updateBook = useCallback(
    async (id: string, patch: Partial<Pick<Book, 'name' | 'currency' | 'icon' | 'isArchived'>>) => {
      await financeRepository.updateBook(id, patch);
      await refreshAll();
      notify('Buku kas diperbarui.');
    },
    [notify, refreshAll],
  );

  const deleteBook = useCallback(
    async (id: string) => {
      await financeRepository.deleteBook(id);
      await refreshAll();
      notify('Buku kas dihapus.');
    },
    [notify, refreshAll],
  );

  const setTheme = useCallback(async (theme: ThemePreference) => {
    applyThemeToDocument(theme);
    const updated = await financeRepository.updateSettings({ theme });
    setSettings(updated);
  }, []);

  const togglePrivacyBlur = useCallback(async () => {
    if (!settings) return;
    const updated = await financeRepository.updateSettings({ privacyBlur: !settings.privacyBlur });
    setSettings(updated);
  }, [settings]);

  const completeOnboarding = useCallback(
    async (bookName?: string, initialWalletBalance?: number) => {
      if (!settings) return;
      if (bookName && bookName.trim() && activeBook && bookName.trim() !== activeBook.name) {
        await financeRepository.updateBook(activeBook.id, { name: bookName.trim() });
      }
      if (
        initialWalletBalance !== undefined &&
        initialWalletBalance > 0 &&
        wallets[0] &&
        wallets[0].initialBalance === 0
      ) {
        await financeRepository.createTransaction({
          bookId: settings.activeBookId,
          type: 'income',
          amount: initialWalletBalance,
          walletId: wallets[0].id,
          categoryId: categories.find((c) => c.type === 'income')?.id ?? null,
          date: todayIsoLocal(),
          time: currentTimeLocal(),
          note: 'Saldo awal',
        });
      }
      const updated = await financeRepository.updateSettings({ onboardingCompleted: true });
      await loadBookData(updated.activeBookId, updated);
    },
    [activeBook, categories, loadBookData, settings, wallets],
  );

  const updateSecuritySettings = useCallback(async (patch: Partial<AppSettings>) => {
    const updated = await financeRepository.updateSettings(patch);
    setSettings(updated);
  }, []);

  const saveTransaction = useCallback(
    async (input: Omit<CreateTransactionInput, 'bookId'>, editId?: string) => {
      if (!settings) return;
      if (editId) {
        await financeRepository.updateTransaction(editId, { ...input, bookId: settings.activeBookId });
        notify('Transaksi diperbarui.');
      } else {
        await financeRepository.createTransaction({ ...input, bookId: settings.activeBookId });
        notify('Transaksi dicatat.');
      }
      await loadBookData(settings.activeBookId, settings);
    },
    [loadBookData, notify, settings],
  );

  const deleteTransactionWithUndo = useCallback(
    async (id: string) => {
      if (!settings) return;
      await financeRepository.softDeleteTransaction(id);
      await loadBookData(settings.activeBookId, settings);
      notify('Transaksi dihapus.', id);
    },
    [loadBookData, notify, settings],
  );

  const performUndoDelete = useCallback(async () => {
    if (!undoState?.transactionId || !settings) return;
    const txId = undoState.transactionId;
    dismissUndo();
    await financeRepository.restoreTransaction(txId);
    await loadBookData(settings.activeBookId, settings);
    notify('Transaksi dikembalikan.');
  }, [dismissUndo, loadBookData, notify, settings, undoState?.transactionId]);

  const createWallet = useCallback(
    async (input: Omit<CreateWalletInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.createWallet({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify(`Dompet "${input.name}" ditambahkan.`);
    },
    [loadBookData, notify, settings],
  );

  const updateWallet = useCallback(
    async (
      id: string,
      patch: Partial<
        Pick<
          Wallet,
          'name' | 'type' | 'color' | 'icon' | 'provider' | 'lastFour' | 'customLogoDataUrl' | 'initialBalance' | 'isArchived'
        >
      >,
    ) => {
      if (!settings) return;
      await financeRepository.updateWallet(id, patch);
      await loadBookData(settings.activeBookId, settings);
      notify(patch.isArchived ? 'Dompet diarsipkan.' : patch.isArchived === false ? 'Dompet diaktifkan.' : 'Dompet diperbarui.');
    },
    [loadBookData, notify, settings],
  );

  const deleteWallet = useCallback(
    async (id: string) => {
      if (!settings) return;
      await financeRepository.deleteWallet(id);
      await loadBookData(settings.activeBookId, settings);
      notify('Dompet dihapus permanen.');
    },
    [loadBookData, notify, settings],
  );

  const createCategory = useCallback(
    async (input: Omit<CreateCategoryInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.createCategory({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify(`Kategori "${input.name}" ditambahkan.`);
    },
    [loadBookData, notify, settings],
  );

  const updateCategory = useCallback(
    async (id: string, patch: Partial<Pick<Category, 'name' | 'icon' | 'color' | 'isArchived'>>) => {
      if (!settings) return;
      await financeRepository.updateCategory(id, patch);
      await loadBookData(settings.activeBookId, settings);
    },
    [loadBookData, settings],
  );

  const upsertBudget = useCallback(
    async (input: Omit<UpsertBudgetInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.upsertBudget({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify('Anggaran disimpan.');
    },
    [loadBookData, notify, settings],
  );

  const deleteBudget = useCallback(
    async (id: string) => {
      if (!settings) return;
      await financeRepository.deleteBudget(id);
      await loadBookData(settings.activeBookId, settings);
      notify('Anggaran dihapus.');
    },
    [loadBookData, notify, settings],
  );

  const createRecurringRule = useCallback(
    async (input: Omit<CreateRecurringRuleInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.createRecurringRule({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify('Jadwal rutin disimpan.');
    },
    [loadBookData, notify, settings],
  );

  const toggleRecurringRule = useCallback(
    async (id: string, isActive: boolean) => {
      if (!settings) return;
      await financeRepository.updateRecurringRule(id, { isActive });
      await loadBookData(settings.activeBookId, settings);
    },
    [loadBookData, settings],
  );

  const deleteRecurringRule = useCallback(
    async (id: string) => {
      if (!settings) return;
      await financeRepository.deleteRecurringRule(id);
      await loadBookData(settings.activeBookId, settings);
      notify('Jadwal rutin dihapus.');
    },
    [loadBookData, notify, settings],
  );

  const confirmReminder = useCallback(
    async (ruleId: string) => {
      if (!settings) return;
      await financeRepository.confirmRecurringReminder(ruleId, todayIsoLocal(), currentTimeLocal());
      await loadBookData(settings.activeBookId, settings);
      notify('Tagihan rutin dicatat.');
    },
    [loadBookData, notify, settings],
  );

  const createGoal = useCallback(
    async (input: Omit<CreateGoalInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.createGoal({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify(`Target "${input.name}" dibuat.`);
    },
    [loadBookData, notify, settings],
  );

  const adjustGoal = useCallback(
    async (goalId: string, delta: number, syncWalletId: string | null) => {
      if (!settings) return;
      await financeRepository.adjustGoalBalance(goalId, delta, syncWalletId);
      await loadBookData(settings.activeBookId, settings);
      notify(delta > 0 ? 'Setoran target dicatat.' : 'Penarikan target dicatat.');
    },
    [loadBookData, notify, settings],
  );

  const createDebt = useCallback(
    async (input: Omit<CreateDebtInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.createDebt({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify('Catatan utang/piutang disimpan.');
    },
    [loadBookData, notify, settings],
  );

  const recordDebtPayment = useCallback(
    async (input: Omit<RecordDebtPaymentInput, 'date' | 'time'>) => {
      if (!settings) return;
      await financeRepository.recordDebtPayment({
        ...input,
        date: todayIsoLocal(),
        time: currentTimeLocal(),
      });
      await loadBookData(settings.activeBookId, settings);
      notify('Pembayaran cicilan dicatat.');
    },
    [loadBookData, notify, settings],
  );

  const exportBackupPayload = useCallback(async () => {
    const payload = await financeRepository.exportBackup();
    const updated = await financeRepository.getSettings();
    setSettings(updated);
    return payload;
  }, []);

  const restoreBackupPayload = useCallback(
    async (payload: BackupPayloadV1) => {
      await financeRepository.restoreBackup(payload);
      await refreshAll();
      notify('Data cadangan berhasil dipulihkan.');
    },
    [notify, refreshAll],
  );

  const value = useMemo<TaksaContextValue>(
    () => ({
      loading,
      switchingBook,
      error,
      settings,
      books,
      activeBook,
      wallets,
      allWallets,
      categories,
      transactions,
      budgets,
      recurringRules,
      dueReminders,
      goals,
      debts,
      selectedMonth,
      setSelectedMonth,
      activeTab,
      setActiveTab,
      quickAddOpen,
      quickAddMode,
      editingTransaction,
      openQuickAdd,
      closeQuickAdd,
      bookSwitcherOpen,
      setBookSwitcherOpen,
      isLocked,
      unlockApp: () => setIsLocked(false),
      undoState,
      dismissUndo,
      performUndoDelete,
      notify,
      refreshAll,
      switchBook,
      createBook,
      updateBook,
      deleteBook,
      setTheme,
      togglePrivacyBlur,
      completeOnboarding,
      updateSecuritySettings,
      saveTransaction,
      deleteTransactionWithUndo,
      createWallet,
      updateWallet,
      deleteWallet,
      createCategory,
      updateCategory,
      upsertBudget,
      deleteBudget,
      createRecurringRule,
      toggleRecurringRule,
      deleteRecurringRule,
      confirmReminder,
      createGoal,
      adjustGoal,
      createDebt,
      recordDebtPayment,
      exportBackupPayload,
      restoreBackupPayload,
    }),
    [
      loading,
      switchingBook,
      error,
      settings,
      books,
      activeBook,
      wallets,
      allWallets,
      categories,
      transactions,
      budgets,
      recurringRules,
      dueReminders,
      goals,
      debts,
      selectedMonth,
      activeTab,
      quickAddOpen,
      quickAddMode,
      editingTransaction,
      openQuickAdd,
      closeQuickAdd,
      bookSwitcherOpen,
      isLocked,
      undoState,
      dismissUndo,
      performUndoDelete,
      notify,
      refreshAll,
      switchBook,
      createBook,
      updateBook,
      deleteBook,
      setTheme,
      togglePrivacyBlur,
      completeOnboarding,
      updateSecuritySettings,
      saveTransaction,
      deleteTransactionWithUndo,
      createWallet,
      updateWallet,
      deleteWallet,
      createCategory,
      updateCategory,
      upsertBudget,
      deleteBudget,
      createRecurringRule,
      toggleRecurringRule,
      deleteRecurringRule,
      confirmReminder,
      createGoal,
      adjustGoal,
      createDebt,
      recordDebtPayment,
      exportBackupPayload,
      restoreBackupPayload,
    ],
  );

  return <TaksaContext.Provider value={value}>{children}</TaksaContext.Provider>;
}

export function useTaksa(): TaksaContextValue {
  const ctx = useContext(TaksaContext);
  if (!ctx) {
    throw new Error('useTaksa harus dipanggil di dalam TaksaProvider.');
  }
  return ctx;
}
