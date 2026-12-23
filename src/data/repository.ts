import type {
  AppSettings,
  BackupPayloadV1,
  Book,
  Budget,
  Category,
  CategoryType,
  Debt,
  DebtKind,
  DebtPayment,
  RecurringFrequency,
  RecurringMode,
  RecurringRule,
  SavingsGoal,
  Transaction,
  TransactionType,
  Wallet,
  WalletType,
} from '../types/finance';

export interface CreateTransactionInput {
  bookId: string;
  type: TransactionType;
  amount: number;
  walletId: string;
  toWalletId?: string | null;
  toBookId?: string | null;
  adminFee?: number;
  categoryId?: string | null;
  date: string;
  time: string;
  note?: string;
  recurringRuleId?: string | null;
  debtId?: string | null;
  goalId?: string | null;
}

export interface CreateWalletInput {
  bookId: string;
  name: string;
  type: WalletType;
  initialBalance: number;
  color: string;
  icon: string;
  provider?: string;
  lastFour?: string;
  customLogoDataUrl?: string;
  goldGrams?: number;
  goldPurity?: '24k';
}

export interface CreateCategoryInput {
  bookId: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
}

export interface UpsertBudgetInput {
  bookId: string;
  month: string;
  categoryId: string | null;
  limitAmount: number;
}

export interface CreateRecurringRuleInput {
  bookId: string;
  title: string;
  type: CategoryType;
  amount: number;
  walletId: string;
  categoryId: string;
  frequency: RecurringFrequency;
  dayOfMonth: number;
  mode: RecurringMode;
  nextRunDate: string;
}

export interface CreateGoalInput {
  bookId: string;
  name: string;
  targetAmount: number;
  currentAmount?: number;
  deadlineDate?: string | null;
  linkedWalletId?: string | null;
  icon: string;
  color: string;
}

export interface CreateDebtInput {
  bookId: string;
  kind: DebtKind;
  personName: string;
  principalAmount: number;
  dueDate?: string | null;
  note?: string;
}

export interface RecordDebtPaymentInput {
  debtId: string;
  amount: number;
  walletId?: string | null;
  categoryId?: string | null;
  note?: string;
  syncWallet?: boolean;
  date: string;
  time: string;
}

export interface FinanceRepository {
  ensureInitialized(): Promise<AppSettings>;
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;

  listBooks(includeArchived?: boolean): Promise<Book[]>;
  createBook(name: string, currency?: string, icon?: string, initialWalletBalance?: number): Promise<Book>;
  updateBook(
    id: string,
    patch: Partial<Pick<Book, 'name' | 'currency' | 'icon' | 'cycleStartDay' | 'isArchived'>>,
  ): Promise<Book>;
  deleteBook(id: string): Promise<void>;

  listWallets(bookId: string, includeArchived?: boolean): Promise<Wallet[]>;
  listAllWallets(includeArchived?: boolean): Promise<Wallet[]>;
  createWallet(input: CreateWalletInput): Promise<Wallet>;
  updateWallet(
    id: string,
    patch: Partial<
      Pick<
        Wallet,
        'name' | 'type' | 'color' | 'icon' | 'provider' | 'lastFour' | 'customLogoDataUrl' | 'goldGrams' | 'goldPurity' | 'initialBalance' | 'isArchived'
      >
    >,
  ): Promise<Wallet>;
  deleteWallet(id: string): Promise<void>;

  listCategories(bookId: string, includeArchived?: boolean): Promise<Category[]>;
  createCategory(input: CreateCategoryInput): Promise<Category>;
  updateCategory(id: string, patch: Partial<Pick<Category, 'name' | 'icon' | 'color' | 'isArchived'>>): Promise<Category>;

  listTransactions(bookId: string, includeDeleted?: boolean): Promise<Transaction[]>;
  getTransferPeerFee(transferGroupId: string): Promise<number>;
  createTransaction(input: CreateTransactionInput): Promise<Transaction>;
  updateTransaction(id: string, patch: Partial<CreateTransactionInput>): Promise<Transaction>;
  softDeleteTransaction(id: string): Promise<Transaction>;
  restoreTransaction(id: string): Promise<Transaction>;
  reconcileBookWallets(bookId: string): Promise<Wallet[]>;

  listBudgets(bookId: string, month?: string): Promise<Budget[]>;
  upsertBudget(input: UpsertBudgetInput): Promise<Budget>;
  deleteBudget(id: string): Promise<void>;

  listRecurringRules(bookId: string): Promise<RecurringRule[]>;
  createRecurringRule(input: CreateRecurringRuleInput): Promise<RecurringRule>;
  updateRecurringRule(id: string, patch: Partial<RecurringRule>): Promise<RecurringRule>;
  deleteRecurringRule(id: string): Promise<void>;
  processDueRecurringRules(bookId: string, todayISO: string): Promise<{ autoCreated: Transaction[]; dueReminders: RecurringRule[] }>;
  confirmRecurringReminder(ruleId: string, dateISO: string, timeHHMM: string): Promise<Transaction>;

  listGoals(bookId: string): Promise<SavingsGoal[]>;
  createGoal(input: CreateGoalInput): Promise<SavingsGoal>;
  updateGoal(id: string, patch: Partial<SavingsGoal>): Promise<SavingsGoal>;
  adjustGoalBalance(goalId: string, delta: number, syncWalletId?: string | null, dateISO?: string, timeHHMM?: string): Promise<SavingsGoal>;

  listDebts(bookId: string): Promise<Debt[]>;
  listDebtPayments(debtId: string): Promise<DebtPayment[]>;
  createDebt(input: CreateDebtInput): Promise<Debt>;
  recordDebtPayment(input: RecordDebtPaymentInput): Promise<{ debt: Debt; payment: DebtPayment }>;

  exportBackup(): Promise<BackupPayloadV1>;
  restoreBackup(payload: BackupPayloadV1): Promise<void>;
}
