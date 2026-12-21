import { describe, expect, it } from 'vitest';
import {
  computeGold24kValueIdr,
  formatGoldGrams,
  GOLD_PURITY_24K,
  isGold24kWallet,
  parseGoldGramsInput,
} from '../../src/data/goldValuation';

describe('goldValuation (strict 24K / 99,9% gram helpers)', () => {
  it('parses Indonesian comma and dot decimal gram values cleanly up to 4 decimals', () => {
    expect(GOLD_PURITY_24K).toBe('24k');
    expect(parseGoldGramsInput('2,5')).toBe(2.5);
    expect(parseGoldGramsInput('0.25')).toBe(0.25);
    expect(parseGoldGramsInput('33')).toBe(33);
    expect(parseGoldGramsInput('1,23456')).toBe(1.2346);
    expect(parseGoldGramsInput('0')).toBe(0);
    expect(parseGoldGramsInput('-5')).toBe(0);
    expect(parseGoldGramsInput('abc')).toBe(0);
  });

  it('formats gram weights cleanly in Indonesian locale', () => {
    expect(formatGoldGrams(33)).toBe('33 g');
    expect(formatGoldGrams(2.5)).toBe('2,5 g');
    expect(formatGoldGrams(0.05)).toBe('0,05 g');
    expect(formatGoldGrams(0)).toBe('0 g');
  });

  it('computes exact integer Rupiah value for 24K (99,9%) gold grams * spot XAU/IDR', () => {
    expect(computeGold24kValueIdr(33, 2_208_790)).toBe(72_890_070);
    expect(computeGold24kValueIdr(0.5, 2_160_939)).toBe(1_080_470);
    expect(computeGold24kValueIdr(0, 2_160_939)).toBe(0);
    expect(computeGold24kValueIdr(10, 0)).toBe(0);
  });

  it('detects 24K gold investment wallets accurately', () => {
    expect(
      isGold24kWallet({ type: 'investment', provider: 'emas24k', goldGrams: 2.5, goldPurity: '24k' }),
    ).toBe(true);
    expect(
      isGold24kWallet({ type: 'investment', provider: 'pegadaian', goldGrams: 1, goldPurity: '24k' }),
    ).toBe(true);
    expect(
      isGold24kWallet({ type: 'investment', provider: 'bibit', goldGrams: undefined }),
    ).toBe(false);
    expect(
      isGold24kWallet({ type: 'bank', provider: 'bni', goldGrams: 2 }),
    ).toBe(false);
  });
});
