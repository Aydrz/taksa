import { z } from 'zod';
import type { BackupPayloadV1, Category, Transaction, Wallet } from '../types/finance';
import { exportNativeTextFile } from '../utils/nativeAndroid';

const safeInt = z.number().int().finite();
const nonNegInt = safeInt.min(0);
const posInt = safeInt.min(1);

const bookSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  currency: z.string().min(1),
  icon: z.string(),
  cycleStartDay: safeInt.min(1).max(28).optional(),
  isArchived: z.boolean(),
  sortOrder: safeInt,
  createdAt: z.string(),
  updatedAt: z.string(),
});

const walletSchema = z.object({
  id: z.string().min(1),
  bookId: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(['cash', 'bank', 'ewallet', 'savings', 'investment', 'other']),
  initialBalance: safeInt,
  currentBalance: safeInt,
  color: z.string(),
  icon: z.string(),
  provider: z.string().optional(),
  lastFour: z.string().optional(),
  customLogoDataUrl: z.string().max(120_000).optional(),
  goldGrams: z.number().finite().positive().max(1_000_000).optional(),
  goldPurity: z.literal('24k').optional(),
  isArchived: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const categorySchema = z.object({
  id: z.string().min(1),
  bookId: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(['income', 'expense']),
  icon: z.string(),
  color: z.string(),
  isDefault: z.boolean(),
  isArchived: z.boolean(),
});

const transactionSchema = z.object({
  id: z.string().min(1),
  bookId: z.string().min(1),
  type: z.enum(['income', 'expense', 'transfer']),
  amount: posInt,
  walletId: z.string().min(1),
  toWalletId: z.string().nullable(),
  fromBookId: z.string().nullable().optional(),
  toBookId: z.string().nullable().optional(),
  transferGroupId: z.string().nullable().optional(),
  adminFee: nonNegInt,
  categoryId: z.string().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string(),
  note: z.string(),
  recurringRuleId: z.string().nullable(),
  debtId: z.string().nullable(),
  goalId: z.string().nullable(),
  deletedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const budgetSchema = z.object({
  id: z.string().min(1),
  bookId: z.string().min(1),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  categoryId: z.string().nullable(),
  limitAmount: posInt,
  createdAt: z.string(),
  updatedAt: z.string(),
});

const recurringRuleSchema = z.object({
  id: z.string().min(1),
  bookId: z.string().min(1),
  title: z.string().min(1),
  type: z.enum(['income', 'expense']),
  amount: posInt,
  walletId: z.string().min(1),
  categoryId: z.string().min(1),
  frequency: z.enum(['daily', 'weekly', 'monthly']),
  dayOfMonth: safeInt.min(1).max(31),
  mode: z.enum(['reminder', 'auto']),
  nextRunDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lastRunDate: z.string().nullable(),
  isActive: z.boolean(),
});

const goalSchema = z.object({
  id: z.string().min(1),
  bookId: z.string().min(1),
  name: z.string().min(1),
  targetAmount: posInt,
  currentAmount: nonNegInt,
  deadlineDate: z.string().nullable(),
  linkedWalletId: z.string().nullable(),
  icon: z.string(),
  color: z.string(),
  status: z.enum(['active', 'completed', 'archived']),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const debtSchema = z.object({
  id: z.string().min(1),
  bookId: z.string().min(1),
  kind: z.enum(['payable', 'receivable']),
  personName: z.string().min(1),
  principalAmount: posInt,
  paidAmount: nonNegInt,
  dueDate: z.string().nullable(),
  note: z.string(),
  status: z.enum(['open', 'paid']),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const debtPaymentSchema = z.object({
  id: z.string().min(1),
  debtId: z.string().min(1),
  amount: posInt,
  walletId: z.string().nullable(),
  transactionId: z.string().nullable(),
  note: z.string(),
  paidAt: z.string(),
});

const spendingPlanItemSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['income', 'expense']).optional().default('expense'),
  name: z.string().min(1),
  estimatedAmount: posInt,
  actualAmount: nonNegInt.nullable(),
  priority: z.enum(['must', 'important', 'optional']),
  categoryId: z.string().nullable(),
  walletId: z.string().nullable(),
  isDone: z.boolean(),
  transactionId: z.string().nullable(),
  doneAt: z.string().nullable(),
});

const spendingPlanSchema = z.object({
  id: z.string().min(1),
  bookId: z.string().min(1),
  title: z.string().min(1),
  targetDate: z.string().nullable(),
  note: z.string(),
  status: z.enum(['active', 'completed', 'archived']),
  items: z.array(spendingPlanItemSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const dashboardSectionIdSchema = z.enum([
  'hero',
  'quickChat',
  'quickPresets',
  'dailySafe',
  'pendingCaptures',
  'updateBanner',
  'wallets',
  'marketWatchlist',
  'activePlans',
  'h1Bills',
  'dueReminders',
  'recentTransactions',
]);

const homeDashboardSchema = z.object({
  sections: z.array(
    z.object({
      id: dashboardSectionIdSchema,
      visible: z.boolean(),
    }),
  ),
  heroShowBalance: z.boolean(),
  heroShowCashflow: z.boolean(),
  heroShowQuickActions: z.boolean(),
  heroShowSearchButton: z.boolean(),
  heroShowThemeButton: z.boolean(),
  quickChatShowVoice: z.boolean(),
  quickChatShowPendingButton: z.boolean(),
  walletsShowAddTile: z.boolean(),
  recentLimit: z.union([z.literal(3), z.literal(6), z.literal(10)]),
});

export const backupPayloadV1Schema = z.object({
  schemaVersion: z.literal(1),
  app: z.literal('taksa'),
  exportedAt: z.string().min(1),
  counts: z.object({
    books: nonNegInt,
    wallets: nonNegInt,
    categories: nonNegInt,
    transactions: nonNegInt,
    budgets: nonNegInt,
    recurringRules: nonNegInt,
    savingsGoals: nonNegInt,
    debts: nonNegInt,
    debtPayments: nonNegInt,
    spendingPlans: nonNegInt.optional(),
  }),
  data: z.object({
    books: z.array(bookSchema).min(1),
    wallets: z.array(walletSchema),
    categories: z.array(categorySchema),
    transactions: z.array(transactionSchema),
    budgets: z.array(budgetSchema),
    recurringRules: z.array(recurringRuleSchema),
    savingsGoals: z.array(goalSchema),
    debts: z.array(debtSchema),
    debtPayments: z.array(debtPaymentSchema),
    spendingPlans: z.array(spendingPlanSchema).optional(),
    homeDashboard: homeDashboardSchema.optional(),
  }),
});

export function parseBackupJson(rawText: string): BackupPayloadV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Berkas bukan JSON yang valid. Pastikan Anda memilih berkas cadangan Taksa (.json).');
  }

  const result = backupPayloadV1Schema.safeParse(parsed);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path?.join('.') || 'root';
    throw new Error(`Struktur cadangan tidak sesuai skema Taksa v1 (${path}: ${issue?.message ?? 'tidak valid'}).`);
  }
  return result.data;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Neutralize spreadsheet formula prefixes to keep CSV safe in Excel/Sheets.
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildTransactionsCsv(
  transactions: Transaction[],
  wallets: Wallet[],
  categories: Category[],
  includeBom = true,
): string {
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const header = [
    'Tanggal',
    'Jam',
    'Jenis',
    'Kategori',
    'Dompet',
    'Dompet Tujuan',
    'Nominal',
    'Biaya Admin',
    'Catatan',
  ];

  const typeLabel: Record<Transaction['type'], string> = {
    income: 'Pemasukan',
    expense: 'Pengeluaran',
    transfer: 'Transfer',
  };

  const rows = transactions
    .filter((tx) => tx.deletedAt === null)
    .map((tx) => [
      tx.date,
      tx.time,
      typeLabel[tx.type],
      tx.type === 'transfer' ? 'Transfer' : (categoryMap.get(tx.categoryId ?? '') ?? 'Lainnya'),
      walletMap.get(tx.walletId) ?? '-',
      tx.toWalletId ? (walletMap.get(tx.toWalletId) ?? '-') : '-',
      tx.amount,
      tx.adminFee,
      tx.note || '-',
    ]);

  const lines = [header, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  const content = lines.join('\r\n');
  return includeBom ? `\uFEFF${content}` : content;
}

export async function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string,
): Promise<void> {
  const handledNatively = await exportNativeTextFile(filename, content);
  if (handledNatively) return;

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
