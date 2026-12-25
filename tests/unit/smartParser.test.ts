import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { TaksaDB } from '../../src/data/db';
import {
  appendPendingCaptures,
  cleanTransactionName,
  evaluateQuickMath,
  inferDefiniteTypeFromKeywords,
  parseBankNotificationText,
  parseIndonesianAmountToken,
  parseSmartEntryText,
  readPendingCaptures,
  splitSmartSegments,
  toPendingCaptureItem,
  type SmartParserContext,
} from '../../src/data/smartParser';
import { parsePlanQuickLines } from '../../src/data/planService';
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
  it('parses gaji masuk 8,5jt bni into a single Rp8.500.000 income with clean item-only note', () => {
    const parsed = parseSmartEntryText('gaji masuk 8,5jt bni', CTX);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].type).toBe('income');
    expect(parsed[0].amount).toBe(8_500_000);
    expect(parsed[0].walletId).toBe('w-bni');
    expect(parsed[0].categoryId).toBe('c-salary');
    expect(parsed[0].note).toBe('Gaji');
  });

  it('strips direction and action wrappers so note keeps only the clean item or transaction name', () => {
    const exp1 = parseSmartEntryText('uang keluar beli bensin pertamax 30rb gopay', CTX);
    expect(exp1).toHaveLength(1);
    expect(exp1[0].type).toBe('expense');
    expect(exp1[0].amount).toBe(30_000);
    expect(exp1[0].walletId).toBe('w-gopay');
    expect(exp1[0].categoryId).toBe('c-transport');
    expect(exp1[0].note).toBe('Bensin pertamax');

    const exp2 = parseSmartEntryText('pengeluaran 50rb pakai gopay untuk beli galon', CTX);
    expect(exp2).toHaveLength(1);
    expect(exp2[0].type).toBe('expense');
    expect(exp2[0].walletId).toBe('w-gopay');
    expect(exp2[0].categoryId).toBe('c-shop');
    expect(exp2[0].note).toBe('Galon');

    const expGift = parseSmartEntryText('uang keluar beli hadiah ibu 200rb bca', CTX);
    expect(expGift).toHaveLength(1);
    expect(expGift[0].type).toBe('expense');
    expect(expGift[0].note).toBe('Hadiah ibu');

    const inc1 = parseSmartEntryText('uang masuk gaji bulanan 8,5jt ke rekening bni', CTX);
    expect(inc1).toHaveLength(1);
    expect(inc1[0].type).toBe('income');
    expect(inc1[0].walletId).toBe('w-bni');
    expect(inc1[0].categoryId).toBe('c-salary');
    expect(inc1[0].note).toBe('Gaji bulanan');

    const inc2 = parseSmartEntryText('pemasukan dari jualan sepatu 250rb', CTX);
    expect(inc2).toHaveLength(1);
    expect(inc2[0].type).toBe('income');
    expect(inc2[0].note).toBe('Jualan sepatu');

    const incSaku = parseSmartEntryText('terima uang saku 100rb tunai', CTX);
    expect(incSaku).toHaveLength(1);
    expect(incSaku[0].type).toBe('income');
    expect(incSaku[0].note).toBe('Uang saku');

    const incBayaran = parseSmartEntryText('bayaran proyek 1jt bca', CTX);
    expect(incBayaran).toHaveLength(1);
    expect(incBayaran[0].type).toBe('income');
    expect(incBayaran[0].note).toBe('Bayaran proyek');

    const pureIncome = parseSmartEntryText('gaji 8,5jt bni', CTX);
    expect(pureIncome).toHaveLength(1);
    expect(pureIncome[0].type).toBe('income');
    expect(pureIncome[0].note).toBe('Gaji');

    expect(cleanTransactionName('uang keluar bayar listrik PLN', '')).toBe('Listrik PLN');
  });

  it('does not confuse "dana keluar" or "kas keluar" phrases with DANA or Cash wallets', () => {
    const walletsWithDana: Wallet[] = [
      ...WALLETS,
      {
        id: 'w-dana',
        bookId: 'b1',
        name: 'DANA',
        type: 'ewallet',
        provider: 'dana',
        initialBalance: 100_000,
        currentBalance: 100_000,
        color: '#118EEA',
        icon: 'Smartphone',
        isArchived: false,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    const parsed = parseSmartEntryText('dana keluar beli kopi 25rb gopay', {
      ...CTX,
      wallets: walletsWithDana,
    });
    expect(parsed).toHaveLength(1);
    expect(parsed[0].type).toBe('expense');
    expect(parsed[0].walletId).toBe('w-gopay');
    expect(parsed[0].note).toBe('Kopi');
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

  it('enforces definite rules: gaji (and variants) is always income and beli (and variants) is always expense', () => {
    // Definite income for gaji even alongside payment/shopping words or Indonesian suffixes
    const gajiCases = [
      'gaji 5jt bni',
      'gajian 5jt bni',
      'gajiku bulan ini 4,5jt bca',
      'pembayaran gaji 6jt bca',
      'bayar gaji 5jt bni',
      'gaji buat belanja bulanan 4jt bni',
      'uang keluar gaji 5jt bni',
      'salary 8jt bni',
    ];
    for (const text of gajiCases) {
      const parsed = parseSmartEntryText(text, CTX);
      expect(parsed, `failed for "${text}"`).toHaveLength(1);
      expect(parsed[0].type, `expected income for "${text}"`).toBe('income');
      expect(parsed[0].categoryId, `expected salary category for "${text}"`).toBe('c-salary');
    }

    // Bank notification mentioning "Pembayaran gaji" must also be income
    const salaryNotif = parseBankNotificationText(
      'myBCA: Pembayaran gaji bulan Desember sebesar Rp5.000.000 berhasil.',
      { ...CTX, source: 'notification' },
    );
    expect(salaryNotif).toHaveLength(1);
    expect(salaryNotif[0].type).toBe('income');

    // Definite expense for beli even alongside income-like words ("diterima", "hadiah", "bonus", "cashback", "masuk")
    const beliCases = [
      'beli kopi 25rb gopay',
      'beliin ibu hadiah 150rb bca',
      'belikan kado bonus 100rb tunai',
      'pembelian pulsa diterima 50rb gopay',
      'beli paket dapat cashback 100rb gopay',
      'uang masuk beli bensin 30rb gopay',
      'dibeli sepatu 300rb bca',
      'beli tiket masuk 50rb tunai',
    ];
    for (const text of beliCases) {
      const parsed = parseSmartEntryText(text, CTX);
      expect(parsed, `failed for "${text}"`).toHaveLength(1);
      expect(parsed[0].type, `expected expense for "${text}"`).toBe('expense');
    }

    // Both present in one phrase: leading action/subject wins
    expect(inferDefiniteTypeFromKeywords('beli kopi pakai uang gaji 25rb')).toBe('expense');
    expect(inferDefiniteTypeFromKeywords('gaji buat beli kebutuhan 5jt')).toBe('income');

    // Works seamlessly in Plans quick lines (auto mode)
    const planItems = parsePlanQuickLines('gajian 5jt bni, beli beras 250rb', CTX, 'auto');
    expect(planItems).toHaveLength(2);
    expect(planItems[0].kind).toBe('income');
    expect(planItems[1].kind).toBe('expense');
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
