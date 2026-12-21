import { describe, expect, it } from 'vitest';
import {
  computeSubscriptionAudit,
  normalizeRecurringKey,
  toMonthlyEquivalent,
} from '../../src/data/subscriptionAudit';
import type { Category, RecurringRule, Transaction } from '../../src/types/finance';

const CATEGORIES: Category[] = [
  {
    id: 'c-bill',
    bookId: 'b1',
    name: 'Tagihan',
    type: 'expense',
    icon: 'Receipt',
    color: '#E59B37',
    isDefault: true,
    isArchived: false,
  },
  {
    id: 'c-food',
    bookId: 'b1',
    name: 'Makan & Minum',
    type: 'expense',
    icon: 'Utensils',
    color: '#8538FD',
    isDefault: true,
    isArchived: false,
  },
];

const mkTx = (
  id: string,
  date: string,
  amount: number,
  note: string,
  categoryId = 'c-bill',
): Transaction => ({
  id,
  bookId: 'b1',
  type: 'expense',
  amount,
  walletId: 'w1',
  toWalletId: null,
  adminFee: 0,
  categoryId,
  date,
  time: '10:00',
  note,
  recurringRuleId: null,
  debtId: null,
  goalId: null,
  deletedAt: null,
  createdAt: `${date}T10:00:00.000Z`,
  updatedAt: `${date}T10:00:00.000Z`,
});

describe('subscriptionAudit fixed burden, H-1 alerts, and pattern detection', () => {
  it('computes monthly fixed burden across frequencies and surfaces H-1 bill alerts', () => {
    const rules: RecurringRule[] = [
      {
        id: 'r-wifi',
        bookId: 'b1',
        title: 'WiFi IndiHome',
        type: 'expense',
        amount: 350_000,
        walletId: 'w1',
        categoryId: 'c-bill',
        frequency: 'monthly',
        dayOfMonth: 22,
        mode: 'reminder',
        nextRunDate: '2026-12-22', // H-1 from 2026-12-21
        lastRunDate: null,
        isActive: true,
      },
      {
        id: 'r-gym',
        bookId: 'b1',
        title: 'Laundry Mingguan',
        type: 'expense',
        amount: 30_000,
        walletId: 'w1',
        categoryId: 'c-bill',
        frequency: 'weekly',
        dayOfMonth: 24,
        mode: 'reminder',
        nextRunDate: '2026-12-24', // H-3
        lastRunDate: null,
        isActive: true,
      },
      {
        id: 'r-paused',
        bookId: 'b1',
        title: 'Majalah Lama',
        type: 'expense',
        amount: 100_000,
        walletId: 'w1',
        categoryId: 'c-bill',
        frequency: 'monthly',
        dayOfMonth: 22,
        mode: 'reminder',
        nextRunDate: '2026-12-22',
        lastRunDate: null,
        isActive: false,
      },
    ];

    const audit = computeSubscriptionAudit([], rules, CATEGORIES, 'b1', '2026-12-21');
    expect(audit.activeExpenseRuleCount).toBe(2);
    expect(audit.monthlyFixedExpense).toBe(350_000 + toMonthlyEquivalent(30_000, 'weekly'));
    expect(audit.upcomingH1Alerts).toHaveLength(2);
    expect(audit.upcomingH1Alerts[0].rule.id).toBe('r-wifi');
    expect(audit.upcomingH1Alerts[0].daysUntil).toBe(1);
    expect(audit.upcomingH1Alerts[1].daysUntil).toBe(3);
  });

  it('auto-detects untracked multi-month recurring bills and excludes already-tracked rules', () => {
    const rules: RecurringRule[] = [
      {
        id: 'r-wifi',
        bookId: 'b1',
        title: 'WiFi IndiHome',
        type: 'expense',
        amount: 350_000,
        walletId: 'w1',
        categoryId: 'c-bill',
        frequency: 'monthly',
        dayOfMonth: 20,
        mode: 'reminder',
        nextRunDate: '2027-01-20',
        lastRunDate: null,
        isActive: true,
      },
    ];

    const txs: Transaction[] = [
      // Already tracked by r-wifi -> should NOT be duplicated as candidate
      mkTx('t1', '2026-11-20', 350_000, 'WiFi IndiHome Nov 2026'),
      mkTx('t2', '2026-12-20', 350_000, 'WiFi IndiHome Des 2026'),
      // Multi-month consistent recurring bill -> MUST be detected
      mkTx('t3', '2026-10-05', 54_990, 'Spotify Family'),
      mkTx('t4', '2026-11-05', 54_990, 'Spotify Family'),
      mkTx('t5', '2026-12-05', 54_990, 'Spotify Family'),
      // Single-month strong subscription keyword -> MUST be detected
      mkTx('t6', '2026-12-10', 1_250_000, 'Bayar Kost Bulanan'),
      // Random one-off snack -> should NOT be detected
      mkTx('t7', '2026-12-12', 18_000, 'Bakso Pak Kumis', 'c-food'),
    ];

    const audit = computeSubscriptionAudit(txs, rules, CATEGORIES, 'b1', '2026-12-21');
    const keys = audit.detectedCandidates.map((c) => c.key);
    expect(keys).toContain(normalizeRecurringKey('Spotify Family'));
    expect(keys).toContain(normalizeRecurringKey('Bayar Kost Bulanan'));
    expect(keys).not.toContain(normalizeRecurringKey('WiFi IndiHome'));
    expect(keys).not.toContain(normalizeRecurringKey('Bakso Pak Kumis'));

    const spotify = audit.detectedCandidates.find((c) => c.key === 'spotify family');
    expect(spotify?.monthCount).toBe(3);
    expect(spotify?.avgAmount).toBe(54_990);
    expect(spotify?.typicalDay).toBe(5);
    expect(spotify?.nextEstimatedDate).toBe('2027-01-05');

    // Dismissing hides the candidate cleanly
    const afterDismiss = computeSubscriptionAudit(
      txs,
      rules,
      CATEGORIES,
      'b1',
      '2026-12-21',
      ['spotify family'],
    );
    expect(afterDismiss.detectedCandidates.some((c) => c.key === 'spotify family')).toBe(false);
  });
});
