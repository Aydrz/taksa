import type {
  PlanCashflowSummary,
  PlanItemKind,
  PlanPriority,
  PlanStatus,
  SpendingPlan,
  SpendingPlanItem,
} from '../types/finance';
import { defaultDb, type TaksaDB } from './db';
import { createId } from './defaultSeeds';
import {
  cleanTransactionName,
  inferCategoryId,
  parseSmartEntryText,
  type SmartParserContext,
} from './smartParser';

export const SPENDING_PLANS_KEY = 'spending_plans_v1';

export interface PlanMetrics {
  totalCount: number;
  doneCount: number;
  pendingCount: number;
  incomeCount: number;
  expenseCount: number;
  plannedIncome: number;
  actualIncomeDone: number;
  pendingIncome: number;
  plannedExpense: number;
  plannedExpenseMustAndImportant: number;
  plannedExpenseOptional: number;
  plannedExpenseIncluded: number;
  actualExpenseDone: number;
  pendingExpense: number;
  projectedNet: number;
  actualNet: number;
  expenseVariance: number;
  incomeVariance: number;
  progressPercent: number;
}

export function derivePlanStatus(items: SpendingPlanItem[], currentStatus?: PlanStatus): PlanStatus {
  if (currentStatus === 'archived') return 'archived';
  if (items.length > 0 && items.every((item) => item.isDone)) {
    return 'completed';
  }
  return 'active';
}

/**
 * Computes pure planned cashflow metrics for a single plan (income vs expense, planned vs realized).
 * Never pulls from or alters existing wallet balances.
 */
export function computePlanMetrics(
  plan: Pick<SpendingPlan, 'items'>,
  includeOptional = true,
): PlanMetrics {
  const totalCount = plan.items.length;
  let doneCount = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  let plannedIncome = 0;
  let actualIncomeDone = 0;
  let doneIncomeEstimated = 0;
  let pendingIncome = 0;

  let plannedExpense = 0;
  let plannedExpenseMustAndImportant = 0;
  let plannedExpenseOptional = 0;
  let actualExpenseDone = 0;
  let doneExpenseEstimated = 0;
  let pendingExpense = 0;

  for (const item of plan.items) {
    const est = Math.max(0, Math.round(item.estimatedAmount));
    const kind: PlanItemKind = item.kind === 'income' ? 'income' : 'expense';
    const actual = item.isDone ? Math.max(0, Math.round(item.actualAmount ?? est)) : 0;

    if (item.isDone) {
      doneCount += 1;
    }

    if (kind === 'income') {
      incomeCount += 1;
      plannedIncome += est;
      if (item.isDone) {
        doneIncomeEstimated += est;
        actualIncomeDone += actual;
      } else {
        pendingIncome += est;
      }
    } else {
      expenseCount += 1;
      plannedExpense += est;
      if (item.priority === 'optional') {
        plannedExpenseOptional += est;
      } else {
        plannedExpenseMustAndImportant += est;
      }
      if (item.isDone) {
        doneExpenseEstimated += est;
        actualExpenseDone += actual;
      } else {
        pendingExpense += est;
      }
    }
  }

  const plannedExpenseIncluded =
    plannedExpenseMustAndImportant + (includeOptional ? plannedExpenseOptional : 0);
  const projectedNet = plannedIncome - plannedExpenseIncluded;
  const actualNet = actualIncomeDone - actualExpenseDone;
  const expenseVariance = actualExpenseDone - doneExpenseEstimated;
  const incomeVariance = actualIncomeDone - doneIncomeEstimated;
  const pendingCount = totalCount - doneCount;
  const progressPercent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  return {
    totalCount,
    doneCount,
    pendingCount,
    incomeCount,
    expenseCount,
    plannedIncome,
    actualIncomeDone,
    pendingIncome,
    plannedExpense,
    plannedExpenseMustAndImportant,
    plannedExpenseOptional,
    plannedExpenseIncluded,
    actualExpenseDone,
    pendingExpense,
    projectedNet,
    actualNet,
    expenseVariance,
    incomeVariance,
    progressPercent,
  };
}

/**
 * Pure sandbox cashflow summary across active plans:
 * Projected Balance = Planned Income - Planned Expense (completely independent of current cash/wallets).
 */
export function computePlanCashflowSummary(
  plans: SpendingPlan[],
  includeOptional = true,
): PlanCashflowSummary {
  let plannedIncomeTotal = 0;
  let plannedIncomePending = 0;
  let plannedIncomeDoneActual = 0;
  let plannedExpenseMustAndImportant = 0;
  let plannedExpenseOptional = 0;
  let plannedExpensePending = 0;
  let plannedExpenseDoneActual = 0;

  for (const plan of plans) {
    if (plan.status !== 'active') continue;
    const m = computePlanMetrics(plan, includeOptional);
    plannedIncomeTotal += m.plannedIncome;
    plannedIncomePending += m.pendingIncome;
    plannedIncomeDoneActual += m.actualIncomeDone;
    plannedExpenseMustAndImportant += m.plannedExpenseMustAndImportant;
    plannedExpenseOptional += m.plannedExpenseOptional;
    plannedExpensePending += m.pendingExpense;
    plannedExpenseDoneActual += m.actualExpenseDone;
  }

  const plannedExpenseIncluded =
    plannedExpenseMustAndImportant + (includeOptional ? plannedExpenseOptional : 0);
  const projectedBalance = plannedIncomeTotal - plannedExpenseIncluded;
  const actualNetBalance = plannedIncomeDoneActual - plannedExpenseDoneActual;

  const status: PlanCashflowSummary['status'] =
    projectedBalance < 0 ? 'deficit' : projectedBalance > 0 ? 'surplus' : 'balanced';

  return {
    plannedIncomeTotal,
    plannedIncomePending,
    plannedIncomeDoneActual,
    plannedExpenseMustAndImportant,
    plannedExpenseOptional,
    plannedExpenseIncluded,
    plannedExpensePending,
    plannedExpenseDoneActual,
    projectedBalance,
    actualNetBalance,
    status,
    shortfall: Math.max(0, -projectedBalance),
  };
}

