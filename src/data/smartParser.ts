import type {
  Category,
  PendingCaptureItem,
  PendingCaptureSource,
  Transaction,
  TransactionType,
  Wallet,
} from '../types/finance';
import { defaultDb, type TaksaDB } from './db';
import { createId, nowIso } from './defaultSeeds';
import { resolveWalletProvider } from './walletProviders';

export const PENDING_CAPTURES_KEY = 'pending_captures_v1';
const MAX_PENDING_ITEMS = 80;

export interface SmartParserContext {
  bookId: string;
  wallets: Wallet[];
  categories: Category[];
  transactions?: Transaction[];
  defaultDate: string;
  defaultTime: string;
  source?: PendingCaptureSource;
  sourceLabel?: string;
}

export interface ParsedSmartTransaction {
  id: string;
  type: TransactionType;
  amount: number;
  walletId: string;
  walletExplicit?: boolean;
  toWalletId: string | null;
  categoryId: string | null;
  date: string;
  time: string;
  note: string;
  source: PendingCaptureSource;
  sourceLabel?: string;
  rawText: string;
  cardLastFour?: string;
  confidence: 'high' | 'medium';
}

const INCOME_KEYWORDS = [
  'gaji',
  'salary',
  'payroll',
  'masuk',
  'terima',
  'diterima',
  'dapat',
  'bonus',
  'thr',
  'komisi',
  'dividen',
  'cashback',
  'refund',
  'penjualan',
  'jualan',
  'hasil jual',
  'omzet',
  'omset',
  'bayaran',
  'fee proyek',
  'fee desain',
  'fee jasa',
  'freelance',
  'sidejob',
  'honor',
  'tunjangan',
  'insentif',
  'royalti',
  'profit',
  'laba',
  'untung',
  'beasiswa',
  'uang saku',
  'uang masuk',
  'pemasukan',
  'pemasukkan',
  'pendapatan',
  'kas masuk',
  'transfer masuk',
  'dana masuk',
  'setoran',
  'pencairan',
  'bunga bank',
  'bagi hasil',
  'dp proyek',
  'dp klien',
  'pelunasan',
  'kredit',
  'credit',
  'cr ',
  'top up berhasil diterima',
  'hadiah',
];

const EXPENSE_OVERRIDE_KEYWORDS = [
  'uang keluar',
  'pengeluaran',
  'dana keluar',
  'kas keluar',
  'pembayaran',
  'bayar',
  'membayar',
  'beli',
  'membeli',
  'pembelian',
  'transaksi keluar',
  'transfer keluar',
  'kartu kredit',
  'debit',
  'db ',
  'qris',
  'tarik tunai',
  'belanja',
  'tagihan',
  'cicilan',
];

const DEFINITE_GAJI_INCOME_RE =
  /\b(?:gaji(?:an|ku|mu|nya|han)?|penggajian|salary|payroll)\b/i;

const DEFINITE_BELI_EXPENSE_RE =
  /\b(?:beli(?:in|kan|nya)?|membeli|pembelian|dibeli|kebeli)\b/i;

const EXPLICIT_EXPENSE_DIRECTION_RE =
  /\b(?:uang\s+keluar|dana\s+keluar|kas\s+keluar|transfer\s+keluar|transaksi\s+keluar|pengeluaran)\b/i;

const EXPLICIT_INCOME_DIRECTION_RE =
  /\b(?:uang\s+masuk|dana\s+masuk|kas\s+masuk|transfer\s+masuk|transaksi\s+masuk|pemasukk?an|pendapatan|diterima)\b/i;

const TRANSFER_KEYWORDS = [
  'transfer ke',
  'tf ke',
  'pindah ke',
  'pindah saldo',
  'kirim ke dompet',
  'topup ke',
  'top up ke',
];

const SECURITY_BLOCK_PATTERNS = [
  /\botp\b/i,
  /\bkode\s*(verifikasi|otp|keamanan|akses|rahasi[a-z]*)\b/i,
  /\bjangan\s*berikan\b/i,
  /\bverification\s*code\b/i,
  /\bpasscode\b/i,
  /\bpassword\b/i,
  /\bpin\s+transaksi\b/i,
];

