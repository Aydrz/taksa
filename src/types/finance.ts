export type WalletType = 'cash' | 'bank' | 'ewallet' | 'savings' | 'investment' | 'other';
export type CategoryType = 'income' | 'expense';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type RecurringFrequency = 'daily' | 'weekly' | 'monthly';
export type RecurringMode = 'reminder' | 'auto';
export type GoalStatus = 'active' | 'completed' | 'archived';
export type DebtKind = 'payable' | 'receivable';
export type DebtStatus = 'open' | 'paid';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface Book {
  id: string;
  name: string;
  currency: string;
  icon: string;
  isArchived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Wallet {
  id: string;
  bookId: string;
  name: string;
  type: WalletType;
  initialBalance: number;
  currentBalance: number;
  color: string;
  icon: string;
  provider?: string;
  lastFour?: string;
  customLogoDataUrl?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  bookId: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  isDefault: boolean;
  isArchived: boolean;
}

export interface Transaction {
  id: string;
  bookId: string;
  type: TransactionType;
  amount: number;
  walletId: string;
  toWalletId: string | null;
  adminFee: number;
  categoryId: string | null;
  date: string;
  time: string;
  note: string;
  recurringRuleId: string | null;
  debtId: string | null;
  goalId: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Budget {
  id: string;
  bookId: string;
  month: string;
  categoryId: string | null;
  limitAmount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringRule {
  id: string;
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
  lastRunDate: string | null;
  isActive: boolean;
}

export interface SavingsGoal {
  id: string;
  bookId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadlineDate: string | null;
  linkedWalletId: string | null;
  icon: string;
  color: string;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Debt {
  id: string;
  bookId: string;
  kind: DebtKind;
  personName: string;
  principalAmount: number;
  paidAmount: number;
  dueDate: string | null;
  note: string;
  status: DebtStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DebtPayment {
  id: string;
  debtId: string;
  amount: number;
  walletId: string | null;
  transactionId: string | null;
  note: string;
  paidAt: string;
}

export interface AppSettings {
  activeBookId: string;
  theme: ThemePreference;
  privacyBlur: boolean;
  pinEnabled: boolean;
  pinHash: string | null;
  pinSalt: string | null;
  autoLockMinutes: number;
  lastBackupAt: string | null;
  onboardingCompleted: boolean;
  schemaVersion: number;
}

export interface SettingRecord {
  key: string;
  value: unknown;
}

export interface TransactionFilter {
  type?: TransactionType | 'all';
  walletId?: string | 'all';
  categoryId?: string | 'all';
  month?: string | 'all';
  startDate?: string;
  endDate?: string;
  search?: string;
}

export interface MonthlyCashflowSummary {
  month: string;
  income: number;
  expense: number;
  net: number;
  savingsRate: number;
  prevExpense: number;
  expenseDeltaPercent: number | null;
}

export interface BudgetStatusItem {
  budget: Budget;
  spent: number;
  remaining: number;
  percent: number;
  level: 'safe' | 'warning' | 'exceeded';
}

export interface CategorySpendItem {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  total: number;
  sharePercent: number;
}

export interface MonthlyTrendPoint {
  month: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export interface BackupCounts {
  books: number;
  wallets: number;
  categories: number;
  transactions: number;
  budgets: number;
  recurringRules: number;
  savingsGoals: number;
  debts: number;
  debtPayments: number;
}

export interface BackupPayloadV1 {
  schemaVersion: 1;
  app: 'taksa';
  exportedAt: string;
  counts: BackupCounts;
  data: {
    books: Book[];
    wallets: Wallet[];
    categories: Category[];
    transactions: Transaction[];
    budgets: Budget[];
    recurringRules: RecurringRule[];
    savingsGoals: SavingsGoal[];
    debts: Debt[];
    debtPayments: DebtPayment[];
  };
}
