import { defaultDb, type TaksaDB } from './db';

export type MarketCategory = 'metal' | 'forex' | 'crypto';

export interface MarketAssetMeta {
  id: string;
  symbol: string;
  pairLabel: string;
  name: string;
  unitLabel: string;
  category: MarketCategory;
  defaultSelected?: boolean;
  decimals?: number;
}

export interface MarketQuote {
  id: string;
  priceIdr: number;
  priceUsd?: number;
  change24hPct?: number | null;
  sourceLabel: string;
  updatedAt: string;
}

export interface MarketSnapshot {
  quotes: Record<string, MarketQuote>;
  usdIdrRate: number | null;
  xauUsdPerOz: number | null;
  updatedAt: string;
  sources: string[];
  isFallback?: boolean;
}

export const TROY_OUNCE_IN_GRAMS = 31.1034768;
export const MARKET_WATCHLIST_KEY = 'market_watchlist_v1';
export const MARKET_SNAPSHOT_KEY = 'market_snapshot_cache_v1';
const LOCAL_WATCHLIST_LS = 'taksa_market_watchlist_v1';
const LOCAL_SNAPSHOT_LS = 'taksa_market_snapshot_v1';

export const MARKET_CATALOG: readonly MarketAssetMeta[] = [
  {
    id: 'xau-idr',
    symbol: 'XAU',
    pairLabel: 'XAU/IDR',
    name: 'Emas Spot',
    unitLabel: '/gram',
    category: 'metal',
    defaultSelected: true,
  },
  {
    id: 'xag-idr',
    symbol: 'XAG',
    pairLabel: 'XAG/IDR',
    name: 'Perak Spot',
    unitLabel: '/gram',
    category: 'metal',
  },
  {
    id: 'usd-idr',
    symbol: 'USD',
    pairLabel: 'USD/IDR',
    name: 'Dolar AS',
    unitLabel: 'per 1 USD',
    category: 'forex',
    defaultSelected: true,
  },
  {
    id: 'sgd-idr',
    symbol: 'SGD',
    pairLabel: 'SGD/IDR',
    name: 'Dolar Singapura',
    unitLabel: 'per 1 SGD',
    category: 'forex',
    defaultSelected: true,
  },
  {
    id: 'eur-idr',
    symbol: 'EUR',
    pairLabel: 'EUR/IDR',
    name: 'Euro',
    unitLabel: 'per 1 EUR',
    category: 'forex',
  },
  {
    id: 'jpy-idr',
    symbol: 'JPY',
    pairLabel: 'JPY/IDR',
    name: 'Yen Jepang',
    unitLabel: 'per 100 JPY',
    category: 'forex',
  },
  {
    id: 'myr-idr',
    symbol: 'MYR',
    pairLabel: 'MYR/IDR',
    name: 'Ringgit Malaysia',
    unitLabel: 'per 1 MYR',
    category: 'forex',
  },
  {
    id: 'sar-idr',
    symbol: 'SAR',
    pairLabel: 'SAR/IDR',
    name: 'Riyal Saudi',
    unitLabel: 'per 1 SAR',
    category: 'forex',
  },
  {
    id: 'aud-idr',
    symbol: 'AUD',
    pairLabel: 'AUD/IDR',
    name: 'Dolar Australia',
    unitLabel: 'per 1 AUD',
    category: 'forex',
  },
  {
    id: 'btc-idr',
    symbol: 'BTC',
    pairLabel: 'BTC/IDR',
    name: 'Bitcoin',
    unitLabel: 'per 1 BTC',
    category: 'crypto',
    defaultSelected: true,
  },
  {
    id: 'eth-idr',
    symbol: 'ETH',
    pairLabel: 'ETH/IDR',
    name: 'Ethereum',
    unitLabel: 'per 1 ETH',
    category: 'crypto',
    defaultSelected: true,
  },
  {
    id: 'sol-idr',
    symbol: 'SOL',
    pairLabel: 'SOL/IDR',
    name: 'Solana',
    unitLabel: 'per 1 SOL',
    category: 'crypto',
  },
  {
    id: 'usdt-idr',
    symbol: 'USDT',
    pairLabel: 'USDT/IDR',
    name: 'Tether USD',
    unitLabel: 'per 1 USDT',
    category: 'crypto',
  },
  {
    id: 'paxg-idr',
    symbol: 'PAXG',
    pairLabel: 'PAXG/IDR',
    name: 'PAX Gold (Token)',
    unitLabel: '/gram',
    category: 'crypto',
  },
] as const;