const CATEGORY_KEYWORD_MAP: Array<{ categoryNames: string[]; keywords: string[] }> = [
  {
    categoryNames: ['makan & minum', 'makan', 'makanan', 'kuliner', 'food'],
    keywords: [
      'makan',
      'minum',
      'kopi',
      'coffee',
      'es teh',
      'teh',
      'boba',
      'warteg',
      'nasi',
      'bakso',
      'mie',
      'ayam',
      'soto',
      'sate',
      'cafe',
      'kafe',
      'resto',
      'restoran',
      'sarapan',
      'makan siang',
      'makan malam',
      'jajan',
      'cemilan',
      'snack',
      'roti',
      'gofood',
      'grabfood',
      'shopeefood',
      'mixue',
      'starbucks',
      'fore',
      'kenangan',
      'indomaret',
      'alfamart',
      'alfamidi',
      'kfc',
      'mcd',
      'hokben',
      'gorengan',
      'geprek',
      'padang',
      'martabak',
      'seblak',
      'siomay',
      'cilok',
      'indomie',
      'susu',
      'matcha',
      'latte',
      'es kopi',
      'air mineral',
    ],
  },
  {
    categoryNames: ['transportasi', 'transport', 'perjalanan'],
    keywords: [
      'bensin',
      'pertalite',
      'pertamax',
      'solar',
      'dexlite',
      'bbm',
      'spbu',
      'shell',
      'parkir',
      'tol',
      'e-toll',
      'etoll',
      'ojek',
      'ojol',
      'gojek',
      'goride',
      'gocar',
      'grab',
      'grabbike',
      'grabcar',
      'maxim',
      'indrive',
      'transjakarta',
      'krl',
      'mrt',
      'lrt',
      'kereta',
      'kai',
      'tiket',
      'pesawat',
      'servis motor',
      'cuci motor',
      'bengkel',
      'oli',
      'tambal ban',
    ],
  },
  {
    categoryNames: ['tagihan', 'utilitas', 'rutin', 'bills'],
    keywords: [
      'listrik',
      'pln',
      'token',
      'air',
      'pdam',
      'wifi',
      'internet',
      'indihome',
      'biznet',
      'myrepublic',
      'pulsa',
      'kuota',
      'paket data',
      'telkomsel',
      'xl',
      'indosat',
      'tri',
      'byu',
      'bpjs',
      'kos',
      'kost',
      'kosan',
      'kontrakan',
      'sewa',
      'cicilan',
      'spaylater',
      'paylater',
      'kartu kredit',
      'iuran',
      'pajak',
      'stnk',
      'spp',
      'ukt',
      'admin',
    ],
  },
  {
    categoryNames: ['belanja', 'shopping', 'kebutuhan'],
    keywords: [
      'belanja',
      'tokopedia',
      'shopee',
      'lazada',
      'blibli',
      'tiktok shop',
      'supermarket',
      'superindo',
      'hypermart',
      'transmart',
      'uniqlo',
      'baju',
      'celana',
      'kaos',
      'jaket',
      'tas',
      'sepatu',
      'skincare',
      'parfum',
      'sabun',
      'shampoo',
      'deterjen',
      'odol',
      'tisu',
      'beras',
      'telur',
      'sayur',
      'buah',
      'galon',
      'aqua',
      'gas',
      'lpg',
      'laundry',
      'market',
    ],
  },
  {
    categoryNames: ['kesehatan', 'obat', 'health'],
    keywords: [
      'obat',
      'apotek',
      'apotik',
      'kimia farma',
      'k24',
      'dokter',
      'klinik',
      'rumah sakit',
      'rs ',
      'puskesmas',
      'vitamin',
      'halodoc',
      'alodokter',
      'gym',
      'olahraga',
      'gigi',
      'lab',
    ],
  },
  {
    categoryNames: ['operasional', 'kerja', 'kantor', 'usaha'],
    keywords: [
      'print',
      'fotokopi',
      'atk',
      'kertas',
      'tinta',
      'hosting',
      'domain',
      'cloud',
      'server',
      'bahan baku',
      'stok',
      'kemasan',
      'packaging',
      'ongkir',
      'jne',
      'jnt',
      'sicepat',
      'anteraja',
      'iklan',
      'ads',
      'alat kerja',
    ],
  },
  {
    categoryNames: ['hiburan', 'entertainment', 'langganan'],
    keywords: [
      'netflix',
      'spotify',
      'youtube',
      'disney',
      'vidio',
      'bioskop',
      'xxi',
      'cgv',
      'nonton',
      'film',
      'game',
      'steam',
      'topup game',
      'mlbb',
      'valorant',
      'konser',
      'rekreasi',
      'wisata',
      'hotel',
      'liburan',
    ],
  },
  {
    categoryNames: ['gaji', 'salary'],
    keywords: [
      'gaji',
      'gajian',
      'gajiku',
      'gajinya',
      'gajihan',
      'penggajian',
      'salary',
      'payroll',
      'honor',
      'tunjangan',
      'thr',
      'lembur',
      'insentif',
      'beasiswa',
      'uang saku',
    ],
  },
  {
    categoryNames: ['usaha', 'bisnis', 'penjualan'],
    keywords: ['penjualan', 'omzet', 'omset', 'jualan', 'order', 'pelanggan', 'toko', 'warung', 'kedai', 'kopi', 'reseller', 'dropship', 'profit', 'laba'],
  },
  {
    categoryNames: ['proyek lepas', 'freelance', 'proyek'],
    keywords: ['proyek', 'project', 'freelance', 'klien', 'client', 'dp ', 'pelunasan', 'jasa', 'desain', 'foto', 'video', 'komisi', 'bayaran'],
  },
  {
    categoryNames: ['hadiah', 'bonus', 'gift'],
    keywords: ['hadiah', 'bonus', 'cashback', 'kado', 'angpao', 'giveaway', 'dividen', 'refund', 'royalti', 'bagi hasil'],
  },
];

