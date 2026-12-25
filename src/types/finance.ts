export type WalletType = 'cash' | 'bank' | 'ewallet' | 'savings' | 'investment' | 'other';
export type CategoryType = 'income' | 'expense';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type RecurringFrequency = 'daily' | 'weekly' | 'monthly';
export type RecurringMode = 'reminder' | 'auto';
export type GoalStatus = 'active' | 'completed' | 'archived';
export type DebtKind = 'payable' | 'receivable';
export type DebtStatus = 'open' | 'paid';
export type ThemePreference = 'light' | 'dark' | 'system';

export type DashboardSectionId =
  | 'hero'
  | 'quickChat'
  | 'quickPresets'
  | 'dailySafe'
  | 'pendingCaptures'
  | 'updateBanner'
  | 'wallets'
  | 'marketWatchlist'
  | 'activePlans'
  | 'h1Bills'
  | 'dueReminders'
  | 'recentTransactions';

export type HomeDashboardRecentLimit = 3 | 6 | 10;

export interface HomeDashboardSectionConfig {
  id: DashboardSectionId;
  visible: boolean;
}

export interface HomeDashboardConfig {
  sections: HomeDashboardSectionConfig[];
  heroShowBalance: boolean;
  heroShowCashflow: boolean;
  heroShowQuickActions: boolean;
  heroShowSearchButton: boolean;
  heroShowThemeButton: boolean;
  quickChatShowVoice: boolean;
  quickChatShowPendingButton: boolean;
  walletsShowAddTile: boolean;
  recentLimit: HomeDashboardRecentLimit;
}

export interface Book {
  id: string;
  name: string;
  currency: string;
  icon: string;
  cycleStartDay?: number;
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
  goldGrams?: number;
  goldPurity?: '24k';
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
  fromBookId?: string | null;
  toBookId?: string | null;
  transferGroupId?: string | null;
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
  biometricEnabled?: boolean;
  dailyReminderEnabled?: boolean;
  dailyReminderTime?: string;
  billReminderH1Enabled?: boolean;
  homeDashboard?: HomeDashboardConfig;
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

export type PendingCaptureSource = 'chat' | 'paste' | 'share' | 'notification';

export interface PendingCaptureItem {
  id: string;
  bookId: string;
  type: TransactionType;
  amount: number;
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  date: string;
  time: string;
  note: string;
  source: PendingCaptureSource;
  sourceLabel?: string;
  rawText?: string;
  cardLastFour?: string;
  fingerprint: string;
  createdAt: string;
}

export interface BudgetCycleWindow {
  anchorMonth: string;
  cycleStartDay: number;
  startDate: string;
  endDate: string;
  label: string;
  shortLabel: string;
  totalDays: number;
  daysElapsed: number;
  daysRemaining: number;
  isCurrentCycle: boolean;
}

export interface DailySafeSpendSummary {
  cycle: BudgetCycleWindow;
  todayExpense: number;
  cycleExpense: number;
  cycleIncome: number;
  cycleBudgetLimit: number | null;
  cycleRemaining: number | null;
  dailyAllowance: number | null;
  todayRemaining: number | null;
  todayPercent: number;
  dailyAvgSpend: number;
  daysToPayday: number;
}

export type ReportGranularity = 'week' | 'month' | 'year';

export interface PeriodReportBar {
  key: string;
  label: string;
  amount: number;
  isCurrent?: boolean;
}

export interface PeriodReportSummary {
  granularity: ReportGranularity;
  flowType: 'expense' | 'income';
  periodLabel: string;
  startDate: string;
  endDate: string;
  total: number;
  txCount: number;
  avgPerDay: number;
  maxTx: {
    id: string;
    note: string;
    amount: number;
    date: string;
    categoryName: string;
  } | null;
  topCategory: CategorySpendItem | null;
  bars: PeriodReportBar[];
  categories: CategorySpendItem[];
}

export interface HistoryPrefillFilter {
  type?: TransactionType | 'all';
  walletId?: string | 'all';
  categoryId?: string | 'all';
  month?: string | 'all';
  startDate?: string;
  endDate?: string;
  search?: string;
  label?: string;
}

export interface QuickPreset {
  id: string;
  bookId: string;
  label: string;
  type: 'expense' | 'income';
  amount: number;
  walletId: string | null;
  categoryId: string | null;
  note: string;
  icon?: string;
}

export interface DetectedSubscriptionCandidate {
  key: string;
  title: string;
  avgAmount: number;
  monthCount: number;
  typicalDay: number;
  nextEstimatedDate: string;
  walletId: string;
  categoryId: string | null;
  reason: string;
}

export interface UpcomingBillAlert {
  rule: RecurringRule;
  daysUntil: number;
}

export interface FixedCostAuditSummary {
  monthlyFixedExpense: number;
  monthlyFixedIncome: number;
  activeExpenseRuleCount: number;
  upcomingH1Alerts: UpcomingBillAlert[];
  detectedCandidates: DetectedSubscriptionCandidate[];
  detectedMonthlyEstimate: number;
}

export type PlanItemKind = 'income' | 'expense';
export type PlanPriority = 'must' | 'important' | 'optional';
export type PlanStatus = 'active' | 'completed' | 'archived';

export interface SpendingPlanItem {
  id: string;
  kind: PlanItemKind;
  name: string;
  estimatedAmount: number;
  actualAmount: number | null;
  priority: PlanPriority;
  categoryId: string | null;
  walletId: string | null;
  isDone: boolean;
  transactionId: string | null;
  doneAt: string | null;
}

export interface SpendingPlan {
  id: string;
  bookId: string;
  title: string;
  targetDate: string | null;
  note: string;
  status: PlanStatus;
  items: SpendingPlanItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PlanCashflowSummary {
  plannedIncomeTotal: number;
  plannedIncomePending: number;
  plannedIncomeDoneActual: number;
  plannedExpenseMustAndImportant: number;
  plannedExpenseOptional: number;
  plannedExpenseIncluded: number;
  plannedExpensePending: number;
  plannedExpenseDoneActual: number;
  projectedBalance: number;
  actualNetBalance: number;
  status: 'surplus' | 'balanced' | 'deficit';
  shortfall: number;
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
  spendingPlans?: number;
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
    spendingPlans?: SpendingPlan[];
    homeDashboard?: HomeDashboardConfig;
  };
}
