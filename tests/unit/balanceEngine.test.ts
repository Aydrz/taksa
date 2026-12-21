import { describe, expect, it } from 'vitest';
import {
  advanceRecurringDate,
  computeBudgetStatuses,
  computeDailySafeSpend,
  computeMonthlySummary,
  computePeriodReport,
  computeSixMonthTrend,
  computeTopExpenseCategories,
  computeWalletBalance,
  filterTransactions,
  resolveActiveCycleMonth,
  resolveBudgetCycleWindow,
} from '../../src/data/balanceEngine';
import type { Budget, Category, Transaction, Wallet } from '../../src/types/finance';

const baseWallet = (id: string, bookId: string, initialBalance: number): Wallet => ({
  id,
  bookId,
  name: id,
  type: 'cash',
  initialBalance,
  currentBalance: initialBalance,
  color: '#8538FD',
  icon: 'Banknote',
  isArchived: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

const tx = (partial: Partial<Transaction> & Pick<Transaction, 'id' | 'bookId' | 'type' | 'amount' | 'walletId' | 'date'>): Transaction => ({
  toWalletId: null,
  adminFee: 0,
  categoryId: 'cat-food',
  time: '09:00',
  note: '',
  recurringRuleId: null,
  debtId: null,
  goalId: null,
  deletedAt: null,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
  ...partial,
});

describe('balanceEngine integer accuracy & reconciliation', () => {
  it('computes exact integer balance across 2,000 transactions without floating-point drift', () => {
    const wallet = baseWallet('w1', 'b1', 500_000);
    const list: Transaction[] = [];
    for (let i = 0; i < 1000; i += 1) {
      list.push(tx({ id: `in-${i}`, bookId: 'b1', type: 'income', amount: 12_345, walletId: 'w1', date: '2026-12-01' }));
      list.push(tx({ id: `out-${i}`, bookId: 'b1', type: 'expense', amount: 10_000, walletId: 'w1', date: '2026-12-01' }));
    }
    const expected = 500_000 + 1000 * 12_345 - 1000 * 10_000;
    expect(computeWalletBalance(wallet, list)).toBe(expected);
  });

  it('handles transfers and adminFee atomically without double-counting monthly income/expense', () => {
    const wCash = baseWallet('cash', 'b1', 1_000_000);
    const wBank = baseWallet('bank', 'b1', 200_000);
    const list: Transaction[] = [
      tx({ id: 't1', bookId: 'b1', type: 'income', amount: 500_000, walletId: 'cash', date: '2026-12-02' }),
      tx({
        id: 't2',
        bookId: 'b1',
        type: 'transfer',
        amount: 300_000,
        walletId: 'cash',
        toWalletId: 'bank',
        adminFee: 2_500,
        categoryId: null,
        date: '2026-12-03',
      }),
      tx({ id: 't3', bookId: 'b1', type: 'expense', amount: 45_000, walletId: 'bank', date: '2026-12-04' }),
      tx({
        id: 't4-deleted',
        bookId: 'b1',
        type: 'expense',
        amount: 999_999,
        walletId: 'cash',
        date: '2026-12-04',
        deletedAt: '2026-12-05T00:00:00.000Z',
      }),
    ];

    expect(computeWalletBalance(wCash, list)).toBe(1_000_000 + 500_000 - 300_000 - 2_500);
    expect(computeWalletBalance(wBank, list)).toBe(200_000 + 300_000 - 45_000);

    const summary = computeMonthlySummary(list, 'b1', '2026-12');
    expect(summary.income).toBe(500_000);
    expect(summary.expense).toBe(47_500);
    expect(summary.net).toBe(452_500);
  });

  it('evaluates budget threshold levels (<80%, 80-99%, >=100%) and top 5 expenses accurately', () => {
    const budgets: Budget[] = [
      { id: 'bg-total', bookId: 'b1', month: '2026-12', categoryId: null, limitAmount: 1_000_000, createdAt: '', updatedAt: '' },
      { id: 'bg-food', bookId: 'b1', month: '2026-12', categoryId: 'c-food', limitAmount: 500_000, createdAt: '', updatedAt: '' },
      { id: 'bg-tr', bookId: 'b1', month: '2026-12', categoryId: 'c-tr', limitAmount: 100_000, createdAt: '', updatedAt: '' },
    ];
    const categories: Category[] = [
      { id: 'c-food', bookId: 'b1', name: 'Makan', type: 'expense', icon: 'Utensils', color: '#8538FD', isDefault: true, isArchived: false },
      { id: 'c-tr', bookId: 'b1', name: 'Transport', type: 'expense', icon: 'Car', color: '#66B2FD', isDefault: true, isArchived: false },
    ];
    const list: Transaction[] = [
      tx({ id: '1', bookId: 'b1', type: 'expense', amount: 420_000, walletId: 'w1', categoryId: 'c-food', date: '2026-12-05' }),
      tx({ id: '2', bookId: 'b1', type: 'expense', amount: 120_000, walletId: 'w1', categoryId: 'c-tr', date: '2026-12-06' }),
    ];

    const statuses = computeBudgetStatuses(budgets, list, 'b1', '2026-12');
    expect(statuses.find((s) => s.budget.id === 'bg-total')?.level).toBe('safe');
    expect(statuses.find((s) => s.budget.id === 'bg-food')?.level).toBe('warning');
    expect(statuses.find((s) => s.budget.id === 'bg-tr')?.level).toBe('exceeded');

    const top = computeTopExpenseCategories(list, categories, 'b1', '2026-12', 5);
    expect(top).toHaveLength(2);
    expect(top[0].categoryId).toBe('c-food');
    expect(top[0].total).toBe(420_000);
  });

  it('computes 6-month trend, filters correctly, and clamps monthly recurring dates on Feb', () => {
    const list: Transaction[] = [
      tx({ id: '1', bookId: 'b1', type: 'income', amount: 2_000_000, walletId: 'w1', date: '2026-11-10', note: 'Gaji Nov' }),
      tx({ id: '2', bookId: 'b1', type: 'expense', amount: 75_000, walletId: 'w1', date: '2026-12-08', note: 'Kopi Pagi' }),
    ];
    const trend = computeSixMonthTrend(list, 'b1', '2026-12');
    expect(trend).toHaveLength(6);
    expect(trend[4].income).toBe(2_000_000);
    expect(trend[5].expense).toBe(75_000);

    const filtered = filterTransactions(list, [], { search: 'kopi' });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('2');

    expect(advanceRecurringDate('2026-01-31', 'monthly', 31)).toBe('2026-02-28');
    expect(advanceRecurringDate('2026-12-31', 'monthly', 31)).toBe('2027-01-31');
    expect(advanceRecurringDate('2026-12-10', 'weekly', 10)).toBe('2026-12-17');
  });

  it('resolves payday-to-payday cycles (cycleStartDay = 25) and daily safe-to-spend accurately', () => {
    expect(resolveActiveCycleMonth('2026-10-24', 25)).toBe('2026-10');
    expect(resolveActiveCycleMonth('2026-10-25', 25)).toBe('2026-11');
    expect(resolveActiveCycleMonth('2026-12-25', 25)).toBe('2027-01');

    const win = resolveBudgetCycleWindow('2026-11', 25, '2026-11-15');
    expect(win.startDate).toBe('2026-10-25');
    expect(win.endDate).toBe('2026-11-24');
    expect(win.daysRemaining).toBe(10); // 15 Nov .. 24 Nov inclusive

    const budgets: Budget[] = [
      {
        id: 'bg-nov',
        bookId: 'b1',
        month: '2026-11',
        categoryId: null,
        limitAmount: 3_000_000,
        createdAt: '',
        updatedAt: '',
      },
    ];
    const list: Transaction[] = [
      tx({ id: 'p1', bookId: 'b1', type: 'expense', amount: 1_000_000, walletId: 'w1', date: '2026-10-28' }),
      tx({ id: 'p2', bookId: 'b1', type: 'expense', amount: 120_000, walletId: 'w1', date: '2026-11-15' }),
      // Outside this payday cycle (24 Oct belongs to previous cycle)
      tx({ id: 'p-old', bookId: 'b1', type: 'expense', amount: 900_000, walletId: 'w1', date: '2026-10-24' }),
    ];

    const summary = computeMonthlySummary(list, 'b1', '2026-11', 25);
    expect(summary.expense).toBe(1_120_000);

    const safe = computeDailySafeSpend(list, budgets, 'b1', '2026-11-15', 25);
    expect(safe.todayExpense).toBe(120_000);
    expect(safe.cycleExpense).toBe(1_120_000);
    // Remaining at start of day = 3,000,000 - 1,000,000 = 2,000,000 over 10 days => 200,000/day
    expect(safe.dailyAllowance).toBe(200_000);
    expect(safe.todayRemaining).toBe(80_000);
    expect(safe.todayPercent).toBe(60);
  });

  it('builds week, month, and year period reports with stats and category breakdown', () => {
    const categories: Category[] = [
      { id: 'c-food', bookId: 'b1', name: 'Makan', type: 'expense', icon: 'Utensils', color: '#8538FD', isDefault: true, isArchived: false },
      { id: 'c-tr', bookId: 'b1', name: 'Transport', type: 'expense', icon: 'Car', color: '#66B2FD', isDefault: true, isArchived: false },
    ];
    const list: Transaction[] = [
      tx({ id: 'r1', bookId: 'b1', type: 'expense', amount: 80_000, walletId: 'w1', categoryId: 'c-food', date: '2026-12-14', note: 'Makan Siang' }),
      tx({ id: 'r2', bookId: 'b1', type: 'expense', amount: 220_000, walletId: 'w1', categoryId: 'c-tr', date: '2026-12-15', note: 'Isi BBM Full' }),
      tx({ id: 'r3', bookId: 'b1', type: 'income', amount: 5_000_000, walletId: 'w1', categoryId: null, date: '2026-12-15', note: 'Gaji' }),
    ];

    const weekExp = computePeriodReport(list, categories, 'b1', 'week', '2026-12-15', 'expense', 1);
    expect(weekExp.bars).toHaveLength(7);
    expect(weekExp.total).toBe(300_000);
    expect(weekExp.txCount).toBe(2);
    expect(weekExp.maxTx?.amount).toBe(220_000);
    expect(weekExp.topCategory?.categoryId).toBe('c-tr');

    const yearInc = computePeriodReport(list, categories, 'b1', 'year', '2026-12-15', 'income', 1);
    expect(yearInc.bars).toHaveLength(12);
    expect(yearInc.total).toBe(5_000_000);
    expect(yearInc.bars[11].amount).toBe(5_000_000);
  });
});