const BANK_NOTIF_BRANDS: Array<{ providerId: string; label: string; patterns: RegExp[] }> = [
  { providerId: 'bca', label: 'BCA', patterns: [/\bmybca\b/i, /\bm-?bca\b/i, /\bbca\b/i] },
  { providerId: 'mandiri', label: 'Mandiri', patterns: [/\blivin'?(\s+by\s+mandiri)?\b/i, /\bmandiri\b/i] },
  { providerId: 'bri', label: 'BRI', patterns: [/\bbrimo\b/i, /\bbri\b/i] },
  { providerId: 'bni', label: 'BNI', patterns: [/\bwondr\b/i, /\bbni\b/i] },
  { providerId: 'bsi', label: 'BSI', patterns: [/\bbyond\b/i, /\bbsi\b/i, /\bbank syariah indonesia\b/i] },
  { providerId: 'cimb', label: 'CIMB Niaga', patterns: [/\bocto\b/i, /\bcimb\b/i] },
  { providerId: 'seabank', label: 'SeaBank', patterns: [/\bseabank\b/i] },
  { providerId: 'jago', label: 'Bank Jago', patterns: [/\bbank\s*jago\b/i, /\bjago\b/i] },
  { providerId: 'blu', label: 'blu BCA', patterns: [/\bblu\s*by\s*bca\b/i, /\bblu\b/i] },
  { providerId: 'jenius', label: 'Jenius', patterns: [/\bjenius\b/i] },
  { providerId: 'allo', label: 'Allo Bank', patterns: [/\ballo\s*bank\b/i, /\ballo\b/i] },
  { providerId: 'superbank', label: 'Superbank', patterns: [/\bsuperbank\b/i] },
  { providerId: 'gopay', label: 'GoPay', patterns: [/\bgopay\b/i, /\bgo-pay\b/i] },
  { providerId: 'ovo', label: 'OVO', patterns: [/\bovo\b/i] },
  { providerId: 'dana', label: 'DANA', patterns: [/\bdana\b/i] },
  { providerId: 'shopeepay', label: 'ShopeePay', patterns: [/\bshopeepay\b/i, /\bspay\b/i] },
  { providerId: 'linkaja', label: 'LinkAja', patterns: [/\blinkaja\b/i] },
];

/**
 * Evaluates a simple arithmetic expression (+, -, *, /, x) safely without eval().
 * Returns a positive rounded integer or null when invalid.
 */
export function evaluateQuickMath(rawExpr: string): number | null {
  const normalized = rawExpr
    .replace(/\s+/g, '')
    .replace(/×/g, '*')
    .replace(/x/gi, '*')
    .replace(/÷/g, '/')
    .replace(/\./g, '')
    .replace(/,/g, '.');

  if (!normalized || !/^[0-9.+*/-]+$/.test(normalized)) return null;

  const tokens: Array<number | '+' | '-' | '*' | '/'> = [];
  let idx = 0;
  while (idx < normalized.length) {
    const ch = normalized[idx];
    const isUnaryMinus =
      ch === '-' && (tokens.length === 0 || typeof tokens[tokens.length - 1] !== 'number');

    if ((ch >= '0' && ch <= '9') || ch === '.' || isUnaryMinus) {
      let end = idx + (isUnaryMinus ? 1 : 0);
      let dots = 0;
      while (end < normalized.length) {
        const c = normalized[end];
        if (c >= '0' && c <= '9') {
          end += 1;
        } else if (c === '.' && dots === 0) {
          dots += 1;
          end += 1;
        } else {
          break;
        }
      }
      const num = Number(normalized.slice(idx, end));
      if (!Number.isFinite(num)) return null;
      tokens.push(num);
      idx = end;
    } else if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      if (tokens.length === 0 || typeof tokens[tokens.length - 1] !== 'number') {
        return null;
      }
      tokens.push(ch);
      idx += 1;
    } else {
      return null;
    }
  }

  if (tokens.length === 0 || typeof tokens[tokens.length - 1] !== 'number') {
    return null;
  }

  // Pass 1: * and /
  const reduced: Array<number | '+' | '-'> = [tokens[0] as number];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const rhs = tokens[i + 1] as number;
    if (op === '*' || op === '/') {
      const lhs = reduced.pop() as number;
      if (op === '/' && rhs === 0) return null;
      reduced.push(op === '*' ? lhs * rhs : lhs / rhs);
    } else {
      reduced.push(op as '+' | '-', rhs);
    }
  }

  // Pass 2: + and -
  let total = reduced[0] as number;
  for (let i = 1; i < reduced.length; i += 2) {
    const op = reduced[i];
    const rhs = reduced[i + 1] as number;
    total = op === '+' ? total + rhs : total - rhs;
  }

  if (!Number.isFinite(total)) return null;
  const rounded = Math.round(total);
  return rounded > 0 && Number.isSafeInteger(rounded) ? rounded : null;
}

/**
 * Parses Indonesian currency and shorthand amounts accurately:
 * "8,5jt" -> 8_500_000, "30rb" -> 30_000, "18k" -> 18_000,
 * "Rp 129.000" -> 129_000, "IDR 45.000,00" -> 45_000, "25000" -> 25_000.
 */