/**
 * Parses comma or newline separated Indonesian quick-entry text into structured SpendingPlanItems
 * supporting BOTH planned income and planned expense (e.g. "gaji 5jt bni, freelance 1,5jt, kos 800rb").
 */
export function parsePlanQuickLines(
  rawInput: string,
  ctx: SmartParserContext,
  kindMode: 'auto' | PlanItemKind = 'auto',
  defaultPriority: PlanPriority = 'must',
): SpendingPlanItem[] {
  const parsed = parseSmartEntryText(rawInput, ctx);
  return parsed.map((entry) => {
    const resolvedKind: PlanItemKind =
      kindMode === 'auto'
        ? entry.type === 'income'
          ? 'income'
          : 'expense'
        : kindMode;
    const resolvedCategoryId =
      kindMode !== 'auto' && entry.type !== resolvedKind
        ? inferCategoryId(entry.note || entry.rawText, resolvedKind, ctx.categories, ctx.transactions)
        : entry.categoryId;

    return {
      id: createId(),
      kind: resolvedKind,
      name: cleanTransactionName(entry.note, entry.note || 'Pos Rencana'),
      estimatedAmount: Math.max(1, Math.round(entry.amount)),
      actualAmount: null,
      priority: resolvedKind === 'income' ? 'must' : defaultPriority,
      categoryId: resolvedCategoryId,
      walletId: entry.walletExplicit ? entry.walletId : null,
      isDone: false,
      transactionId: null,
      doneAt: null,
    };
  });
}

function sanitizePlanItem(raw: unknown): SpendingPlanItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<SpendingPlanItem>;
  if (typeof item.id !== 'string' || !item.id.trim()) return null;
  if (typeof item.name !== 'string' || !item.name.trim()) return null;
  if (typeof item.estimatedAmount !== 'number' || !Number.isFinite(item.estimatedAmount) || item.estimatedAmount <= 0) {
    return null;
  }
  const kind: PlanItemKind = item.kind === 'income' ? 'income' : 'expense';
  const priority: PlanPriority =
    item.priority === 'must' || item.priority === 'important' || item.priority === 'optional'
      ? item.priority
      : 'must';
  return {
    id: item.id,
    kind,
    name: item.name.trim().slice(0, 100),
    estimatedAmount: Math.round(item.estimatedAmount),
    actualAmount:
      typeof item.actualAmount === 'number' && Number.isFinite(item.actualAmount) && item.actualAmount >= 0
        ? Math.round(item.actualAmount)
        : null,
    priority,
    categoryId: typeof item.categoryId === 'string' && item.categoryId ? item.categoryId : null,
    walletId: typeof item.walletId === 'string' && item.walletId ? item.walletId : null,
    isDone: Boolean(item.isDone),
    transactionId: typeof item.transactionId === 'string' && item.transactionId ? item.transactionId : null,
    doneAt: typeof item.doneAt === 'string' && item.doneAt ? item.doneAt : null,
  };
}

export function sanitizeSpendingPlans(raw: unknown): SpendingPlan[] {
  if (!Array.isArray(raw)) return [];
  const clean: SpendingPlan[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const plan = entry as Partial<SpendingPlan>;
    if (typeof plan.id !== 'string' || !plan.id.trim()) continue;
    if (typeof plan.bookId !== 'string' || !plan.bookId.trim()) continue;
    if (typeof plan.title !== 'string' || !plan.title.trim()) continue;
    const items = Array.isArray(plan.items)
      ? plan.items.map(sanitizePlanItem).filter((x): x is SpendingPlanItem => x !== null)
      : [];
    const status: PlanStatus =
      plan.status === 'active' || plan.status === 'completed' || plan.status === 'archived'
        ? plan.status
        : derivePlanStatus(items);
    clean.push({
      id: plan.id,
      bookId: plan.bookId,
      title: plan.title.trim().slice(0, 80),
      targetDate: typeof plan.targetDate === 'string' && plan.targetDate ? plan.targetDate : null,
      note: typeof plan.note === 'string' ? plan.note.trim().slice(0, 200) : '',
      status,
      items,
      createdAt: typeof plan.createdAt === 'string' ? plan.createdAt : new Date().toISOString(),
      updatedAt: typeof plan.updatedAt === 'string' ? plan.updatedAt : new Date().toISOString(),
    });
  }
  return clean;
}

export async function readAllSpendingPlans(db: TaksaDB = defaultDb): Promise<SpendingPlan[]> {
  try {
    const rec = await db.app_settings.get(SPENDING_PLANS_KEY);
    return sanitizeSpendingPlans(rec?.value);
  } catch {
    return [];
  }
}

export async function writeAllSpendingPlans(
  plans: SpendingPlan[],
  db: TaksaDB = defaultDb,
): Promise<SpendingPlan[]> {
  const sanitized = sanitizeSpendingPlans(plans);
  await db.app_settings.put({ key: SPENDING_PLANS_KEY, value: sanitized });
  return sanitized;
}
