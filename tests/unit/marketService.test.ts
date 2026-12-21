import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { TaksaDB } from '../../src/data/db';
import {
  computeCrossRateToIdr,
  computeGoldIdrPerGram,
  normalizeWatchlistIds,
  readCachedMarketSnapshot,
  readWatchlist,
  TROY_OUNCE_IN_GRAMS,
  writeCachedMarketSnapshot,
  writeWatchlist,
} from '../../src/data/marketService';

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

describe('marketService math & watchlist persistence', () => {
  it('computes exact XAU/IDR per gram from XAU/USD and USD/IDR', () => {
    const perGram = computeGoldIdrPerGram(3652.8, 18420);
    expect(perGram).toBe(Math.round((3652.8 * 18420) / TROY_OUNCE_IN_GRAMS));
    expect(computeGoldIdrPerGram(0, 18420)).toBe(0);
    expect(computeGoldIdrPerGram(-10, 18420)).toBe(0);
  });

  it('computes cross FX rates accurately including per-100 JPY scaling', () => {
    expect(computeCrossRateToIdr(18420, 1.3017, 1)).toBe(Math.round(18420 / 1.3017));
    expect(computeCrossRateToIdr(18420, 161.5, 100)).toBe(Math.round((18420 / 161.5) * 100));
    expect(computeCrossRateToIdr(18420, 0, 1)).toBe(0);
  });

  it('normalizes watchlist IDs, pins xau-idr, and strips unknown entries', () => {
    const normalized = normalizeWatchlistIds(['btc-idr', 'invalid-coin', 'btc-idr', 'usd-idr']);
    expect(normalized).toEqual(['xau-idr', 'btc-idr', 'usd-idr']);
  });

  it('persists custom market watchlist and cached snapshot in IndexedDB', async () => {
    const db = new TaksaDB(`TaksaMarketTest_${Date.now()}`);
    dbs.push(db);

    await writeWatchlist(['xau-idr', 'usd-idr', 'sol-idr'], db);
    expect(await readWatchlist(db)).toEqual(['xau-idr', 'usd-idr', 'sol-idr']);

    const snap = {
      quotes: {
        'xau-idr': {
          id: 'xau-idr',
          priceIdr: 2_163_245,
          priceUsd: 3652.8,
          sourceLabel: 'Gold-API x Kurs USD/IDR',
          updatedAt: '2026-12-21T07:08:00.000Z',
        },
      },
      usdIdrRate: 18420,
      xauUsdPerOz: 3652.8,
      updatedAt: '2026-12-21T07:08:00.000Z',
      sources: ['Gold-API', 'ExchangeRate-API'],
    };
    await writeCachedMarketSnapshot(snap, db);
    const loaded = await readCachedMarketSnapshot(db);
    expect(loaded?.quotes['xau-idr']?.priceIdr).toBe(2_163_245);
    expect(loaded?.usdIdrRate).toBe(18420);
  });
});
