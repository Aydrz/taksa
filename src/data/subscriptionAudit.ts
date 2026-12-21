import type {
  Category,
  DetectedSubscriptionCandidate,
  FixedCostAuditSummary,
  RecurringFrequency,
  RecurringRule,
  Transaction,
  UpcomingBillAlert,
} from '../types/finance';
import { defaultDb, type TaksaDB } from './db';

export const DISMISSED_SUB_CANDIDATES_KEY = 'dismissed_sub_candidates_v1';

const KNOWN_SUBSCRIPTION_KEYWORDS = [
  'wifi',
  'indihome',
  'biznet',
  'myrepublic',
  'first media',
  'iconnet',
  'oxygen',
  'cbn',
  'internet',
  'spotify',
  'netflix',
  'youtube',
  'icloud',
  'google one',
  'chatgpt',
  'openai',
  'claude',
  'canva',
  'adobe',
  'microsoft 365',
  'disney',
  'vidio',
  'viu',
  'apple music',
  'kos',
  'kost',
  'kontrakan',
  'sewa rumah',
  'listrik',
  'pln',
  'pdam',
  'bpjs',
  'asuransi',
  'cicilan',
  'kpr',
  'angsuran',
  'gym',
  'fitness',
  'iuran',
  'langganan',
  'paket data',
  'pascabayar',
  'halo',
];

function parseIsoUtc(dateISO: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function diffDays(fromISO: string, toISO: string): number {
  const ms = parseIsoUtc(toISO).getTime() - parseIsoUtc(fromISO).getTime();
  return Math.round(ms / 86_400_000);
}

export function normalizeRecurringKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b(?:jan|feb|mar|apr|mei|jun|jul|agu|agt|sep|okt|nov|des|januari|februari|maret|april|juni|juli|agustus|september|oktober|november|desember|20\d{2})\b/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 40);
}

export function toMonthlyEquivalent(amount: number, frequency: RecurringFrequency): number {
  if (frequency === 'daily') return Math.round(amount * 30);
  if (frequency === 'weekly') return Math.round((amount * 52) / 12);
  return Math.round(amount);
}

