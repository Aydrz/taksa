import type { Category, QuickPreset, Wallet } from '../types/finance';
import { defaultDb, type TaksaDB } from './db';
import { createId } from './defaultSeeds';

export const QUICK_PRESETS_KEY = 'quick_presets_v1';
const MAX_PRESETS_PER_BOOK = 16;

interface DefaultPresetSeed {
  label: string;
  amount: number;
  note: string;
  categoryKeywords: string[];
}

const DEFAULT_PRESET_SEEDS: DefaultPresetSeed[] = [
  {
    label: 'Parkir',
    amount: 2_000,
    note: 'Parkir',
    categoryKeywords: ['transport'],
  },
  {
    label: 'Kopi',
    amount: 22_000,
    note: 'Kopi',
    categoryKeywords: ['makan', 'minum'],
  },
  {
    label: 'Galon',
    amount: 20_000,
    note: 'Isi ulang galon',
    categoryKeywords: ['belanja', 'makan', 'tagihan'],
  },
  {
    label: 'Pertamax',
    amount: 50_000,
    note: 'Isi bensin Pertamax',
    categoryKeywords: ['transport'],
  },
];

function matchDefaultCategoryId(
  categories: Category[],
  keywords: string[],
  type: 'expense' | 'income',
): string | null {
  const active = categories.filter((c) => !c.isArchived && c.type === type);
  for (const kw of keywords) {
    const hit = active.find((c) => c.name.toLowerCase().includes(kw));
    if (hit) return hit.id;
  }
  return active[0]?.id ?? null;
}

export function buildDefaultQuickPresets(
  bookId: string,
  wallets: Wallet[],
  categories: Category[],
): QuickPreset[] {
  const defaultWalletId = wallets.find((w) => !w.isArchived)?.id ?? null;
  return DEFAULT_PRESET_SEEDS.map((seed) => ({
    id: createId(),
    bookId,
    label: seed.label,
    type: 'expense',
    amount: seed.amount,
    walletId: defaultWalletId,
    categoryId: matchDefaultCategoryId(categories, seed.categoryKeywords, 'expense'),
    note: seed.note,
  }));
}

export async function readAllQuickPresets(
  db: TaksaDB = defaultDb,
): Promise<QuickPreset[]> {
  try {
    const rec = await db.app_settings.get(QUICK_PRESETS_KEY);
    if (!Array.isArray(rec?.value)) return [];
    return (rec.value as QuickPreset[]).filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.bookId === 'string' &&
        typeof item.label === 'string' &&
        typeof item.amount === 'number' &&
        item.amount > 0,
    );
  } catch {
    return [];
  }
}

export async function writeAllQuickPresets(
  items: QuickPreset[],
  db: TaksaDB = defaultDb,
): Promise<QuickPreset[]> {
  await db.app_settings.put({ key: QUICK_PRESETS_KEY, value: items });
  return items;
}

export async function ensureBookQuickPresets(
  bookId: string,
  wallets: Wallet[],
  categories: Category[],
  db: TaksaDB = defaultDb,
): Promise<QuickPreset[]> {
  const all = await readAllQuickPresets(db);
  const existingForBook = all.filter((p) => p.bookId === bookId);
  if (existingForBook.length > 0) {
    return all;
  }
  const seeded = buildDefaultQuickPresets(bookId, wallets, categories);
  const merged = [...all, ...seeded];
  return writeAllQuickPresets(merged, db);
}

export async function addQuickPreset(
  preset: Omit<QuickPreset, 'id'>,
  db: TaksaDB = defaultDb,
): Promise<QuickPreset[]> {
  const all = await readAllQuickPresets(db);
  const bookItems = all.filter((p) => p.bookId === preset.bookId);
  const otherItems = all.filter((p) => p.bookId !== preset.bookId);
  const created: QuickPreset = {
    ...preset,
    id: createId(),
    label: preset.label.trim().slice(0, 32),
    note: (preset.note || preset.label).trim().slice(0, 80),
    amount: Math.max(1, Math.trunc(preset.amount)),
  };
  const nextBookItems = [created, ...bookItems].slice(0, MAX_PRESETS_PER_BOOK);
  return writeAllQuickPresets([...otherItems, ...nextBookItems], db);
}

export async function removeQuickPreset(
  presetId: string,
  db: TaksaDB = defaultDb,
): Promise<QuickPreset[]> {
  const all = await readAllQuickPresets(db);
  const next = all.filter((p) => p.id !== presetId);
  return writeAllQuickPresets(next, db);
}
