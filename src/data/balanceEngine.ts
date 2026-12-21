import type {
  Budget,
  BudgetCycleWindow,
  BudgetStatusItem,
  Category,
  CategorySpendItem,
  DailySafeSpendSummary,
  MonthlyCashflowSummary,
  MonthlyTrendPoint,
  PeriodReportBar,
  PeriodReportSummary,
  RecurringFrequency,
  ReportGranularity,
  Transaction,
  TransactionFilter,
  Wallet,
} from '../types/finance';

const SHORT_MONTHS_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const SHORT_WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function toIsoUtc(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoUtc(dateISO: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function diffDaysInclusive(startISO: string, endISO: string): number {
  const ms = parseIsoUtc(endISO).getTime() - parseIsoUtc(startISO).getTime();
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

function formatCompactRangeDate(dateISO: string): string {
  const [, mStr, dStr] = dateISO.split('-');
  const mIdx = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  return `${Number(dStr) || 1} ${SHORT_MONTHS_ID[mIdx]}`;
}

/**
 * Resolves the active budget cycle anchor YYYY-MM for a given date & cycle start day.
 * When cycleStartDay === 1, this equals todayISO.slice(0, 7).
 * When cycleStartDay === 25, dates on/after the 25th belong to the NEXT month's cycle
 * (e.g. 2026-10-25 -> cycle "2026-11" covering 25 Okt - 24 Nov).
 */
export function resolveActiveCycleMonth(todayISO: string, cycleStartDay = 1): string {
  const safeDay = Math.max(1, Math.min(28, Math.trunc(cycleStartDay || 1)));
  const baseMonth = todayISO.slice(0, 7);
  if (safeDay <= 1) return baseMonth;
  const dayOfMonth = Number(todayISO.slice(8, 10)) || 1;
  if (dayOfMonth < safeDay) return baseMonth;
  const [yStr, mStr] = baseMonth.split('-');
  let year = Number(yStr);
  let month = Number(mStr) + 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

/**
 * Computes exact inclusive [startDate, endDate] dates for a budget cycle.
 * - cycleStartDay === 1: calendar month YYYY-MM-01..YYYY-MM-lastDay.
 * - cycleStartDay > 1 (e.g. 25): prevMonth-25..anchorMonth-24.
 */
export function resolveBudgetCycleWindow(
  anchorMonth: string,
  cycleStartDay = 1,
  todayISO?: string,
): BudgetCycleWindow {
  const safeDay = Math.max(1, Math.min(28, Math.trunc(cycleStartDay || 1)));
  const [yStr, mStr] = anchorMonth.split('-');
  const year = Number(yStr) || 2026;
  const month = Math.max(1, Math.min(12, Number(mStr) || 1));

  let startDate: string;
  let endDate: string;
  let label: string;
  let shortLabel: string;

  if (safeDay <= 1) {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    startDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
    endDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    label = `${SHORT_MONTHS_ID[month - 1]} ${year}`;
    shortLabel = label;
  } else {
    const prevMonth = getPreviousMonth(anchorMonth);
    const [pyStr, pmStr] = prevMonth.split('-');
    const py = Number(pyStr);
    const pm = Number(pmStr);
    const prevLastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    const clampedStart = Math.min(safeDay, prevLastDay);
    startDate = `${String(py).padStart(4, '0')}-${String(pm).padStart(2, '0')}-${String(clampedStart).padStart(2, '0')}`;
    const endDay = Math.min(safeDay - 1, new Date(Date.UTC(year, month, 0)).getUTCDate());
    endDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
    label = `${formatCompactRangeDate(startDate)} - ${formatCompactRangeDate(endDate)}`;
    shortLabel = `${formatCompactRangeDate(startDate)}-${formatCompactRangeDate(endDate)}`;
  }

  const totalDays = diffDaysInclusive(startDate, endDate);
  const refToday = todayISO ?? endDate;
  const isCurrentCycle = refToday >= startDate && refToday <= endDate;

  let daysElapsed = totalDays;
  let daysRemaining = 1;
  if (isCurrentCycle) {
    daysElapsed = diffDaysInclusive(startDate, refToday);
    daysRemaining = diffDaysInclusive(refToday, endDate);
  } else if (refToday < startDate) {
    daysElapsed = 0;
    daysRemaining = totalDays;
  }

  return {
    anchorMonth,
    cycleStartDay: safeDay,
    startDate,
    endDate,
    label,
    shortLabel,
    totalDays,
    daysElapsed,
    daysRemaining,
    isCurrentCycle,
  };
}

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
  cycleStartDay = 1,
): MonthlyCashflowSummary {
  const prevMonth = getPreviousMonth(month);
  const currWin = resolveBudgetCycleWindow(month, cycleStartDay);
  const prevWin = resolveBudgetCycleWindow(prevMonth, cycleStartDay);
  let income = 0;
  let expense = 0;
  let prevExpense = 0;

  for (const tx of transactions) {
    if (tx.deletedAt !== null || tx.bookId !== bookId) continue;

    if (tx.date >= currWin.startDate && tx.date <= currWin.endDate) {
      if (tx.type === 'income') {
        income += tx.amount;
      } else if (tx.type === 'expense') {
        expense += tx.amount;
      } else if (tx.type === 'transfer' && tx.adminFee > 0) {
        // Admin fee on transfer counts as cash outflow without inflating principal transfers.
        expense += tx.adminFee;
      }
    } else if (tx.date >= prevWin.startDate && tx.date <= prevWin.endDate) {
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
  cycleStartDay = 1,
): BudgetStatusItem[] {
  const win = resolveBudgetCycleWindow(month, cycleStartDay);
  const activeMonthExpenses = transactions.filter(
    (tx) =>
      tx.deletedAt === null &&
      tx.bookId === bookId &&
      tx.date >= win.startDate &&
      tx.date <= win.endDate &&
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
  cycleStartDay = 1,
): CategorySpendItem[] {
  const win = resolveBudgetCycleWindow(month, cycleStartDay);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, number>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.deletedAt !== null || tx.bookId !== bookId) continue;
    if (tx.type !== 'expense' || tx.date < win.startDate || tx.date > win.endDate) continue;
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
  cycleStartDay = 1,
): MonthlyTrendPoint[] {
  const months: string[] = [];
  let cursor = endMonth;
  for (let i = 0; i < 6; i += 1) {
    months.unshift(cursor);
    cursor = getPreviousMonth(cursor);
  }

  return months.map((month) => {
    const summary = computeMonthlySummary(transactions, bookId, month, cycleStartDay);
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

/**
 * Computes today's safe-to-spend budget pacing inside the active payday cycle.
 * Uses remaining budget before today divided by remaining days (including today).
 */
export function computeDailySafeSpend(
  transactions: Transaction[],
  budgets: Budget[],
  bookId: string,
  todayISO: string,
  cycleStartDay = 1,
): DailySafeSpendSummary {
  const activeMonth = resolveActiveCycleMonth(todayISO, cycleStartDay);
  const cycle = resolveBudgetCycleWindow(activeMonth, cycleStartDay, todayISO);

  let todayExpense = 0;
  let cycleExpense = 0;
  let cycleIncome = 0;

  for (const tx of transactions) {
    if (tx.deletedAt !== null || tx.bookId !== bookId) continue;
    if (tx.date < cycle.startDate || tx.date > cycle.endDate) continue;

    if (tx.type === 'income') {
      cycleIncome += tx.amount;
    } else if (tx.type === 'expense') {
      cycleExpense += tx.amount;
      if (tx.date === todayISO) todayExpense += tx.amount;
    } else if (tx.type === 'transfer' && tx.adminFee > 0) {
      cycleExpense += tx.adminFee;
      if (tx.date === todayISO) todayExpense += tx.adminFee;
    }
  }

  const totalBudget = budgets.find(
    (b) => b.bookId === bookId && b.month === activeMonth && b.categoryId === null,
  );
  const categorySum = budgets
    .filter((b) => b.bookId === bookId && b.month === activeMonth && b.categoryId !== null)
    .reduce((sum, b) => sum + b.limitAmount, 0);

  const cycleBudgetLimit = totalBudget
    ? totalBudget.limitAmount
    : categorySum > 0
      ? categorySum
      : null;

  const cycleRemaining = cycleBudgetLimit !== null ? cycleBudgetLimit - cycleExpense : null;
  const spentBeforeToday = Math.max(0, cycleExpense - todayExpense);
  const dailyAllowance =
    cycleBudgetLimit !== null
      ? Math.max(0, Math.floor((cycleBudgetLimit - spentBeforeToday) / Math.max(1, cycle.daysRemaining)))
      : null;
  const todayRemaining = dailyAllowance !== null ? dailyAllowance - todayExpense : null;
  const todayPercent =
    dailyAllowance !== null && dailyAllowance > 0
      ? Math.min(100, Math.round((todayExpense / dailyAllowance) * 100))
      : dailyAllowance === 0 && todayExpense > 0
        ? 100
        : 0;
  const dailyAvgSpend = Math.round(cycleExpense / Math.max(1, cycle.daysElapsed));

  return {
    cycle,
    todayExpense,
    cycleExpense,
    cycleIncome,
    cycleBudgetLimit,
    cycleRemaining,
    dailyAllowance,
    todayRemaining,
    todayPercent,
    dailyAvgSpend,
    daysToPayday: Math.max(0, cycle.daysRemaining - 1),
  };
}

/**
 * Computes flexible Week / Month / Year reports (expense or income) with daily average,
 * largest transaction, bar series, and ranked categories for drill-down.
 */
export function computePeriodReport(
  transactions: Transaction[],
  categories: Category[],
  bookId: string,
  granularity: ReportGranularity,
  anchorDateISO: string,
  flowType: 'expense' | 'income' = 'expense',
  cycleStartDay = 1,
): PeriodReportSummary {
  const anchorDt = parseIsoUtc(anchorDateISO);
  let startDate: string;
  let endDate: string;
  let periodLabel: string;
  const bars: PeriodReportBar[] = [];
  const barMap = new Map<string, number>();

  if (granularity === 'week') {
    // Monday..Sunday week containing anchorDateISO
    const dow = anchorDt.getUTCDay();
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(anchorDt.getTime() + mondayOffset * 86_400_000);
    const sunday = new Date(monday.getTime() + 6 * 86_400_000);
    startDate = toIsoUtc(monday);
    endDate = toIsoUtc(sunday);
    periodLabel = `${formatCompactRangeDate(startDate)} - ${formatCompactRangeDate(endDate)}`;

    for (let i = 0; i < 7; i += 1) {
      const d = new Date(monday.getTime() + i * 86_400_000);
      const iso = toIsoUtc(d);
      barMap.set(iso, 0);
      bars.push({
        key: iso,
        label: SHORT_WEEKDAYS_ID[d.getUTCDay()],
        amount: 0,
        isCurrent: iso === anchorDateISO,
      });
    }
  } else if (granularity === 'year') {
    const year = anchorDt.getUTCFullYear();
    startDate = `${year}-01-01`;
    endDate = `${year}-12-31`;
    periodLabel = `Tahun ${year}`;
    const currentYm = anchorDateISO.slice(0, 7);

    for (let m = 1; m <= 12; m += 1) {
      const ym = `${year}-${String(m).padStart(2, '0')}`;
      barMap.set(ym, 0);
      bars.push({
        key: ym,
        label: SHORT_MONTHS_ID[m - 1],
        amount: 0,
        isCurrent: ym === currentYm,
      });
    }
  } else {
    const anchorMonth = anchorDateISO.slice(0, 7);
    const win = resolveBudgetCycleWindow(anchorMonth, cycleStartDay, anchorDateISO);
    startDate = win.startDate;
    endDate = win.endDate;
    periodLabel = win.label;
    const startDt = parseIsoUtc(startDate);
    for (let i = 0; i < win.totalDays; i += 1) {
      const d = new Date(startDt.getTime() + i * 86_400_000);
      const iso = toIsoUtc(d);
      barMap.set(iso, 0);
      bars.push({
        key: iso,
        label: String(d.getUTCDate()),
        amount: 0,
        isCurrent: iso === anchorDateISO,
      });
    }
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const catTotals = new Map<string, number>();
  let total = 0;
  let txCount = 0;
  let maxTx: PeriodReportSummary['maxTx'] = null;

  for (const tx of transactions) {
    if (tx.deletedAt !== null || tx.bookId !== bookId) continue;
    if (tx.date < startDate || tx.date > endDate) continue;

    let amt = 0;
    if (flowType === 'expense') {
      if (tx.type === 'expense') amt = tx.amount;
      else if (tx.type === 'transfer' && tx.adminFee > 0) amt = tx.adminFee;
      else continue;
    } else {
      if (tx.type !== 'income') continue;
      amt = tx.amount;
    }

    total += amt;
    txCount += 1;

    const bucketKey = granularity === 'year' ? tx.date.slice(0, 7) : tx.date;
    if (barMap.has(bucketKey)) {
      barMap.set(bucketKey, (barMap.get(bucketKey) ?? 0) + amt);
    }

    const catId = tx.categoryId ?? 'uncategorized';
    catTotals.set(catId, (catTotals.get(catId) ?? 0) + amt);

    if (!maxTx || amt > maxTx.amount) {
      const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : null;
      maxTx = {
        id: tx.id,
        note: tx.note || cat?.name || (tx.type === 'transfer' ? 'Biaya Transfer' : 'Transaksi'),
        amount: amt,
        date: tx.date,
        categoryName: cat?.name ?? 'Lainnya',
      };
    }
  }

  for (const bar of bars) {
    bar.amount = barMap.get(bar.key) ?? 0;
  }

  const rankedCategories: CategorySpendItem[] = Array.from(catTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([categoryId, catTotal]) => {
      const cat = categoryMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Lainnya',
        color: cat?.color ?? '#9C74FD',
        icon: cat?.icon ?? 'Tag',
        total: catTotal,
        sharePercent: total > 0 ? Math.round((catTotal / total) * 100) : 0,
      };
    });

  const periodDays = diffDaysInclusive(startDate, endDate);
  const effectiveElapsedDays =
    anchorDateISO >= startDate && anchorDateISO <= endDate
      ? diffDaysInclusive(startDate, anchorDateISO)
      : periodDays;

  return {
    granularity,
    flowType,
    periodLabel,
    startDate,
    endDate,
    total,
    txCount,
    avgPerDay: Math.round(total / Math.max(1, effectiveElapsedDays)),
    maxTx,
    topCategory: rankedCategories[0] ?? null,
    bars,
    categories: rankedCategories,
  };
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
