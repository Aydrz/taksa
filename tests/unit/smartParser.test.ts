import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { TaksaDB } from '../../src/data/db';
import {
  appendPendingCaptures,
  evaluateQuickMath,
  parseBankNotificationText,
  parseIndonesianAmountToken,
  parseSmartEntryText,
  readPendingCaptures,
  splitSmartSegments,
  toPendingCaptureItem,
  type SmartParserContext,
} from '../../src/data/smartParser';
import type { Category, Transaction, Wallet } from '../../src/types/finance';

const dbs: TaksaDB[] = [];
afterEach(async () => {
  while (dbs.length > 0) {
    const db = dbs.pop();
    if (db) {
      db.close();
      await db.delete();
    }
  }
});

const WALLETS: Wallet[] = [
  {
    id: 'w-tunai',
    bookId: 'b1',
    name: 'Tunai',
    type: 'cash',
    provider: 'cash',
    initialBalance: 500_000,
    currentBalance: 500_000,
    color: '#3FC6A0',
    icon: 'Banknote',
    isArchived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'w-bni',
    bookId: 'b1',
    name: 'Bank BNI',
    type: 'bank',
    provider: 'bni',
    lastFour: '4821',
    initialBalance: 2_000_000,
    currentBalance: 2_000_000,
    color: '#F15A22',
    icon: 'Landmark',
    isArchived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'w-bca',
    bookId: 'b1',
    name: 'BCA Utama',
    type: 'bank',
    provider: 'bca',
    lastFour: '7710',
    initialBalance: 3_500_000,
    currentBalance: 3_500_000,
    color: '#0066AE',
    icon: 'Landmark',
    isArchived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'w-gopay',
    bookId: 'b1',
    name: 'GoPay',
    type: 'ewallet',
    provider: 'gopay',
    initialBalance: 350_000,
    currentBalance: 350_000,
    color: '#00AED6',
    icon: 'Smartphone',
    isArchived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const CATEGORIES: Category[] = [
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
  {
    id: 'c-transport',
    bookId: 'b1',
    name: 'Transportasi',
    type: 'expense',
    icon: 'Car',
    color: '#66B2FD',
    isDefault: true,
    isArchived: false,
  },
  {
    id: 'c-shop',
    bookId: 'b1',
    name: 'Belanja',
    type: 'expense',
    icon: 'ShoppingBag',
    color: '#E59B37',
    isDefault: true,
    isArchived: false,
  },
  {
    id: 'c-salary',
    bookId: 'b1',
    name: 'Gaji',
    type: 'income',
    icon: 'Briefcase',
    color: '#3FC6A0',
    isDefault: true,
    isArchived: false,
  },
];

const HISTORY_TX: Transaction[] = [
  {
    id: 'h1',
    bookId: 'b1',
    type: 'expense',
    amount: 28_000,
    walletId: 'w-gopay',
    toWalletId: null,
    adminFee: 0,
    categoryId: 'c-food',
    date: '2026-12-01',
    time: '09:00',
    note: 'Kopi Kenangan',
    recurringRuleId: null,
    debtId: null,
    goalId: null,
    deletedAt: null,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
  },
];

const CTX: SmartParserContext = {
  bookId: 'b1',
  wallets: WALLETS,
  categories: CATEGORIES,
  transactions: HISTORY_TX,
  defaultDate: '2026-12-15',
  defaultTime: '14:30',
};

describe('smartParser arithmetic & Indonesian amount tokens', () => {
  it('evaluates quick calculator expressions safely without eval', () => {
    expect(evaluateQuickMath('15000+5000')).toBe(20_000);
    expect(evaluateQuickMath('25000*2+5000')).toBe(55_000);
    expect(evaluateQuickMath('100000/4')).toBe(25_000);
    expect(evaluateQuickMath('50.000 - 12.500')).toBe(37_500);
    expect(evaluateQuickMath('10000/0')).toBeNull();
    expect(evaluateQuickMath('alert(1)')).toBeNull();
  });

  it('parses Indonesian abbreviated and formatted numbers including decimal comma', () => {
    expect(parseIndonesianAmountToken('8,5jt')).toBe(8_500_000);
    expect(parseIndonesianAmountToken('30rb')).toBe(30_000);
    expect(parseIndonesianAmountToken('25k')).toBe(25_000);
    expect(parseIndonesianAmountToken('1.250.000')).toBe(1_250_000);
    expect(parseIndonesianAmountToken('129.000,00')).toBe(129_000);
  });

  it('preserves decimal commas like 8,5jt while splitting multi-item comma sentences', () => {
    expect(splitSmartSegments('gaji masuk 8,5jt bni')).toEqual(['gaji masuk 8,5jt bni']);
    expect(splitSmartSegments('bensin 30rb gopay, es teh 5rb tunai')).toEqual([
      'bensin 30rb gopay',
      'es teh 5rb tunai',
    ]);
  });
});

describe('smartParser natural Indonesian chat transactions', () => {
  it('parses gaji masuk 8,5jt bni into a single Rp8.500.000 income (no decimal-comma split bug)', () => {
    const parsed = parseSmartEntryText('gaji masuk 8,5jt bni', CTX);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].type).toBe('income');
    expect(parsed[0].amount).toBe(8_500_000);
    expect(parsed[0].walletId).toBe('w-bni');
    expect(parsed[0].categoryId).toBe('c-salary');
  });

  it('parses multi-item Indonesian sentences with distinct wallets and categories', () => {
    const parsed = parseSmartEntryText('bensin 30rb gopay, es teh 5rb tunai', CTX);
    expect(parsed).toHaveLength(2);

    expect(parsed[0].type).toBe('expense');
    expect(parsed[0].amount).toBe(30_000);
    expect(parsed[0].walletId).toBe('w-gopay');
    expect(parsed[0].categoryId).toBe('c-transport');

    expect(parsed[1].type).toBe('expense');
    expect(parsed[1].amount).toBe(5_000);
    expect(parsed[1].walletId).toBe('w-tunai');
    expect(parsed[1].categoryId).toBe('c-food');
  });

  it('detects wallet-to-wallet transfers cleanly', () => {
    const parsed = parseSmartEntryText('transfer 500rb bni ke gopay', CTX);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].type).toBe('transfer');
    expect(parsed[0].amount).toBe(500_000);
    expect(parsed[0].walletId).toBe('w-bni');
    expect(parsed[0].toWalletId).toBe('w-gopay');
  });
});