export const DEFAULT_WATCHLIST_IDS: string[] = MARKET_CATALOG.filter((m) => m.defaultSelected).map(
  (m) => m.id,
);

const VALID_MARKET_IDS = new Set(MARKET_CATALOG.map((m) => m.id));

export function normalizeWatchlistIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [...DEFAULT_WATCHLIST_IDS];
  const deduped: string[] = [];
  for (const raw of ids) {
    if (typeof raw === 'string' && VALID_MARKET_IDS.has(raw) && !deduped.includes(raw)) {
      deduped.push(raw);
    }
  }
  if (!deduped.includes('xau-idr')) {
    deduped.unshift('xau-idr');
  }
  return deduped.length > 0 ? deduped : [...DEFAULT_WATCHLIST_IDS];
}

export function computeGoldIdrPerGram(xauUsdPerOz: number, usdIdrRate: number): number {
  if (!Number.isFinite(xauUsdPerOz) || !Number.isFinite(usdIdrRate) || xauUsdPerOz <= 0 || usdIdrRate <= 0) {
    return 0;
  }
  return Math.round((xauUsdPerOz * usdIdrRate) / TROY_OUNCE_IN_GRAMS);
}

export function computeCrossRateToIdr(
  usdIdrRate: number,
  usdToTargetRate: number,
  unitMultiplier = 1,
): number {
  if (
    !Number.isFinite(usdIdrRate) ||
    !Number.isFinite(usdToTargetRate) ||
    usdIdrRate <= 0 ||
    usdToTargetRate <= 0
  ) {
    return 0;
  }
  return Math.round((usdIdrRate / usdToTargetRate) * unitMultiplier);
}

export function readWatchlistSync(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_WATCHLIST_LS);
    if (!raw) return [...DEFAULT_WATCHLIST_IDS];
    return normalizeWatchlistIds(JSON.parse(raw));
  } catch {
    return [...DEFAULT_WATCHLIST_IDS];
  }
}

export async function readWatchlist(db: TaksaDB = defaultDb): Promise<string[]> {
  try {
    const rec = await db.app_settings.get(MARKET_WATCHLIST_KEY);
    if (rec?.value) {
      return normalizeWatchlistIds(rec.value);
    }
  } catch {
    // Fall back to localStorage.
  }
  return readWatchlistSync();
}

