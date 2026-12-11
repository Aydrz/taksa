import type {
  Budget,
  BudgetStatusItem,
  Category,
  CategorySpendItem,
  MonthlyCashflowSummary,
  MonthlyTrendPoint,
  RecurringFrequency,
  Transaction,
  TransactionFilter,
  Wallet,
} from '../types/finance';

const SHORT_MONTHS_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export function assertPositiveInt(value: number, fieldName: string): number {
  const rounded = Math.trunc(value);
  if (!Number.isSafeInteger(rounded) || rounded <= 0) {
    throw new Error(`${fieldName} harus bilangan bulat lebih dari 0.`);
  }
  return rounded;
}

export function assertNonNegativeInt(value: number, fieldName: string): number {
  const rounded = Math.trunc(value);
  if (!Number.isSafeInteger(rounded) || rounded < 0) {
    throw new Error(`${fieldName} harus bilangan bulat 0 atau lebih.`);
  }
  return rounded;
}

export function computeWalletBalance(wallet: Wallet, transactions: Transaction[]): number {
  let balance = Math.trunc(wallet.initialBalance);
  for (const tx of transactions) {
    if (tx.deletedAt !== null) continue;
    if (tx.bookId !== wallet.bookId) continue;

    if (tx.type === 'income' && tx.walletId === wallet.id) {
      balance += tx.amount;
    } else if (tx.type === 'expense' && tx.walletId === wallet.id) {
      balance -= tx.amount;
    } else if (tx.type === 'transfer') {
      if (tx.walletId === wallet.id) {
        balance -= tx.amount + tx.adminFee;
      }
      if (tx.toWalletId === wallet.id) {
        balance += tx.amount;
      }
    }
  }
  return balance;
}

export function reconcileAllWalletBalances(
  wallets: Wallet[],
  transactions: Transaction[],
): Map<string, number> {
  const result = new Map<string, number>();
  for (const wallet of wallets) {
    result.set(wallet.id, computeWalletBalance(wallet, transactions));
  }
  return result;
}