describe('smartParser Indonesian bank notification parser & OTP safety', () => {
  it('extracts amount, merchant, and matches wallet by last-4 digits from myBCA debit alert', () => {
    const msg =
      'myBCA: Transaksi Debit di Tokopedia sebesar Rp129.000 menggunakan kartu **** 7710 berhasil.';
    const parsed = parseBankNotificationText(msg, { ...CTX, source: 'notification' });
    expect(parsed).toHaveLength(1);
    expect(parsed[0].type).toBe('expense');
    expect(parsed[0].amount).toBe(129_000);
    expect(parsed[0].walletId).toBe('w-bca');
    expect(parsed[0].cardLastFour).toBe('7710');
    expect(parsed[0].note.toLowerCase()).toContain('tokopedia');
    expect(parsed[0].categoryId).toBe('c-shop');
  });

  it('strictly drops OTP, PIN, and verification code messages', () => {
    const otp1 = 'myBCA: Kode OTP 482910 berlaku 5 menit. Jangan berikan kode rahasia ini ke siapapun.';
    const otp2 = 'Kode verifikasi GoPay 991204 untuk masuk akun Anda.';
    const pinMsg = 'PIN transaksi Anda telah diubah pada 15/12/2026.';

    expect(parseBankNotificationText(otp1, CTX)).toHaveLength(0);
    expect(parseBankNotificationText(otp2, CTX)).toHaveLength(0);
    expect(parseBankNotificationText(pinMsg, CTX)).toHaveLength(0);
    expect(parseSmartEntryText(otp1, CTX)).toHaveLength(0);
  });

  it('deduplicates pending capture queue items in IndexedDB by deterministic fingerprint', async () => {
    const db = new TaksaDB(`TaksaPendingTest_${Date.now()}`);
    dbs.push(db);

    const parsed = parseBankNotificationText(
      'GoPay: Pembayaran QRIS di Kopi Kenangan sebesar Rp28.000 berhasil.',
      { ...CTX, source: 'paste' },
    );
    expect(parsed).toHaveLength(1);

    const firstItem = toPendingCaptureItem('b1', parsed[0]);
    const duplicateItem = toPendingCaptureItem('b1', { ...parsed[0], id: 'different-id' });

    const firstAdd = await appendPendingCaptures([firstItem], db);
    expect(firstAdd.addedCount).toBe(1);
    expect(firstAdd.items).toHaveLength(1);

    const secondAdd = await appendPendingCaptures([duplicateItem], db);
    expect(secondAdd.addedCount).toBe(0);
    expect(await readPendingCaptures(db)).toHaveLength(1);
  });
});