function estimateNextDateForDay(todayISO: string, dayOfMonth: number): string {
  const [y, m, todayD] = todayISO.split('-').map(Number);
  let targetYear = y;
  let targetMonth = m;
  if (todayD >= dayOfMonth) {
    targetMonth += 1;
    if (targetMonth > 12) {
      targetMonth = 1;
      targetYear += 1;
    }
  }
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const clamped = Math.max(1, Math.min(dayOfMonth, lastDay));
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

function matchesSubscriptionKeyword(text: string): boolean {
  const lower = text.toLowerCase();
  return KNOWN_SUBSCRIPTION_KEYWORDS.some((kw) => lower.includes(kw));
}

/**
 * Audits active recurring rules and local transaction history to compute monthly fixed burden,
 * upcoming H-1..H-3 bill alerts, and untracked recurring subscription candidates.
 */
export function computeSubscriptionAudit(
  transactions: Transaction[],
  recurringRules: RecurringRule[],
  categories: Category[],
  bookId: string,
  todayISO: string,
  dismissedKeys: string[] = [],
): FixedCostAuditSummary {
  const activeBookRules = recurringRules.filter((r) => r.bookId === bookId && r.isActive);

  let monthlyFixedExpense = 0;
  let monthlyFixedIncome = 0;
  let activeExpenseRuleCount = 0;
  const upcomingH1Alerts: UpcomingBillAlert[] = [];
  const registeredRuleKeys = new Set<string>();

  for (const rule of activeBookRules) {
    const monthlyAmt = toMonthlyEquivalent(rule.amount, rule.frequency);
    if (rule.type === 'expense') {
      monthlyFixedExpense += monthlyAmt;
      activeExpenseRuleCount += 1;
      const daysUntil = diffDays(todayISO, rule.nextRunDate);
      if (daysUntil >= 1 && daysUntil <= 3) {
        upcomingH1Alerts.push({ rule, daysUntil });
      }
    } else {
      monthlyFixedIncome += monthlyAmt;
    }
    const norm = normalizeRecurringKey(rule.title);
    if (norm) registeredRuleKeys.add(norm);
  }

  upcomingH1Alerts.sort((a, b) => a.daysUntil - b.daysUntil || b.rule.amount - a.rule.amount);

  const dismissedSet = new Set(dismissedKeys);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  // Group non-deleted expense transactions without a recurringRuleId by normalized note
  const groups = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    if (tx.deletedAt !== null || tx.bookId !== bookId || tx.type !== 'expense') continue;
    if (tx.recurringRuleId !== null) continue;
    const rawTitle = tx.note.trim();
    if (!rawTitle) continue;
    const key = normalizeRecurringKey(rawTitle);
    if (key.length < 3) continue;
    const list = groups.get(key) ?? [];
    list.push(tx);
    groups.set(key, list);
  }

  const detectedCandidates: DetectedSubscriptionCandidate[] = [];

  for (const [key, list] of groups.entries()) {
    if (dismissedSet.has(key)) continue;
    // Skip if already tracked by an active recurring rule (exact or substring overlap)
    let alreadyTracked = false;
    for (const rk of registeredRuleKeys) {
      if (rk === key || rk.includes(key) || key.includes(rk)) {
        alreadyTracked = true;
        break;
      }
    }
    if (alreadyTracked) continue;

    const distinctMonths = new Set(list.map((t) => t.date.slice(0, 7)));
    const amounts = list.map((t) => t.amount);
    const medAmount = median(amounts);
    const hasKeyword = matchesSubscriptionKeyword(key);

    // Must either appear across >= 2 distinct months with consistent amount,
    // or match a strong Indonesian fixed-bill/subscription keyword (>= Rp 15.000).
    let reason = '';
    if (distinctMonths.size >= 2) {
      const consistent = amounts.every(
        (a) => medAmount > 0 && Math.abs(a - medAmount) / medAmount <= 0.3,
      );
      if (!consistent && !hasKeyword) continue;
      reason = `Muncul di ${distinctMonths.size} bulan berbeda`;
    } else if (hasKeyword && medAmount >= 15_000) {
      const catName = list[0].categoryId ? catMap.get(list[0].categoryId)?.name : null;
      reason = catName ? `Pola tagihan rutin (${catName})` : 'Pola langganan / biaya tetap';
    } else {
      continue;
    }

    const sortedLatest = [...list].sort((a, b) => b.date.localeCompare(a.date));
    const latest = sortedLatest[0];
    const typicalDay = Math.max(
      1,
      Math.min(
        28,
        median(list.map((t) => Number(t.date.slice(8, 10)) || 1)),
      ),
    );

    detectedCandidates.push({
      key,
      title: latest.note.trim(),
      avgAmount: medAmount,
      monthCount: distinctMonths.size,
      typicalDay,
      nextEstimatedDate: estimateNextDateForDay(todayISO, typicalDay),
      walletId: latest.walletId,
      categoryId: latest.categoryId,
      reason,
    });
  }

  detectedCandidates.sort((a, b) => b.monthCount - a.monthCount || b.avgAmount - a.avgAmount);

  const detectedMonthlyEstimate = detectedCandidates.reduce((sum, c) => sum + c.avgAmount, 0);

  return {
    monthlyFixedExpense,
    monthlyFixedIncome,
    activeExpenseRuleCount,
    upcomingH1Alerts,
    detectedCandidates: detectedCandidates.slice(0, 8),
    detectedMonthlyEstimate,
  };
}

export async function readDismissedSubCandidates(
  db: TaksaDB = defaultDb,
): Promise<string[]> {
  try {
    const rec = await db.app_settings.get(DISMISSED_SUB_CANDIDATES_KEY);
    return Array.isArray(rec?.value)
      ? (rec.value as unknown[]).filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

export async function dismissSubCandidateKey(
  key: string,
  db: TaksaDB = defaultDb,
): Promise<string[]> {
  const existing = await readDismissedSubCandidates(db);
  if (existing.includes(key)) return existing;
  const next = [...existing, key].slice(-100);
  await db.app_settings.put({ key: DISMISSED_SUB_CANDIDATES_KEY, value: next });
  return next;
}