export function parseIndonesianAmountToken(rawToken: string): number | null {
  const cleaned = rawToken.trim().replace(/^(?:rp\.?|idr)\s*/i, '');
  if (!cleaned) return null;

  // Shorthand multiplier: 8,5jt / 1.25jt / 30rb / 18k / 2,5 juta / 50 ribu
  const shortMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta|m)$/i);
  if (shortMatch) {
    const numStr = shortMatch[1].replace(',', '.');
    const base = Number(numStr);
    if (!Number.isFinite(base) || base <= 0) return null;
    const unit = shortMatch[2].toLowerCase();
    const mult = unit === 'jt' || unit === 'juta' || unit === 'm' ? 1_000_000 : 1_000;
    const val = Math.round(base * mult);
    return val > 0 && Number.isSafeInteger(val) ? val : null;
  }

  // Indonesian decimal cents at end: 129.000,00 or 45000,00
  const idDecimalMatch = cleaned.match(/^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))$/);
  if (idDecimalMatch) {
    const intPart = Number(idDecimalMatch[1].replace(/\./g, ''));
    const decPart = Number(`0.${idDecimalMatch[2]}`);
    const val = Math.round(intPart + decPart);
    return val > 0 && Number.isSafeInteger(val) ? val : null;
  }

  // English decimal cents at end: 129,000.00 or 45000.00
  const enDecimalMatch = cleaned.match(/^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))$/);
  if (enDecimalMatch) {
    const intPart = Number(enDecimalMatch[1].replace(/,/g, ''));
    const decPart = Number(`0.${enDecimalMatch[2]}`);
    const val = Math.round(intPart + decPart);
    return val > 0 && Number.isSafeInteger(val) ? val : null;
  }

  // Dot-grouped thousands: 1.500.000 or 129.000
  if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
    const val = Number(cleaned.replace(/\./g, ''));
    return val > 0 && Number.isSafeInteger(val) ? val : null;
  }

  // Comma-grouped thousands: 1,500,000 or 129,000
  if (/^\d{1,3}(?:,\d{3})+$/.test(cleaned)) {
    const val = Number(cleaned.replace(/,/g, ''));
    return val > 0 && Number.isSafeInteger(val) ? val : null;
  }

  // Plain digits
  if (/^\d{3,12}$/.test(cleaned)) {
    const val = Number(cleaned);
    return val > 0 && Number.isSafeInteger(val) ? val : null;
  }

  return null;
}

/**
 * Splits a multi-item chat input into clean transaction segments without breaking
 * decimal commas ("8,5jt") or comma-formatted numbers ("12,500").
 */
export function splitSmartSegments(input: string): string[] {
  if (!input.trim()) return [];
  const placeholder = '\uE000';
  // Protect commas situated directly between two digits (e.g., "8,5jt" or "12,500")
  const protectedStr = input.replace(/(\d),(\d)/g, `$1${placeholder}$2`);

  return protectedStr
    .split(/(?:\r?\n|;|,)+/)
    .map((part) => part.replace(new RegExp(placeholder, 'g'), ',').trim())
    .filter((part) => part.length > 0);
}

interface AmountExtraction {
  amount: number;
  matchedText: string;
  strippedText: string;
}

