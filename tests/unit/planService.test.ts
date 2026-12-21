import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { TaksaDB } from '../../src/data/db';
import { IndexedDbRepository } from '../../src/data/indexedDbRepository';
import { parseBackupJson } from '../../src/data/backupService';
import {
  computePlanCashflowSummary,
  computePlanMetrics,
  derivePlanStatus,
  parsePlanQuickLines,
  readAllSpendingPlans,
  writeAllSpendingPlans,
} from '../../src/data/planService';
import type { Category, SpendingPlan, Wallet } from '../../src/types/finance';

const baseWallets: Wallet[] = [
  {
    id: 'w-bni',
    bookId: 'b1',
    name: 'Bank BNI',
    type: 'bank',
    initialBalance: 4_000_000,
    currentBalance: 4_000_000,
    color: '#F15A23',
    icon: 'Landmark',
    provider: 'bni',
    isArchived: false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'w-gopay',
    bookId: 'b1',
    name: 'GoPay',
    type: 'ewallet',
    initialBalance: 800_000,
    currentBalance: 800_000,
    color: '#00AED6',
    icon: 'Smartphone',
    provider: 'gopay',
    isArchived: false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'w-emas',
    bookId: 'b1',
    name: 'Emas 24K',
    type: 'investment',
    initialBalance: 10_000_000,
    currentBalance: 10_000_000,
    color: '#E5A910',
    icon: 'PiggyBank',
    provider: 'emas24k',
    goldGrams: 5,
    goldPurity: '24k',
    isArchived: false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
];

const baseCategories: Category[] = [
  {
    id: 'c-salary',
    bookId: 'b1',
    name: 'Gaji',
    type: 'income',
    icon: 'Briefcase',
    color: '#22C55E',
    isDefault: true,
    isArchived: false,
  },
  {
    id: 'c-food',
    bookId: 'b1',
    name: 'Makan & Minum',
    type: 'expense',
    icon: 'Utensils',
    color: '#F59E0B',
    isDefault: true,
    isArchived: false,
  },
  {
    id: 'c-trans',
    bookId: 'b1',
    name: 'Transportasi',
    type: 'expense',
    icon: 'Car',
    color: '#3B82F6',
    isDefault: true,
    isArchived: false,
  },
  {
    id: 'c-shop',
    bookId: 'b1',
    name: 'Belanja',
    type: 'expense',
    icon: 'ShoppingBag',
    color: '#EC4899',
    isDefault: true,
    isArchived: false,
  },
];

const samplePlan: SpendingPlan = {
  id: 'p1',
  bookId: 'b1',
  title: 'Rencana Gajian Des',
  targetDate: '2026-12-31',
  note: '',
  status: 'active',
  createdAt: '2026-12-20T00:00:00Z',
  updatedAt: '2026-12-20T00:00:00Z',
  items: [
    {
      id: 'i-in-1',
      kind: 'income',
      name: 'Gaji Bulanan',
      estimatedAmount: 5_000_000,
      actualAmount: 5_200_000,
      priority: 'must',
      categoryId: 'c-salary',
      walletId: 'w-bni',
      isDone: true,
      transactionId: 'tx-in-1',
      doneAt: '2026-12-21T00:00:00Z',
    },
    {
      id: 'i-in-2',
      kind: 'income',
      name: 'Proyek Sampingan',
      estimatedAmount: 1_000_000,
      actualAmount: null,
      priority: 'important',
      categoryId: 'c-salary',
      walletId: null,
      isDone: false,
      transactionId: null,
      doneAt: null,
    },
    {
      id: 'i-out-1',
      kind: 'expense',
      name: 'Token Listrik',
      estimatedAmount: 250_000,
      actualAmount: 230_000,
      priority: 'must',
      categoryId: 'c-shop',
      walletId: 'w-bni',
      isDone: true,
      transactionId: 'tx-1',
      doneAt: '2026-12-21T00:00:00Z',
    },
    {
      id: 'i-out-2',
      kind: 'expense',
      name: 'Beras & Sembako',
      estimatedAmount: 2_000_000,
      actualAmount: null,
      priority: 'must',
      categoryId: 'c-shop',
      walletId: 'w-bni',
      isDone: false,
      transactionId: null,
      doneAt: null,
    },
    {
      id: 'i-out-3',
      kind: 'expense',
      name: 'Helm Baru',
      estimatedAmount: 4_250_000,
      actualAmount: null,
      priority: 'optional',
      categoryId: 'c-trans',
      walletId: 'w-gopay',
      isDone: false,
      transactionId: null,
      doneAt: null,
    },
  ],
};

describe('planService pure cashflow simulation, quick parsing, and persistence', () => {
  it('simulates pure planned income minus planned expense independently of wallet cash', () => {
    const withOptional = computePlanCashflowSummary([samplePlan], true);
    // Planned income = 5M + 1M = 6M
    // Planned expense must+important = 250k + 2M = 2.25M, optional = 4.25M => total = 6.5M
    // Projected balance = 6M - 6.5M = -500k (deficit)
    expect(withOptional.plannedIncomeTotal).toBe(6_000_000);
    expect(withOptional.plannedIncomeDoneActual).toBe(5_200_000);
    expect(withOptional.plannedIncomePending).toBe(1_000_000);
    expect(withOptional.plannedExpenseMustAndImportant).toBe(2_250_000);
    expect(withOptional.plannedExpenseOptional).toBe(4_250_000);
    expect(withOptional.plannedExpenseIncluded).toBe(6_500_000);
    expect(withOptional.plannedExpenseDoneActual).toBe(230_000);
    expect(withOptional.projectedBalance).toBe(-500_000);
    expect(withOptional.actualNetBalance).toBe(4_970_000);
    expect(withOptional.status).toBe('deficit');
    expect(withOptional.shortfall).toBe(500_000);

    // Excluding optional expenses turns deficit into surplus (+3.75M)
    const withoutOptional = computePlanCashflowSummary([samplePlan], false);
    expect(withoutOptional.plannedExpenseIncluded).toBe(2_250_000);
    expect(withoutOptional.projectedBalance).toBe(3_750_000);
    expect(withoutOptional.status).toBe('surplus');
    expect(withoutOptional.shortfall).toBe(0);
  });

  it('computes per-plan income/expense metrics, variance, and auto-completion', () => {
    const metrics = computePlanMetrics(samplePlan, true);
    expect(metrics.totalCount).toBe(5);
    expect(metrics.doneCount).toBe(2);
    expect(metrics.incomeCount).toBe(2);
    expect(metrics.expenseCount).toBe(3);
    expect(metrics.plannedIncome).toBe(6_000_000);
    expect(metrics.plannedExpense).toBe(6_500_000);
    expect(metrics.projectedNet).toBe(-500_000);
    expect(metrics.incomeVariance).toBe(200_000); // Actual salary beat estimate by +200k
    expect(metrics.expenseVariance).toBe(-20_000); // Saved 20k on electricity
    expect(metrics.progressPercent).toBe(40);
    expect(derivePlanStatus(samplePlan.items)).toBe('active');

    const allDone = samplePlan.items.map((it) => ({ ...it, isDone: true, actualAmount: it.estimatedAmount }));
    expect(derivePlanStatus(allDone)).toBe('completed');
    expect(derivePlanStatus([])).toBe('active');
  });

  it('parses mixed Indonesian income & expense quick lines cleanly without false wallet binding', () => {
    const items = parsePlanQuickLines(
      'gaji 5jt bni, freelance 1,5jt, beli beras 150rb gopay, kopi bubuk 45rb',
      {
        bookId: 'b1',
        wallets: [baseWallets[2], baseWallets[0], baseWallets[1]],
        categories: baseCategories,
        defaultDate: '2026-12-21',
        defaultTime: '21:00',
      },
      'auto',
      'important',
    );
    expect(items).toHaveLength(4);
    expect(items[0].kind).toBe('income');
    expect(items[0].estimatedAmount).toBe(5_000_000);
    expect(items[0].walletId).toBe('w-bni');

    expect(items[1].kind).toBe('income');
    expect(items[1].estimatedAmount).toBe(1_500_000);
    expect(items[1].walletId).toBeNull();

    expect(items[2].kind).toBe('expense');
    expect(items[2].name).toBe('Beras');
    expect(items[2].estimatedAmount).toBe(150_000);
    expect(items[2].walletId).toBe('w-gopay');
    expect(items[2].priority).toBe('important');

    expect(items[3].kind).toBe('expense');
    expect(items[3].name).toBe('Kopi bubuk');
    expect(items[3].estimatedAmount).toBe(45_000);
    expect(items[3].walletId).toBeNull();
  });

  it('round-trips spendingPlans with income/expense kind in Backup JSON and accepts legacy items without kind', async () => {
    const db = new TaksaDB(`TaksaPlanTest_${Date.now()}`);
    const repo = new IndexedDbRepository(db);
    await repo.ensureInitialized();
    const books = await repo.listBooks();
    const book1 = books[0];
    const book2 = await repo.createBook('Usaha', 'IDR', 'Storefront', 500_000);

    await writeAllSpendingPlans(
      [
        { ...samplePlan, id: 'plan-b1', bookId: book1.id },
        { ...samplePlan, id: 'plan-b2', bookId: book2.id, title: 'Stok Usaha' },
      ],
      db,
    );

    const backup = await repo.exportBackup();
    expect(backup.counts.spendingPlans).toBe(2);
    expect(backup.data.spendingPlans?.[0].items[0].kind).toBe('income');

    const parsedNew = parseBackupJson(JSON.stringify(backup));
    expect(parsedNew.data.spendingPlans?.[0].items[0].kind).toBe('income');

    // Legacy backup without `kind` on items still passes validation with default 'expense'
    const legacyItemObj = JSON.parse(JSON.stringify(backup));
    delete legacyItemObj.data.spendingPlans[0].items[2].kind;
    const parsedLegacyItem = parseBackupJson(JSON.stringify(legacyItemObj));
    expect(parsedLegacyItem.data.spendingPlans?.[0].items[2].kind).toBe('expense');

    // Deleting book2 removes only book2's plans
    await repo.deleteBook(book2.id);
    const remaining = await readAllSpendingPlans(db);
    expect(remaining.map((p) => p.id)).toEqual(['plan-b1']);

    // Restoring backup brings both plans back with kind intact
    await repo.restoreBackup(parsedNew);
    const restored = await readAllSpendingPlans(db);
    expect(restored).toHaveLength(2);
    expect(restored[0].items.some((i) => i.kind === 'income')).toBe(true);

    await db.delete();
  });
});
