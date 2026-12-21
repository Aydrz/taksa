import type { Wallet } from '../types/finance';

export const GOLD_PURITY_24K = '24k' as const;
export const GOLD_PURITY_LABEL = '24K (99,9%)';

/**
 * Parses a decimal gold weight string in grams (accepts Indonesian comma "2,5" or dot "2.5").
 * Returns a positive number rounded to at most 4 decimal places, or 0 when invalid.
 */
export function parseGoldGramsInput(raw: string): number {
  const cleaned = raw
    .trim()
    .replace(/\s+/g, '')
    .replace(/gram|gr|g$/i, '')
    .replace(',', '.');
  if (!cleaned || !/^\d+(?:\.\d*)?$/.test(cleaned)) {
    return 0;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  const rounded = Math.round(value * 10_000) / 10_000;
  return rounded > 0 ? rounded : 0;
}

/**
 * Formats a gram amount cleanly for Indonesian UI (e.g. 33 -> "33 g", 2.5 -> "2,5 g").
 */
export function formatGoldGrams(grams: number, masked = false): string {
  if (masked) return '••• g';
  if (!Number.isFinite(grams) || grams <= 0) return '0 g';
  const rounded = Math.round(grams * 10_000) / 10_000;
  const formatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  }).format(rounded);
  return `${formatted} g`;
}

/**
 * Computes exact integer Rupiah value for 24K (99,9%) gold: grams * spot XAU/IDR per gram.
 */
export function computeGold24kValueIdr(grams: number, spotIdrPerGram: number): number {
  if (
    !Number.isFinite(grams) ||
    !Number.isFinite(spotIdrPerGram) ||
    grams <= 0 ||
    spotIdrPerGram <= 0
  ) {
    return 0;
  }
  return Math.round(grams * spotIdrPerGram);
}

/**
 * Returns true when a wallet is a 24K (99,9%) gold investment wallet with a positive gram balance.
 */
export function isGold24kWallet(
  wallet: Pick<Wallet, 'type' | 'goldGrams' | 'goldPurity' | 'provider'>,
): boolean {
  return (
    wallet.type === 'investment' &&
    typeof wallet.goldGrams === 'number' &&
    Number.isFinite(wallet.goldGrams) &&
    wallet.goldGrams > 0
  );
}