function extractAmountFromText(segment: string): AmountExtraction | null {
  // Priority 1: Explicit currency prefix ("Rp 129.000", "IDR 45.000,00", "Rp8,5jt")
  const currencyRegex =
    /(?:rp\.?|idr)\s*(\d+(?:[.,]\d+)?\s*(?:rb|ribu|k|jt|juta|m)\b|\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi;
  const currencyMatches = Array.from(segment.matchAll(currencyRegex));
  for (const m of currencyMatches) {
    const val = parseIndonesianAmountToken(m[1] ?? '');
    if (val && val > 0) {
      const matchedText = m[0];
      const strippedText = `${segment.slice(0, m.index ?? 0)} ${segment.slice((m.index ?? 0) + matchedText.length)}`;
      return { amount: val, matchedText, strippedText };
    }
  }

  // Priority 2: Shorthand multiplier ("8,5jt", "30rb", "18k", "2 juta")
  const shorthandRegex = /\b(\d+(?:[.,]\d+)?\s*(?:rb|ribu|k|jt|juta|m))\b/gi;
  const shorthandMatches = Array.from(segment.matchAll(shorthandRegex));
  for (const m of shorthandMatches) {
    const val = parseIndonesianAmountToken(m[1] ?? '');
    if (val && val > 0) {
      const matchedText = m[0];
      const strippedText = `${segment.slice(0, m.index ?? 0)} ${segment.slice((m.index ?? 0) + matchedText.length)}`;
      return { amount: val, matchedText, strippedText };
    }
  }

  // Priority 3: Grouped thousands ("129.000", "1.500.000", "45,000") or standalone >= 1000 integer (avoiding card digits **** 4821 and years 2020-2035)
  const numericRegex = /(?:^|[^\d*])(\d{1,3}(?:[.,]\d{3})+|\d{4,10})(?=$|[^\d])/g;
  const candidates: Array<{ amount: number; matched: string; start: number; end: number }> = [];
  for (const m of segment.matchAll(numericRegex)) {
    const token = m[1] ?? '';
    const tokenStart = (m.index ?? 0) + m[0].indexOf(token);
    const before = segment.slice(Math.max(0, tokenStart - 6), tokenStart);
    if (/\*{2,}\s*$/.test(before) || /rek\.?\s*$/i.test(before) || /no\.?\s*$/i.test(before)) {
      continue;
    }
    if (/^20[2-3]\d$/.test(token)) continue;
    const val = parseIndonesianAmountToken(token);
    if (val && val >= 500) {
      candidates.push({
        amount: val,
        matched: token,
        start: tokenStart,
        end: tokenStart + token.length,
      });
    }
  }

  if (candidates.length > 0) {
    // Prefer formatted thousand-grouped numbers, otherwise take the last standalone number in the phrase
    const formatted = candidates.find((c) => /[.,]/.test(c.matched));
    const chosen = formatted ?? candidates[candidates.length - 1];
    const strippedText = `${segment.slice(0, chosen.start)} ${segment.slice(chosen.end)}`;
    return { amount: chosen.amount, matchedText: chosen.matched, strippedText };
  }

  return null;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function detectCardLastFour(text: string): string | undefined {
  const match = text.match(/(?:\*{2,}|x{2,})\s*(\d{4})\b/i);
  return match?.[1];
}

export function matchWalletsInText(
  text: string,
  wallets: Wallet[],
  cardLastFour?: string,
  forcedProviderId?: string,
): { matched: Wallet[]; strippedText: string } {
  const activeWallets = wallets.filter((w) => !w.isArchived);
  if (activeWallets.length === 0) return { matched: [], strippedText: text };

  const found: Array<{ wallet: Wallet; index: number; token?: string }> = [];
  const lower = text.toLowerCase();
  // Mask cashflow direction phrases ("dana masuk", "dana keluar", "kas masuk", "kas keluar")
  // so they do not falsely match DANA e-wallet or Cash wallet names.
  const walletSearchLower = lower.replace(
    /\b(?:dana|kas)\s+(?:masuk|keluar)\b/gi,
    (m) => ' '.repeat(m.length),
  );

  // 1. Match by card last 4 digits first
  if (cardLastFour) {
    const byDigits = activeWallets.find((w) => w.lastFour === cardLastFour);
    if (byDigits) {
      found.push({ wallet: byDigits, index: -2 });
    }
  }

  // 2. Match explicit wallet names and provider keywords with word boundaries
  for (const w of activeWallets) {
    if (found.some((f) => f.wallet.id === w.id)) continue;
    const spec = resolveWalletProvider(w);
    const terms = new Set<string>([w.name.toLowerCase()]);
    if (spec) {
      terms.add(spec.shortName.toLowerCase());
      terms.add(spec.name.toLowerCase());
      for (const kw of spec.keywords) {
        if (kw.length >= 3) terms.add(kw.toLowerCase());
      }
    }
    if (w.type === 'cash') {
      terms.add('tunai');
      terms.add('cash');
      terms.add('kas');
    }

    let bestPos = -1;
    let bestTerm = '';
    for (const term of Array.from(terms).sort((a, b) => b.length - a.length)) {
      if (term.length < 3) continue;
      const re = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i');
      const m = re.exec(walletSearchLower);
      if (m && (bestPos === -1 || m.index < bestPos)) {
        bestPos = m.index;
        bestTerm = term;
      }
    }
    if (bestPos >= 0) {
      found.push({ wallet: w, index: bestPos, token: bestTerm });
    }
  }

  // 3. Match by forced provider id from notification sender/package
  if (found.length === 0 && forcedProviderId) {
    const byProv = activeWallets.find((w) => {
      const spec = resolveWalletProvider(w);
      return spec?.id === forcedProviderId || w.name.toLowerCase().includes(forcedProviderId);
    });
    if (byProv) {
      found.push({ wallet: byProv, index: -1 });
    }
  }

  found.sort((a, b) => a.index - b.index);

  let stripped = text;
  for (const item of found) {
    if (item.token) {
      const directionGuard =
        item.token === 'dana' || item.token === 'kas' ? '(?!\\s+(?:masuk|keluar)\\b)' : '';
      const re = new RegExp(
        `(?:\\b(?:pakai|via|lewat|dari|ke|di|dengan|menggunakan)\\s+)?(?:\\b(?:saldo|dompet|rekening|akun|bank)\\s+)?\\b${escapeRegExp(item.token)}\\b${directionGuard}`,
        'i',
      );
      stripped = stripped.replace(re, ' ');
    }
  }

  return { matched: found.map((f) => f.wallet), strippedText: stripped };
}

export function inferCategoryId(
  text: string,
  txType: TransactionType,
  categories: Category[],
  historyTransactions?: Transaction[],
): string | null {
  if (txType === 'transfer') return null;
  const activeCats = categories.filter((c) => !c.isArchived && c.type === txType);
  if (activeCats.length === 0) return null;

  const lower = text.toLowerCase();

  // 1. Learn from user's own previous local transactions first (merchant/note word overlap)
  if (historyTransactions && historyTransactions.length > 0) {
    const words = lower
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    if (words.length > 0) {
      const scoreByCat = new Map<string, number>();
      for (const tx of historyTransactions) {
        if (tx.deletedAt !== null || tx.type !== txType || !tx.categoryId) continue;
        if (!activeCats.some((c) => c.id === tx.categoryId)) continue;
        const noteLow = tx.note.toLowerCase();
        if (!noteLow) continue;
        let hits = 0;
        for (const w of words) {
          if (noteLow.includes(w)) hits += 1;
        }
        if (hits > 0) {
          scoreByCat.set(tx.categoryId, (scoreByCat.get(tx.categoryId) ?? 0) + hits);
        }
      }
      let bestCat: string | null = null;
      let bestScore = 0;
      for (const [catId, sc] of scoreByCat.entries()) {
        if (sc > bestScore) {
          bestScore = sc;
          bestCat = catId;
        }
      }
      if (bestCat) return bestCat;
    }
  }

  // 2. Direct category name match
  for (const cat of activeCats) {
    const catLow = cat.name.toLowerCase();
    if (lower.includes(catLow)) return cat.id;
  }

  // 3. Curated Indonesian keyword dictionary
  for (const entry of CATEGORY_KEYWORD_MAP) {
    const hit = entry.keywords.some((kw) => {
      if (kw.endsWith(' ')) return lower.includes(kw);
      return new RegExp(`\\b${escapeRegExp(kw)}\\b`, 'i').test(lower) || lower.includes(kw);
    });
    if (!hit) continue;
    const matchedCat = activeCats.find((c) => {
      const cn = c.name.toLowerCase();
      return entry.categoryNames.some((target) => cn.includes(target) || target.includes(cn));
    });
    if (matchedCat) return matchedCat.id;
  }

  // 4. Fallback to "Lainnya" or first active category
  const fallback =
    activeCats.find((c) => c.name.toLowerCase().includes('lain')) ?? activeCats[0];
  return fallback?.id ?? null;
}

function matchesKeyword(lower: string, kw: string): boolean {
  if (kw.endsWith(' ')) return lower.includes(kw);
  return new RegExp(`\\b${escapeRegExp(kw)}\\b`, 'i').test(lower);
}

export function inferDefiniteTypeFromKeywords(text: string): 'income' | 'expense' | null {
  const lower = text.toLowerCase();
  const gajiMatch = DEFINITE_GAJI_INCOME_RE.exec(lower);
  const beliMatch = DEFINITE_BELI_EXPENSE_RE.exec(lower);

  if (gajiMatch && beliMatch) {
    return beliMatch.index <= gajiMatch.index ? 'expense' : 'income';
  }
  if (beliMatch) return 'expense';
  if (gajiMatch) return 'income';
  return null;
}

function detectTransactionType(
  segment: string,
  matchedWalletsCount: number,
): TransactionType {
  const lower = segment.toLowerCase();

  // Definite business rules: "gaji" is always income and "beli" is always expense
  const definite = inferDefiniteTypeFromKeywords(lower);
  if (definite) {
    return definite;
  }

  if (
    matchedWalletsCount >= 2 &&
    (TRANSFER_KEYWORDS.some((kw) => lower.includes(kw)) || /\b(?:tf|transfer)\b/i.test(lower))
  ) {
    return 'transfer';
  }

  if (EXPLICIT_EXPENSE_DIRECTION_RE.test(lower)) {
    return 'expense';
  }
  if (EXPLICIT_INCOME_DIRECTION_RE.test(lower)) {
    return 'income';
  }

  const hasExplicitExpense = EXPENSE_OVERRIDE_KEYWORDS.some((kw) => matchesKeyword(lower, kw));
  if (hasExplicitExpense) {
    return 'expense';
  }

  const hasIncome = INCOME_KEYWORDS.some((kw) => matchesKeyword(lower, kw));
  if (hasIncome) {
    return 'income';
  }
  return 'expense';
}

const DIRECTION_AND_BOILERPLATE_RE =
  /\b(?:uang\s+(?:keluar|masuk)|dana\s+(?:keluar|masuk)|kas\s+(?:keluar|masuk)|transaksi\s+(?:keluar|masuk|debit|kredit)|transfer\s+(?:keluar|masuk)|mutasi\s+(?:keluar|masuk)|aliran\s+(?:keluar|masuk)|catatan\s+(?:keluar|masuk)|pengeluaran|pemasukk?an|pendapatan|pembayaran\s+qris|catat(?:kan)?|tuliskan|masukkan|simpan(?:kan)?|rekam|sebesar|senilai|sejumlah|harganya|totalnya|nominal(?:nya)?)\b/gi;

const LEADING_WRAPPER_RE =
  /^\s*(?:keluar|masuk|bayar|membayar|pembayaran|beli|beliin|belikan|dibeli|kebeli|membeli|pembelian|belanja\s+di|terima|menerima|diterima|dapat|mendapat|mendapatkan|transaksi|kirim|transfer|tf|pindah|untuk|buat|dari|ke|di|pada|dengan|pakai|menggunakan|via|lewat|harga|total|qris|debit|kredit|berhasil|sukses|telah|sudah)\b[\s:,-]*/i;

const TRAILING_WRAPPER_RE =
  /[\s:,-]*\b(?:keluar|masuk|pakai|menggunakan|dengan|via|lewat|dari|ke|di|untuk|buat|sebesar|senilai|sejumlah|harga|total|berhasil|sukses|qris|debit|kredit)\s*$/i;

/**
 * Strips direction phrases ("uang keluar", "uang masuk", "pengeluaran", "pemasukan") and
 * action boilerplate ("beli", "bayar", "terima", "sebesar") so saved notes contain only
 * the clean item or transaction name while Taksa classifies type and category automatically.
 */
export function cleanTransactionName(raw: string, fallbackLabel: string): string {
  let cleaned = raw
    .replace(/\b(?:rp\.?|idr|rupiah)\b/gi, ' ')
    .replace(/(?:\*{2,}|x{2,})\s*\d{4}/gi, ' ')
    .replace(DIRECTION_AND_BOILERPLATE_RE, ' ')
    .replace(/^[-:.,/|•·\s]+|[-:.,/|•·\s]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Repeatedly peel chained leading/trailing action and direction wrappers until only the item name remains.
  for (let pass = 0; pass < 6; pass += 1) {
    const next = cleaned
      .replace(LEADING_WRAPPER_RE, '')
      .replace(TRAILING_WRAPPER_RE, '')
      .replace(/^[-:.,/|•·\s]+|[-:.,/|•·\s]+$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (next === cleaned) break;
    cleaned = next;
  }

  if (!cleaned) return fallbackLabel;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1, 100);
}

function cleanDescription(raw: string, fallbackLabel: string): string {
  return cleanTransactionName(raw, fallbackLabel);
}

/**
 * Parses natural Indonesian quick-chat text containing one or multiple transactions.
 * Examples:
 * - "bensin 30rb gopay, es teh 5rb tunai"
 * - "uang keluar beli kopi kenangan 25rb gopay" -> note: "Kopi kenangan", type: "expense"
 * - "uang masuk gaji bulanan 8,5jt bni" -> note: "Gaji bulanan", type: "income"
 * - "transfer 500rb bni ke gopay"
 */
export function parseSmartEntryText(
  rawInput: string,
  ctx: SmartParserContext,
): ParsedSmartTransaction[] {
  const segments = splitSmartSegments(rawInput);
  if (segments.length === 0) return [];

  const activeWallets = ctx.wallets.filter((w) => !w.isArchived);
  const defaultWalletId =
    activeWallets.find((w) => w.type !== 'investment')?.id ?? activeWallets[0]?.id ?? '';
  const source: PendingCaptureSource = ctx.source ?? 'chat';
  const results: ParsedSmartTransaction[] = [];

  for (const segment of segments) {
    if (SECURITY_BLOCK_PATTERNS.some((re) => re.test(segment))) continue;

    const extracted = extractAmountFromText(segment);
    if (!extracted || extracted.amount <= 0) continue;

    const cardLastFour = detectCardLastFour(segment);
    const { matched: matchedWallets, strippedText } = matchWalletsInText(
      extracted.strippedText,
      activeWallets,
      cardLastFour,
    );

    const txType = detectTransactionType(segment, matchedWallets.length);
    const walletId = matchedWallets[0]?.id ?? defaultWalletId;
    const toWalletId =
      txType === 'transfer'
        ? matchedWallets[1]?.id ?? activeWallets.find((w) => w.id !== walletId)?.id ?? null
        : null;

    const cleanedCandidate = cleanTransactionName(strippedText, '');
    const categoryId = inferCategoryId(
      cleanedCandidate || segment,
      txType,
      ctx.categories,
      ctx.transactions,
    );
    const catName = ctx.categories.find((c) => c.id === categoryId)?.name ?? 'Transaksi';
    const note = cleanedCandidate || (txType === 'transfer' ? 'Transfer dompet' : catName);

    results.push({
      id: createId(),
      type: txType,
      amount: extracted.amount,
      walletId,
      walletExplicit: matchedWallets.length > 0,
      toWalletId,
      categoryId,
      date: ctx.defaultDate,
      time: ctx.defaultTime,
      note,
      source,
      sourceLabel: ctx.sourceLabel,
      rawText: segment,
      cardLastFour,
      confidence: matchedWallets.length > 0 || note !== catName ? 'high' : 'medium',
    });
  }

  return results;
}

function detectBankBrand(
  text: string,
  sourceApp?: string,
): { providerId: string; label: string } | null {
  const combined = `${sourceApp ?? ''} ${text}`;
  for (const brand of BANK_NOTIF_BRANDS) {
    if (brand.patterns.some((re) => re.test(combined))) {
      return { providerId: brand.providerId, label: brand.label };
    }
  }
  return null;
}

function extractNotificationMerchant(text: string): string {
  // Look for Indonesian merchant phrases common in BCA, Livin, BRImo, wondr, GoPay, DANA, OVO
  const patterns = [
    /(?:pembayaran\s+qris|qris\s+ke|transaksi\s+di|belanja\s+di|bayar\s+di|pembayaran\s+ke|bayar\s+ke|di\s+merchant)\s+([A-Za-z0-9&'.\- ]{2,45}?)(?=\s+(?:sebesar|senilai|rp|idr|pada|tgl|tanggal|menggunakan|dengan|berhasil|sukses|via|no\.?)|[.,;\n]|$)/i,
    /(?:transfer\s+(?:ke|dari)|terima\s+dari|dana\s+masuk\s+dari)\s+([A-Za-z0-9&'.\- ]{2,45}?)(?=\s+(?:sebesar|senilai|rp|idr|pada|tgl|berhasil|sukses)|[.,;\n]|$)/i,
    /\b(?:di|ke)\s+([A-Z][A-Za-z0-9&'.\- ]{2,40}?)(?=\s+(?:sebesar|senilai|rp|idr|pada|berhasil|sukses)|[.,;\n]|$)/,
  ];

  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const candidate = m[1].trim();
      if (candidate.length >= 2 && !/^(?:rekening|saldo|akun|aplikasi)$/i.test(candidate)) {
        return candidate;
      }
    }
  }
  return '';
}

/**
 * Parses Indonesian bank / e-wallet notification or pasted receipt/SMS text offline.
 * Explicitly rejects OTP / security messages to prevent capturing sensitive codes.
 */
export function parseBankNotificationText(
  rawInput: string,
  ctx: SmartParserContext,
): ParsedSmartTransaction[] {
  const lines = rawInput
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];

  // If a single multi-line notification contains only 1 amount, treat the whole block as one notification.
  const blocks: string[] = [];
  if (lines.length > 1) {
    const lineAmountCounts = lines.filter((l) => extractAmountFromText(l) !== null).length;
    if (lineAmountCounts <= 1) {
      blocks.push(lines.join(' '));
    } else {
      blocks.push(...lines);
    }
  } else {
    blocks.push(lines[0]);
  }

  const activeWallets = ctx.wallets.filter((w) => !w.isArchived);
  const defaultWalletId =
    activeWallets.find((w) => w.type !== 'investment')?.id ?? activeWallets[0]?.id ?? '';
  const source: PendingCaptureSource = ctx.source ?? 'paste';
  const results: ParsedSmartTransaction[] = [];

  for (const block of blocks) {
    if (SECURITY_BLOCK_PATTERNS.some((re) => re.test(block))) continue;

    const extracted = extractAmountFromText(block);
    if (!extracted || extracted.amount <= 0) continue;

    const cardLastFour = detectCardLastFour(block);
    const brand = detectBankBrand(block, ctx.sourceLabel);
    const { matched: matchedWallets, strippedText } = matchWalletsInText(
      extracted.strippedText,
      activeWallets,
      cardLastFour,
      brand?.providerId,
    );

    const txType = detectTransactionType(block, 0);
    const walletId = matchedWallets[0]?.id ?? defaultWalletId;
    const merchant = extractNotificationMerchant(block);
    const categoryId = inferCategoryId(
      merchant ? `${merchant} ${block}` : block,
      txType,
      ctx.categories,
      ctx.transactions,
    );
    const catName = ctx.categories.find((c) => c.id === categoryId)?.name ?? 'Transaksi';
    const note = merchant
      ? cleanDescription(merchant, catName)
      : cleanDescription(strippedText, brand ? `Transaksi ${brand.label}` : catName);

    const sourceLabel = [brand?.label ?? ctx.sourceLabel, cardLastFour ? `**${cardLastFour}` : '']
      .filter(Boolean)
      .join(' · ');

    results.push({
      id: createId(),
      type: txType,
      amount: extracted.amount,
      walletId,
      toWalletId: null,
      categoryId,
      date: ctx.defaultDate,
      time: ctx.defaultTime,
      note,
      source,
      sourceLabel: sourceLabel || undefined,
      rawText: block,
      cardLastFour,
      confidence: brand || merchant ? 'high' : 'medium',
    });
  }

  return results;
}

export function buildCaptureFingerprint(item: {
  bookId: string;
  amount: number;
  date: string;
  note: string;
  sourceLabel?: string;
}): string {
  const normNote = item.note.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32);
  const normSrc = (item.sourceLabel ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
  return `${item.bookId}|${item.date}|${item.amount}|${normSrc}|${normNote}`;
}

export function toPendingCaptureItem(
  bookId: string,
  parsed: ParsedSmartTransaction,
): PendingCaptureItem {
  return {
    id: parsed.id || createId(),
    bookId,
    type: parsed.type,
    amount: parsed.amount,
    walletId: parsed.walletId,
    toWalletId: parsed.toWalletId,
    categoryId: parsed.categoryId,
    date: parsed.date,
    time: parsed.time,
    note: parsed.note,
    source: parsed.source,
    sourceLabel: parsed.sourceLabel,
    rawText: parsed.rawText,
    cardLastFour: parsed.cardLastFour,
    fingerprint: buildCaptureFingerprint({
      bookId,
      amount: parsed.amount,
      date: parsed.date,
      note: parsed.note,
      sourceLabel: parsed.sourceLabel,
    }),
    createdAt: nowIso(),
  };
}

export async function readPendingCaptures(
  db: TaksaDB = defaultDb,
): Promise<PendingCaptureItem[]> {
  try {
    const rec = await db.app_settings.get(PENDING_CAPTURES_KEY);
    if (!Array.isArray(rec?.value)) return [];
    return (rec.value as PendingCaptureItem[]).filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.bookId === 'string' &&
        typeof item.amount === 'number' &&
        item.amount > 0,
    );
  } catch {
    return [];
  }
}

export async function writePendingCaptures(
  items: PendingCaptureItem[],
  db: TaksaDB = defaultDb,
): Promise<PendingCaptureItem[]> {
  const trimmed = items.slice(0, MAX_PENDING_ITEMS);
  await db.app_settings.put({ key: PENDING_CAPTURES_KEY, value: trimmed });
  return trimmed;
}

export async function appendPendingCaptures(
  incoming: PendingCaptureItem[],
  db: TaksaDB = defaultDb,
): Promise<{ items: PendingCaptureItem[]; addedCount: number }> {
  const existing = await readPendingCaptures(db);
  const seen = new Set(existing.map((i) => i.fingerprint));
  const fresh: PendingCaptureItem[] = [];
  for (const item of incoming) {
    if (seen.has(item.fingerprint)) continue;
    seen.add(item.fingerprint);
    fresh.push(item);
  }
  if (fresh.length === 0) {
    return { items: existing, addedCount: 0 };
  }
  const merged = await writePendingCaptures([...fresh, ...existing], db);
  return { items: merged, addedCount: fresh.length };
}