export function getPreviousMonth(month: string): string {
  const [yStr, mStr] = month.split('-');
  let year = Number(yStr);
  let m = Number(mStr) - 1;
  if (m < 1) {
    m = 12;
    year -= 1;
  }
  return `${String(year).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
}

export function computeMonthlySummary(
  transactions: Transaction[],
  bookId: string,
  month: string,
): MonthlyCashflowSummary {
  const prevMonth = getPreviousMonth(month);
  let income = 0;
  let expense = 0;
  let prevExpense = 0;

  for (const tx of transactions) {
    if (tx.deletedAt !== null || tx.bookId !== bookId) continue;
    const txMonth = tx.date.slice(0, 7);

    if (txMonth === month) {
      if (tx.type === 'income') {
        income += tx.amount;
      } else if (tx.type === 'expense') {
        expense += tx.amount;
      } else if (tx.type === 'transfer' && tx.adminFee > 0) {
        // Admin fee on transfer counts as cash outflow without inflating principal transfers.
        expense += tx.adminFee;
      }
    } else if (txMonth === prevMonth) {
      if (tx.type === 'expense') {
        prevExpense += tx.amount;
      } else if (tx.type === 'transfer' && tx.adminFee > 0) {
        prevExpense += tx.adminFee;
      }
    }
  }

  const net = income - expense;
  const savingsRate = income > 0 ? Math.max(0, Math.min(100, Math.round((net / income) * 100))) : 0;
  const expenseDeltaPercent =
    prevExpense > 0 ? Math.round(((expense - prevExpense) / prevExpense) * 100) : null;

  return {
    month,
    income,
    expense,
    net,
    savingsRate,
    prevExpense,
    expenseDeltaPercent,
  };
}

export function computeBudgetStatuses(
  budgets: Budget[],
  transactions: Transaction[],
  bookId: string,
  month: string,
): BudgetStatusItem[] {
  const activeMonthExpenses = transactions.filter(
    (tx) =>
      tx.deletedAt === null &&
      tx.bookId === bookId &&
      tx.date.startsWith(month) &&
      (tx.type === 'expense' || (tx.type === 'transfer' && tx.adminFee > 0)),
  );

  return budgets
    .filter((b) => b.bookId === bookId && b.month === month)
    .map((budget) => {
      let spent = 0;
      for (const tx of activeMonthExpenses) {
        if (budget.categoryId === null) {
          spent += tx.type === 'expense' ? tx.amount : tx.adminFee;
        } else if (tx.type === 'expense' && tx.categoryId === budget.categoryId) {
          spent += tx.amount;
        }
      }
      const remaining = budget.limitAmount - spent;
      const percent = budget.limitAmount > 0 ? Math.round((spent / budget.limitAmount) * 100) : 0;
      const level: BudgetStatusItem['level'] =
        percent >= 100 ? 'exceeded' : percent >= 80 ? 'warning' : 'safe';

      return { budget, spent, remaining, percent, level };
    });
}

export function computeTopExpenseCategories(
  transactions: Transaction[],
  categories: Category[],
  bookId: string,
  month: string,
  limit = 5,
): CategorySpendItem[] {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, number>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.deletedAt !== null || tx.bookId !== bookId) continue;
    if (tx.type !== 'expense' || !tx.date.startsWith(month)) continue;
    const key = tx.categoryId ?? 'uncategorized';
    totals.set(key, (totals.get(key) ?? 0) + tx.amount);
    grandTotal += tx.amount;
  }

  return Array.from(totals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([categoryId, total]) => {
      const cat = categoryMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Lainnya',
        color: cat?.color ?? '#9C74FD',
        icon: cat?.icon ?? 'Tag',
        total,
        sharePercent: grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0,
      };
    });
}

export function computeSixMonthTrend(
  transactions: Transaction[],
  bookId: string,
  endMonth: string,
): MonthlyTrendPoint[] {
  const months: string[] = [];
  let cursor = endMonth;
  for (let i = 0; i < 6; i += 1) {
    months.unshift(cursor);
    cursor = getPreviousMonth(cursor);
  }

  return months.map((month) => {
    const summary = computeMonthlySummary(transactions, bookId, month);
    const monthIndex = Math.max(0, Math.min(11, Number(month.slice(5, 7)) - 1));
    return {
      month,
      label: SHORT_MONTHS_ID[monthIndex],
      income: summary.income,
      expense: summary.expense,
      net: summary.net,
    };
  });
}

export function filterTransactions(
  transactions: Transaction[],
  categories: Category[],
  filter: TransactionFilter,
): Transaction[] {
  const catNameMap = new Map(categories.map((c) => [c.id, c.name.toLowerCase()]));
  const query = filter.search?.trim().toLowerCase() ?? '';

  return transactions
    .filter((tx) => {
      if (tx.deletedAt !== null) return false;
      if (filter.type && filter.type !== 'all' && tx.type !== filter.type) return false;
      if (
        filter.walletId &&
        filter.walletId !== 'all' &&
        tx.walletId !== filter.walletId &&
        tx.toWalletId !== filter.walletId
      ) {
        return false;
      }
      if (
        filter.categoryId &&
        filter.categoryId !== 'all' &&
        tx.categoryId !== filter.categoryId
      ) {
        return false;
      }
      if (filter.month && filter.month !== 'all' && !tx.date.startsWith(filter.month)) {
        return false;
      }
      if (filter.startDate && tx.date < filter.startDate) return false;
      if (filter.endDate && tx.date > filter.endDate) return false;
      if (query.length > 0) {
        const noteMatch = tx.note.toLowerCase().includes(query);
        const catMatch = (tx.categoryId ? catNameMap.get(tx.categoryId) ?? '' : 'transfer').includes(
          query,
        );
        if (!noteMatch && !catMatch) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = b.time.localeCompare(a.time);
      if (timeCmp !== 0) return timeCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export function advanceRecurringDate(
  currentISO: string,
  frequency: RecurringFrequency,
  dayOfMonth: number,
): string {
  const [y, m, d] = currentISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));

  if (frequency === 'daily') {
    dt.setUTCDate(dt.getUTCDate() + 1);
  } else if (frequency === 'weekly') {
    dt.setUTCDate(dt.getUTCDate() + 7);
  } else {
    const nextMonth = m;
    const targetYear = nextMonth === 12 ? y + 1 : y;
    const targetMonthIndex = nextMonth % 12;
    const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
    const clampedDay = Math.max(1, Math.min(dayOfMonth, lastDayOfTargetMonth));
    return `${String(targetYear).padStart(4, '0')}-${String(targetMonthIndex + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
  }

  const ry = dt.getUTCFullYear();
  const rm = dt.getUTCMonth() + 1;
  const rd = dt.getUTCDate();
  return `${String(ry).padStart(4, '0')}-${String(rm).padStart(2, '0')}-${String(rd).padStart(2, '0')}`;
}
