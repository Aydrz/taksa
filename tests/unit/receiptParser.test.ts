import { describe, expect, it } from 'vitest';
import { parseOcrCurrencyToken, parseReceiptOcrText } from '../../src/data/receiptParser';
import type { SmartParserContext } from '../../src/data/smartParser';
import type { Category, Wallet } from '../../src/types/finance';

const WALLETS: Wallet[] = [
  {
    id: 'w-tunai',
    bookId: 'b1',
    name: 'Tunai',
    type: 'cash',
    provider: 'cash',
    initialBalance: 300_000,
    currentBalance: 300_000,
    color: '#3FC6A0',
    icon: 'Banknote',
    isArchived: false,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'w-gopay',
    bookId: 'b1',
    name: 'GoPay',
    type: 'ewallet',
    provider: 'gopay',
    initialBalance: 250_000,
    currentBalance: 250_000,
    color: '#00AED6',
    icon: 'Smartphone',
    isArchived: false,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'w-bca',
    bookId: 'b1',
    name: 'BCA Utama',
    type: 'bank',
    provider: 'bca',
    lastFour: '7710',
    initialBalance: 2_000_000,
    currentBalance: 2_000_000,
    color: '#0066AE',
    icon: 'Landmark',
    isArchived: false,
    createdAt: '',
    updatedAt: '',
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
];

const CTX: SmartParserContext = {
  bookId: 'b1',
  wallets: WALLETS,
  categories: CATEGORIES,
  defaultDate: '2026-12-21',
  defaultTime: '15:00',
};

describe('receiptParser Indonesian OCR extraction', () => {
  it('normalizes noisy OCR currency strings accurately and rejects barcodes/leading-zero IDs', () => {
    expect(parseOcrCurrencyToken('Rp 45.O00')).toBe(45_000);
    expect(parseOcrCurrencyToken('Rp. 129,500,-')).toBe(129_500);
    expect(parseOcrCurrencyToken('IDR 87.500,00')).toBe(87_500);
    expect(parseOcrCurrencyToken('Rp 45 000')).toBe(45_000);
    expect(parseOcrCurrencyToken('25000')).toBe(25_000);
    expect(parseOcrCurrencyToken('0048219')).toBeNull();
    expect(parseOcrCurrencyToken('08123456')).toBeNull();
    expect(parseOcrCurrencyToken('89927611')).toBeNull();
  });

  it('extracts Indomaret TOTAL BELANJA while ignoring TUNAI and KEMBALI', () => {
    const ocr = [
      'PT INDOMARCO PRISMATAMA',
      'INDOMARET A. YANI KM 4',
      '20/12/2026 14:22  KASIR: RINA',
      'AQUA 600ML        2    8.000',
      'ROTI TAWAR        1   18.500',
      'SUBTOTAL              26.500',
      'DISKON                 2.000',
      'TOTAL BELANJA         24.500',
      'TUNAI                 50.000',
      'KEMBALI               25.500',
    ].join('\n');

    const res = parseReceiptOcrText(ocr, CTX);
    expect(res.merchant).toBe('Indomaret');
    expect(res.amount).toBe(24_500);
    expect(res.date).toBe('2026-12-20');
    expect(res.time).toBe('14:22');
    expect(res.walletId).toBe('w-tunai');
    expect(res.categoryId).toBe('c-shop');
    expect(res.confidence).toBe('high');
  });

  it('handles split-line GRAND TOTAL with OCR O/0 typo and GoPay QRIS inference', () => {
    const ocr = [
      'KOPI KENANGAN',
      '18 Des 2026 09:15',
      '1x Kopi Kenangan Mantan  22.000',
      '1x Roti Bakar            23.000',
      'GRAND TOTAL',
      'Rp 45.O00',
      'Pembayaran via QRIS GoPay',
    ].join('\n');

    const res = parseReceiptOcrText(ocr, CTX);
    expect(res.merchant).toBe('Kopi Kenangan');
    expect(res.amount).toBe(45_000);
    expect(res.date).toBe('2026-12-18');
    expect(res.time).toBe('09:15');
    expect(res.walletId).toBe('w-gopay');
    expect(res.categoryId).toBe('c-food');
    expect(res.confidence).toBe('high');
  });

  it('matches SPBU Pertamina receipt with BCA card last-4 digits and Transportasi category', () => {
    const ocr = [
      'SPBU PERTAMINA 64.702.01',
      '2026-12-21 08:05',
      'PERTAMAX 5.00 L',
      'TOTAL BAYAR : Rp 68.500',
      'DEBIT BCA **** 7710',
    ].join('\n');

    const res = parseReceiptOcrText(ocr, CTX);
    expect(res.merchant).toBe('SPBU Pertamina');
    expect(res.amount).toBe(68_500);
    expect(res.walletId).toBe('w-bca');
    expect(res.categoryId).toBe('c-transport');
    expect(res.confidence).toBe('high');
  });

  it('falls back to largest plausible amount when TOTAL keyword is missing', () => {
    const ocr = [
      'WARUNG SOTO BANJAR',
      'TELP 08123456789',
      'SOTO AYAM     22.000',
      'ES JERUK       6.000',
      'RP 28.000',
      'KEMBALI       22.000',
    ].join('\n');

    const res = parseReceiptOcrText(ocr, CTX);
    expect(res.merchant).toBe('Warung Soto Banjar');
    expect(res.amount).toBe(28_000);
    expect(res.confidence).toBe('medium');
  });

  it('extracts Alfamart Total Item row while ignoring barcodes, receipt IDs, and item count', () => {
    const ocr = [
      'PT SUMBER ALFARIA TRIJAYA TBK',
      'ALFAMART VETERAN BANJARMASIN',
      'NO. 0048219   21/12/2026 11:05',
      '89927611 AQUA 600ML   8.000',
      '89910021 ROTI SARI   18.500',
      'Total Item   3     24.500',
      'Total Disc          2.000',
      'Tunai              50.000',
      'Kembalian          25.500',
    ].join('\n');

    const res = parseReceiptOcrText(ocr, CTX);
    expect(res.merchant).toBe('Alfamart');
    expect(res.amount).toBe(24_500);
    expect(res.confidence).toBe('high');
    expect(res.detectedItems.length).toBeGreaterThanOrEqual(2);
  });

  it('recovers exact total from TUNAI minus KEMBALI when TOTAL line is damaged on faded paper', () => {
    const ocr = [
      'WARUNG KOPI KITA',
      'KOPI SUSU AREN    18.000',
      'PISANG GORENG      6.500',
      'T0T#@!            ',
      'TUNAI             50.000',
      'KEMBALI           25.500',
    ].join('\n');

    const res = parseReceiptOcrText(ocr, CTX);
    expect(res.merchant).toBe('Warung Kopi Kita');
    expect(res.amount).toBe(24_500);
    expect(res.confidence).toBe('high');
  });

  it('parses GoPay QRIS screenshot cleanly without picking status bar or "Pembayaran Berhasil" as merchant', () => {
    const ocr = [
      '19:15  4G LTE 82%',
      'Pembayaran Berhasil',
      'Rp 35.000',
      'Merchant',
      'Warung Bakso Mas Budi',
      '21 Des 2026 19:14',
      'Biaya Admin   Rp 0',
      'Metode Pembayaran   GoPay',
      'ID Transaksi  GP20261221998812',
    ].join('\n');

    const res = parseReceiptOcrText(ocr, CTX);
    expect(res.merchant).toBe('Warung Bakso Mas Budi');
    expect(res.note).toBe('Warung Bakso Mas Budi');
    expect(res.amount).toBe(35_000);
    expect(res.type).toBe('expense');
    expect(res.walletId).toBe('w-gopay');
    expect(res.categoryId).toBe('c-food');
    expect(res.date).toBe('2026-12-21');
    expect(res.time).toBe('19:14');
    expect(res.confidence).toBe('high');
  });

  it('detects income transfer proof and uses clean item name when receipt header is missing', () => {
    const incomeOcr = [
      'Transfer Masuk Berhasil',
      'Rp 1.500.000',
      'Pengirim: PT Maju Jaya',
      'BCA **** 7710',
    ].join('\n');
    const inc = parseReceiptOcrText(incomeOcr, CTX);
    expect(inc.type).toBe('income');
    expect(inc.amount).toBe(1_500_000);
    expect(inc.walletId).toBe('w-bca');
    expect(inc.confidence).toBe('high');

    const itemOnlyOcr = [
      '21/12/2026 16:40',
      '1x PERTAMAX   30.000',
      'TOTAL   30.000',
    ].join('\n');
    const itemOnly = parseReceiptOcrText(itemOnlyOcr, CTX);
    expect(itemOnly.amount).toBe(30_000);
    expect(itemOnly.note).toBe('Pertamax');
    expect(itemOnly.categoryId).toBe('c-transport');
  });
});