export async function writeWatchlist(
  ids: string[],
  db: TaksaDB = defaultDb,
): Promise<string[]> {
  const normalized = normalizeWatchlistIds(ids);
  try {
    localStorage.setItem(LOCAL_WATCHLIST_LS, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors.
  }
  try {
    await db.app_settings.put({ key: MARKET_WATCHLIST_KEY, value: normalized });
  } catch {
    // Ignore Dexie fallback errors in private contexts.
  }
  return normalized;
}

export function readCachedMarketSnapshotSync(): MarketSnapshot | null {
  try {
    const raw = localStorage.getItem(LOCAL_SNAPSHOT_LS);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MarketSnapshot;
    if (parsed && typeof parsed === 'object' && parsed.quotes && typeof parsed.updatedAt === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function readCachedMarketSnapshot(
  db: TaksaDB = defaultDb,
): Promise<MarketSnapshot | null> {
  try {
    const rec = await db.app_settings.get(MARKET_SNAPSHOT_KEY);
    const val = rec?.value as MarketSnapshot | undefined;
    if (val && typeof val === 'object' && val.quotes && typeof val.updatedAt === 'string') {
      return val;
    }
  } catch {
    // Fall back to localStorage.
  }
  return readCachedMarketSnapshotSync();
}

export async function writeCachedMarketSnapshot(
  snapshot: MarketSnapshot,
  db: TaksaDB = defaultDb,
): Promise<void> {
  try {
    localStorage.setItem(LOCAL_SNAPSHOT_LS, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors.
  }
  try {
    await db.app_settings.put({ key: MARKET_SNAPSHOT_KEY, value: snapshot });
  } catch {
    // Ignore Dexie fallback errors.
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

interface GoldApiResponse {
  price?: number;
  updatedAt?: string;
}

interface OpenErApiResponse {
  result?: string;
  rates?: Record<string, number>;
}

interface CoinGeckoSimpleResponse {
  [id: string]: {
    idr?: number;
    usd?: number;
    idr_24h_change?: number;
  };
}

/**
 * Fetches live spot XAU/IDR, XAG/IDR, major FX rates, and top crypto IDR quotes
 * using free public keyless CORS-enabled endpoints, merging with previous cached quotes on partial failures.
 */
export async function fetchRealtimeMarkets(
  previousSnapshot?: MarketSnapshot | null,
): Promise<MarketSnapshot> {
  const nowIso = new Date().toISOString();
  const [xauRes, xagRes, fxRes, cgRes] = await Promise.allSettled([
    fetchJsonWithTimeout<GoldApiResponse>('https://api.gold-api.com/price/XAU', 7500),
    fetchJsonWithTimeout<GoldApiResponse>('https://api.gold-api.com/price/XAG', 7500),
    fetchJsonWithTimeout<OpenErApiResponse>('https://open.er-api.com/v6/latest/USD', 7500),
    fetchJsonWithTimeout<CoinGeckoSimpleResponse>(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,tether,pax-gold&vs_currencies=idr,usd&include_24hr_change=true',
      7500,
    ),
  ]);

  const quotes: Record<string, MarketQuote> = previousSnapshot?.quotes
    ? { ...previousSnapshot.quotes }
    : {};
  const sources: string[] = [];

  const cgData = cgRes.status === 'fulfilled' ? cgRes.value : null;
  const fxData = fxRes.status === 'fulfilled' && fxRes.value.rates ? fxRes.value.rates : null;
  const xauData = xauRes.status === 'fulfilled' ? xauRes.value : null;
  const xagData = xagRes.status === 'fulfilled' ? xagRes.value : null;

  // Resolve USD/IDR rate from open.er-api.com (fallback: CoinGecko USDT/IDR)
  let usdIdrRate: number | null =
    fxData && typeof fxData.IDR === 'number' && fxData.IDR > 0
      ? fxData.IDR
      : cgData?.tether?.idr && cgData.tether.idr > 0
        ? cgData.tether.idr
        : previousSnapshot?.usdIdrRate ?? null;

  if (fxData && typeof fxData.IDR === 'number' && fxData.IDR > 0) {
    sources.push('ExchangeRate-API');
    quotes['usd-idr'] = {
      id: 'usd-idr',
      priceIdr: Math.round(fxData.IDR),
      priceUsd: 1,
      sourceLabel: 'ExchangeRate-API',
      updatedAt: nowIso,
    };

    const fxSpecs: Array<{ id: string; code: string; mult: number }> = [
      { id: 'sgd-idr', code: 'SGD', mult: 1 },
      { id: 'eur-idr', code: 'EUR', mult: 1 },
      { id: 'jpy-idr', code: 'JPY', mult: 100 },
      { id: 'myr-idr', code: 'MYR', mult: 1 },
      { id: 'sar-idr', code: 'SAR', mult: 1 },
      { id: 'aud-idr', code: 'AUD', mult: 1 },
    ];
    for (const spec of fxSpecs) {
      const rate = fxData[spec.code];
      if (typeof rate === 'number' && rate > 0) {
        quotes[spec.id] = {
          id: spec.id,
          priceIdr: computeCrossRateToIdr(fxData.IDR, rate, spec.mult),
          sourceLabel: 'ExchangeRate-API',
          updatedAt: nowIso,
        };
      }
    }
  }

  let xauUsdPerOz: number | null =
    typeof xauData?.price === 'number' && xauData.price > 0
      ? xauData.price
      : previousSnapshot?.xauUsdPerOz ?? null;

  if (typeof xauData?.price === 'number' && xauData.price > 0 && usdIdrRate && usdIdrRate > 0) {
    sources.push('Gold-API');
    quotes['xau-idr'] = {
      id: 'xau-idr',
      priceIdr: computeGoldIdrPerGram(xauData.price, usdIdrRate),
      priceUsd: xauData.price,
      change24hPct:
        typeof cgData?.['pax-gold']?.idr_24h_change === 'number'
          ? cgData['pax-gold'].idr_24h_change
          : null,
      sourceLabel: 'Gold-API x Kurs USD/IDR',
      updatedAt: xauData.updatedAt || nowIso,
    };
  } else if (cgData?.['pax-gold']?.idr && cgData['pax-gold'].idr > 0) {
    // Fallback if Gold-API is temporarily unreachable
    xauUsdPerOz = cgData['pax-gold'].usd ?? xauUsdPerOz;
    quotes['xau-idr'] = {
      id: 'xau-idr',
      priceIdr: Math.round(cgData['pax-gold'].idr / TROY_OUNCE_IN_GRAMS),
      priceUsd: cgData['pax-gold'].usd,
      change24hPct: cgData['pax-gold'].idr_24h_change ?? null,
      sourceLabel: 'CoinGecko PAXG (Cadangan)',
      updatedAt: nowIso,
    };
  }

  if (typeof xagData?.price === 'number' && xagData.price > 0 && usdIdrRate && usdIdrRate > 0) {
    quotes['xag-idr'] = {
      id: 'xag-idr',
      priceIdr: computeGoldIdrPerGram(xagData.price, usdIdrRate),
      priceUsd: xagData.price,
      sourceLabel: 'Gold-API x Kurs USD/IDR',
      updatedAt: xagData.updatedAt || nowIso,
    };
  }

  if (cgData) {
    sources.push('CoinGecko');
    const cgMap: Array<{ id: string; cgKey: string; divideTroyOz?: boolean }> = [
      { id: 'btc-idr', cgKey: 'bitcoin' },
      { id: 'eth-idr', cgKey: 'ethereum' },
      { id: 'sol-idr', cgKey: 'solana' },
      { id: 'usdt-idr', cgKey: 'tether' },
      { id: 'paxg-idr', cgKey: 'pax-gold', divideTroyOz: true },
    ];
    for (const item of cgMap) {
      const entry = cgData[item.cgKey];
      if (!entry || typeof entry.idr !== 'number' || entry.idr <= 0) continue;
      quotes[item.id] = {
        id: item.id,
        priceIdr: Math.round(item.divideTroyOz ? entry.idr / TROY_OUNCE_IN_GRAMS : entry.idr),
        priceUsd: entry.usd,
        change24hPct: typeof entry.idr_24h_change === 'number' ? entry.idr_24h_change : null,
        sourceLabel: 'CoinGecko',
        updatedAt: nowIso,
      };
    }
  }

  if (sources.length === 0) {
    throw new Error('Tidak dapat mengambil harga pasar saat ini. Periksa koneksi internet.');
  }

  const snapshot: MarketSnapshot = {
    quotes,
    usdIdrRate,
    xauUsdPerOz,
    updatedAt: nowIso,
    sources: Array.from(new Set(sources)),
    isFallback: !sources.includes('Gold-API'),
  };

  await writeCachedMarketSnapshot(snapshot);
  return snapshot;
}

export function formatMarketIdr(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '-';
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

export function formatClockHHMM(isoString: string): string {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '--:--';
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
}
