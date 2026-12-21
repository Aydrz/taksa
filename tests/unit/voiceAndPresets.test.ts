import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { TaksaDB } from '../../src/data/db';
import {
  addQuickPreset,
  ensureBookQuickPresets,
  removeQuickPreset,
} from '../../src/data/quickPresets';
import { parseSmartEntryText } from '../../src/data/smartParser';
import { normalizeSpokenIndonesianFinanceText } from '../../src/utils/voiceLedger';
import type { Category, Wallet } from '../../src/types/finance';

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
    initialBalance: 200_000,
    currentBalance: 200_000,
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
    initialBalance: 300_000,
    currentBalance: 300_000,
    color: '#00AED6',
    icon: 'Smartphone',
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

describe('voiceLedger Indonesian spoken transcript normalization', () => {
  it('converts spoken multi-item Indonesian numbers into smartParser-ready transactions', () => {
    const normalized = normalizeSpokenIndonesianFinanceText(
      'bensin tiga puluh ribu gopay terus es teh lima ribu tunai',
    );
    expect(normalized).toBe('bensin 30000 gopay, es teh 5000 tunai');

    const parsed = parseSmartEntryText(normalized, {
      bookId: 'b1',
      wallets: WALLETS,
      categories: CATEGORIES,
      defaultDate: '2026-12-21',
      defaultTime: '16:30',
    });
    expect(parsed).toHaveLength(2);
    expect(parsed[0].amount).toBe(30_000);
    expect(parsed[0].walletId).toBe('w-gopay');
    expect(parsed[0].categoryId).toBe('c-transport');
    expect(parsed[1].amount).toBe(5_000);
    expect(parsed[1].walletId).toBe('w-tunai');
    expect(parsed[1].categoryId).toBe('c-food');
  });

  it('normalizes spoken decimal millions cleanly without comma-split distortion', () => {
    expect(normalizeSpokenIndonesianFinanceText('gaji masuk 8 koma 5 juta')).toBe(
      'gaji masuk 8,5jt',
    );
    expect(normalizeSpokenIndonesianFinanceText('gaji masuk delapan koma lima juta')).toBe(
      'gaji masuk 8,5jt',
    );
    expect(normalizeSpokenIndonesianFinanceText('kopi 25 ribu rupiah gopay')).toBe(
      'kopi 25rb gopay',
    );

    const parsed = parseSmartEntryText(
      normalizeSpokenIndonesianFinanceText('gaji masuk delapan koma lima juta'),
      {
        bookId: 'b1',
        wallets: WALLETS,
        categories: CATEGORIES,
        defaultDate: '2026-12-21',
        defaultTime: '09:00',
      },
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0].type).toBe('income');
    expect(parsed[0].amount).toBe(8_500_000);
  });
});

describe('quickPresets IndexedDB seeding & CRUD', () => {
  it('seeds default Indonesian presets per book and supports add/remove', async () => {
    const db = new TaksaDB(`TaksaPresetTest_${Date.now()}`);
    dbs.push(db);

    const seeded = await ensureBookQuickPresets('b1', WALLETS, CATEGORIES, db);
    expect(seeded).toHaveLength(4);
    expect(seeded.map((p) => p.label)).toEqual(['Parkir', 'Kopi', 'Galon', 'Pertamax']);
    expect(seeded[0].categoryId).toBe('c-transport');

    const afterAdd = await addQuickPreset(
      {
        bookId: 'b1',
        label: 'Cuci Motor',
        type: 'expense',
        amount: 25_000,
        walletId: 'w-tunai',
        categoryId: 'c-transport',
        note: 'Cuci motor',
      },
      db,
    );
    expect(afterAdd).toHaveLength(5);
    expect(afterAdd[0].label).toBe('Cuci Motor');

    const afterRemove = await removeQuickPreset(afterAdd[0].id, db);
    expect(afterRemove).toHaveLength(4);
  });
});
