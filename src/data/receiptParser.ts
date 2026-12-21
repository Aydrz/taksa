import type { TransactionType } from '../types/finance';
import {
  cleanTransactionName,
  detectCardLastFour,
  inferCategoryId,
  matchWalletsInText,
  type SmartParserContext,
} from './smartParser';

export interface ParsedReceiptItem {
  name: string;
  price: number;
}

export interface ParsedReceiptResult {
  merchant: string;
  amount: number;
  type: TransactionType;
  date: string;
  time: string;
  walletId: string;
  categoryId: string | null;
  note: string;
  paymentHint: string | null;
  confidence: 'high' | 'medium' | 'low';
  rawText: string;
  candidateAmounts: number[];
  detectedItems: ParsedReceiptItem[];
}

interface ExtractedAmountToken {
  value: number;
  formatted: boolean;
  hasCurrency: boolean;
}

const KNOWN_MERCHANTS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bindomaret\b/i, label: 'Indomaret' },
  { pattern: /\balfamart\b/i, label: 'Alfamart' },
  { pattern: /\balfamidi\b/i, label: 'Alfamidi' },
  { pattern: /\bsuper\s?indo\b/i, label: 'Superindo' },
  { pattern: /\bhypermart\b/i, label: 'Hypermart' },
  { pattern: /\btransmart\b/i, label: 'Transmart' },
  { pattern: /\blotte\s*mart\b/i, label: 'Lotte Mart' },
  { pattern: /\bcircle\s*k\b/i, label: 'Circle K' },
  { pattern: /\bpertamina\b|\bspbu\b/i, label: 'SPBU Pertamina' },
  { pattern: /\bspbu\s*shell\b|\bshell\b/i, label: 'SPBU Shell' },
  { pattern: /\bspbu\s*bp\b|\bbp\s*akr\b/i, label: 'SPBU BP' },
  { pattern: /\bkopi\s+kenangan\b/i, label: 'Kopi Kenangan' },
  { pattern: /\bfore\s+coffee\b/i, label: 'Fore Coffee' },
  { pattern: /\bjanji\s+jiwa\b/i, label: 'Janji Jiwa' },
  { pattern: /\btomoro\b/i, label: 'Tomoro Coffee' },
  { pattern: /\bpoint\s+coffee\b/i, label: 'Point Coffee' },
  { pattern: /\bstarbucks\b/i, label: 'Starbucks' },
  { pattern: /\bmixue\b/i, label: 'Mixue' },
  { pattern: /\bsolaria\b/i, label: 'Solaria' },
  { pattern: /\bhokben\b|\bhoka\s*hoka\s*bento\b/i, label: 'HokBen' },
  { pattern: /\bkfc\b/i, label: 'KFC' },
  { pattern: /\bmcdonald'?s?\b/i, label: "McDonald's" },
  { pattern: /\bburger\s+king\b/i, label: 'Burger King' },
  { pattern: /\bpizza\s+hut\b/i, label: 'Pizza Hut' },
  { pattern: /\bdomino'?s\b/i, label: "Domino's Pizza" },
  { pattern: /\bricheese\b/i, label: 'Richeese Factory' },
  { pattern: /\bmie\s+gacoan\b|\bgacoan\b/i, label: 'Mie Gacoan' },
  { pattern: /\bj\.?\s*co\b/i, label: 'J.CO' },
  { pattern: /\bholland\s+bakery\b/i, label: 'Holland Bakery' },
  { pattern: /\bchatime\b/i, label: 'Chatime' },
  { pattern: /\blawson\b/i, label: 'Lawson' },
  { pattern: /\bfamily\s?mart\b/i, label: 'FamilyMart' },
  { pattern: /\bkimia\s+farma\b/i, label: 'Kimia Farma' },
  { pattern: /\bapotek\s+k-?24\b/i, label: 'Apotek K-24' },
  { pattern: /\bguardian\b/i, label: 'Guardian' },
  { pattern: /\bwatsons\b/i, label: 'Watsons' },
  { pattern: /\bgramedia\b/i, label: 'Gramedia' },
  { pattern: /\bmr\.?\s*diy\b/i, label: 'MR.DIY' },
  { pattern: /\bace\s+hardware\b|\bazko\b/i, label: 'AZKO' },
  { pattern: /\buniqlo\b/i, label: 'Uniqlo' },
  { pattern: /\bminiso\b/i, label: 'Miniso' },
  { pattern: /\bgrab\b/i, label: 'Grab' },
  { pattern: /\bgojek\b|\bgofood\b/i, label: 'Gojek' },
  { pattern: /\bshopee\b/i, label: 'Shopee' },
  { pattern: /\btokopedia\b/i, label: 'Tokopedia' },
  { pattern: /\bpln\b|\btoken\s+listrik\b/i, label: 'Listrik PLN' },
  { pattern: /\bpdam\b/i, label: 'PDAM' },
  { pattern: /\bindihome\b/i, label: 'IndiHome' },
];

const BOILERPLATE_HEADER_RE =
  /^(?:pt\.?\s|cv\.?\s|ud\.?\s|tbk\b|npwp|jl\.?\s|jalan\s|gg\.?\s|gang\s|komp\.?\s|ruko\s|blok\s|rt\s*\d|rw\s*\d|kec\.?\s|kab\.?\s|kota\s|prov\.?\s|telp|tlp|fax|hp\b|wa\b|call\s+center|struk|receipt|nota|invoice|kasir|cashier|tgl|tanggal|date|waktu|time|no\.?\s*(?:struk|nota|bon|trx|ref|telp|hp|order|antrian)|id\s*(?:transaksi|pesanan|order)|terima\s+kasih|thank\s+you|selamat\s+datang|welcome|www\.|http|@|transaksi\s+berhasil|pembayaran\s+berhasil|transfer\s+berhasil|transfer\s+masuk|dana\s+masuk|berhasil\s+dibayar|berhasil\s+diterima|payment\s+success|detail\s+transaksi|rincian\s+transaksi|bukti\s+(?:transaksi|pembayaran|transfer)|metode\s+pembayaran|sumber\s+dana|status|berhasil|sukses|selesai|kembali|bagikan|unduh|cetak|4g\b|5g\b|lte\b|wifi\b|telkomsel\b|indosat\b|xl\b|tri\b|by\.?u\b|smartfren\b|pos[-\s]?\d)/i;

const REJECT_AMOUNT_LINE_RE =
  /\b(?:kembali(?:an)?|change|diskon|discount|disc\.?|potongan|hemat|anda\s+hemat|voucher|promo|cashback|ppn|pajak|tax|dpp|pb1|service\s+charge|biaya\s+layanan|biaya\s+admin|admin\s+fee|ongkir|ongkos\s+kirim|npwp|telp|tlp|fax|no\.?\s*(?:struk|nota|bon|trx|ref|hp|telp|rek|rekening|order|kartu)|id\s*(?:transaksi|order|pesanan|pelanggan)|order\s*id|ref\b|rrn\b|stan\b|trace\b|appr(?:oval)?\b|auth\b|batch\b|terminal\b|tid\b|mid\b|aid\b|poin\b|point\b|member\b|saldo\b|sisa\b|kode\s+bayar|barcode|rekening)\b/i;

const TENDERED_CASH_LINE_RE =
  /^\s*(?:tunai|cash|uang\s+tunai|bayar\s+tunai|dibayarkan|uang\s+diterima|cash\s+tendered)\b/i;

const CHANGE_LINE_RE = /\b(?:kembali(?:an)?|change)\b/i;

const SUCCESS_BANNER_RE =
  /\b(?:pembayaran\s+berhasil|transaksi\s+berhasil|transfer\s+(?:masuk\s+)?berhasil|berhasil\s+(?:dibayar|dikirim|diterima)|payment\s+successful?|bayar\s+berhasil)\b/i;

const PRIORITY_TOTAL_RULES: Array<{ re: RegExp; score: number }> = [
  {
    re: /\b(?:grand\s*total|total\s+bayar|total\s+belanja|total\s+tagihan|jumlah\s+bayar|jumlah\s+transfer|total\s+pembayaran|total\s+transaksi|total\s+akhir|total\s+pesanan|net\s*total|netto|total\s+harga|nominal\s+transaksi|nominal\s+transfer|yang\s+harus\s+dibayar|kamu\s+bayar|amount\s+due|total\s+due)\b/i,
    score: 100,
  },
  {
    re: /\b(?:total\s*qris|bayar\s*qris|total\s*debit|total\s*kredit|total\s*non\s*tunai|total\s*tunai|total\s*rp|total\s*\(incl|total\s*\+)\b/i,
    score: 95,
  },
  {
    re: /\bharga\s+jual\b/i,
    score: 91,
  },
  {
    re: /\b(?:total\s+item|total\s+belanjaan)\b/i,
    score: 88,
  },
  {
    re: /(?:^|\s)(?:total|ttl|jml\s+bayar|jumlah)(?:\s*[:=.\-]|\s+rp|\s+idr|\s+\d|\s*$)/i,
    score: 84,
  },
  {
    re: /\b(?:tagihan|nominal|dibayar|pembayaran|amount)\b/i,
    score: 64,
  },
  {
    re: /\b(?:sub\s*total|subtotal)\b/i,
    score: 45,
  },
];

const PAYMENT_HINTS: Array<{ re: RegExp; label: string; providerId?: string }> = [
  { re: /\bgopay\b|\bgo-?pay\b/i, label: 'GoPay', providerId: 'gopay' },
  { re: /\bovo\b/i, label: 'OVO', providerId: 'ovo' },
  { re: /\b(?:saldo\s+dana|via\s+dana|pakai\s+dana|metode.*\bdana\b|\bdana\s+id\b)\b/i, label: 'DANA', providerId: 'dana' },
  { re: /\bshopeepay\b|\bspay\b/i, label: 'ShopeePay', providerId: 'shopeepay' },
  { re: /\blinkaja\b/i, label: 'LinkAja', providerId: 'linkaja' },
  { re: /\b(?:mybca|m-?bca|bca|flazz)\b/i, label: 'BCA', providerId: 'bca' },
  { re: /\b(?:brimo|bri|brizzi)\b/i, label: 'BRI', providerId: 'bri' },
  { re: /\b(?:wondr|bni|tapcash)\b/i, label: 'BNI', providerId: 'bni' },
  { re: /\b(?:livin'?|mandiri|e-?money)\b/i, label: 'Mandiri', providerId: 'mandiri' },
  { re: /\b(?:bsi|byond)\b/i, label: 'BSI', providerId: 'bsi' },
  { re: /\bseabank\b/i, label: 'SeaBank', providerId: 'seabank' },
  { re: /\b(?:bank\s*jago|jago)\b/i, label: 'Bank Jago', providerId: 'jago' },
  { re: /\bblu\s*by\s*bca\b/i, label: 'blu BCA', providerId: 'blu' },
  { re: /\bjenius\b/i, label: 'Jenius', providerId: 'jenius' },
  { re: /\bqris\b/i, label: 'QRIS' },
  { re: /\b(?:tunai|cash)\b/i, label: 'Tunai', providerId: 'cash' },
];

const MONTHS_MAP: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, november: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

/**
 * Normalizes a noisy OCR currency token into an integer IDR rupiah value.
 * Strictly rejects leading-zero codes (phone numbers, receipt IDs) and huge unformatted barcodes.
 */
export function parseOcrCurrencyToken(rawToken: string): number | null {
  const hasCurrencyPrefix = /^(?:rp\.?|idr)\s*/i.test(rawToken.trim());
  const strippedPrefix = rawToken
    .trim()
    .replace(/^(?:rp\.?|idr)\s*/i, '')
    .replace(/,-$/g, '')
    .trim();

  if (!strippedPrefix) return null;

  // Reject tokens containing alphabetic letters other than OCR-confusable O/o/I/l/|
  if (/[A-HJ-NP-Za-km-np-z]/.test(strippedPrefix)) return null;

  // Require at least half of non-separator chars to be real digits so words like "IO.OOO" don't false-match
  const coreChars = strippedPrefix.replace(/[.,\s]/g, '');
  const realDigits = (coreChars.match(/[0-9]/g) ?? []).length;
  if (coreChars.length === 0 || (!hasCurrencyPrefix && realDigits < Math.ceil(coreChars.length * 0.6))) {
    return null;
  }

  let cleaned = strippedPrefix
    .replace(/[Oo]/g, '0')
    .replace(/[Il|]/g, '1');

  // Allow single space thousand grouping only when preceded by Rp/IDR (e.g. "Rp 45 000")
  if (hasCurrencyPrefix && /^\d{1,3}(?:\s\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\s+/g, '');
  } else {
    cleaned = cleaned.replace(/\s+/g, '');
  }

  if (!cleaned) return null;

  // Leading zero followed by more digits is an ID/phone/receipt number, never a Rupiah total
  if (/^0\d/.test(cleaned)) return null;

  let formatted = false;
  if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(cleaned)) {
    cleaned = cleaned.split(',')[0].replace(/\./g, '');
    formatted = true;
  } else if (/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(cleaned)) {
    cleaned = cleaned.split('.')[0].replace(/,/g, '');
    formatted = true;
  } else if (/^\d{1,3}(?:[.,]\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/[.,]/g, '');
    formatted = true;
  } else if (/^\d+[.,]00$/.test(cleaned)) {
    cleaned = cleaned.slice(0, -3);
    formatted = true;
  } else if (/^\d{3,7}$/.test(cleaned)) {
    // Plain unformatted integer (3 to 7 digits max; 8+ unformatted digits are almost always barcodes/IDs)
  } else {
    return null;
  }

  const val = Number(cleaned);
  if (!Number.isSafeInteger(val) || val < 100 || val > 250_000_000) {
    return null;
  }
  if (!formatted && !hasCurrencyPrefix && val > 5_000_000) {
    return null;
  }
  return val;
}

function sanitizeLineForAmountScan(line: string): string {
  return line
    .replace(/\b\d{1,4}[/\-.]\d{1,2}[/\-.]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/(?:\*{2,}|x{2,})\s*\d{4}\b/gi, ' ')
    .replace(/(?:\+62|08)\d[\d\-\s]{6,14}/g, ' ')
    .replace(/\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b/g, ' ')
    .replace(/\b\d{2}\.\d{3}\.\d{2}\b/g, ' ')
    .replace(/\b\d{9,}\b/g, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:ml|l|ltr|liter|gr|gram|g|kg|pcs|pc|pack|box|btl|botol|cup|x)\b/gi, ' ')
    .replace(/\b(?:no|id|ref|trx|inv|pos|km|rt|rw|blok|jl|kode|stan|trace|batch|appr)\.?\s*[:#-]?\s*\d[\d.\-]*/gi, ' ');
}

function extractAmountTokensFromReceiptLine(line: string): ExtractedAmountToken[] {
  const sanitized = sanitizeLineForAmountScan(line);
  const results: ExtractedAmountToken[] = [];

  const tokenRe =
    /(?:(?:rp\.?|idr)\s*)[0-9OoIl]{1,3}(?:[.,\s][0-9OoIl]{3})+(?:[.,]\d{2})?(?:,-)?|(?:(?:rp\.?|idr)\s*)[0-9OoIl]{3,7}(?:[.,]00)?(?:,-)?|\b[1-9][0-9OoIl]{0,2}(?:[.,][0-9OoIl]{3})+(?:[.,]\d{2})?(?:,-)?\b|\b[1-9]\d{2,6}\b/gi;

  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(sanitized)) !== null) {
    const raw = m[0].trim();
    if (/^(?:19|20)\d{2}$/.test(raw)) continue;
    const val = parseOcrCurrencyToken(raw);
    if (val !== null) {
      const hasCurrency = /^(?:rp\.?|idr)/i.test(raw);
      const formatted = hasCurrency || /[.,]/.test(raw);
      results.push({ value: val, formatted, hasCurrency });
    }
  }
  return results;
}

function extractAmountsFromReceiptLine(line: string): number[] {
  return extractAmountTokensFromReceiptLine(line).map((t) => t.value);
}

function detectReceiptTransactionType(fullText: string): TransactionType {
  const lower = fullText.toLowerCase();
  const hasExplicitIncome =
    /\b(?:transfer\s+masuk|dana\s+masuk|uang\s+masuk|berhasil\s+diterima|terima\s+dana|pemasukan|kredit\s+rekening)\b/i.test(
      lower,
    );
  const hasExplicitExpense =
    /\b(?:pembayaran\s+berhasil|total\s+belanja|total\s+bayar|qris|struk\s+belanja|kembalian|kembali\b)\b/i.test(
      lower,
    );
  return hasExplicitIncome && !hasExplicitExpense ? 'income' : 'expense';
}

function extractLabeledMerchant(lines: string[]): string {
  const sameLineRe =
    /^(?:nama\s+merchant|merchant|outlet|toko|bayar\s+ke|transfer\s+ke|penerima|nama\s+penerima|pengirim|tujuan|kepada)\s*[:\-]?\s+(.{2,44})$/i;
  const labelOnlyRe =
    /^(?:nama\s+merchant|merchant|outlet|toko|bayar\s+ke|transfer\s+ke|penerima|nama\s+penerima|pengirim|tujuan|kepada)\s*[:\-]?$/i;

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].trim();
    const same = raw.match(sameLineRe);
    if (same?.[1]) {
      const candidate = sanitizeMerchantCandidate(same[1]);
      if (candidate) return candidate;
    }
    if (labelOnlyRe.test(raw) && i + 1 < lines.length) {
      const candidate = sanitizeMerchantCandidate(lines[i + 1]);
      if (candidate) return candidate;
    }
  }
  return '';
}

function sanitizeMerchantCandidate(raw: string): string {
  const line = raw
    .replace(/\b(?:rp\.?|idr)\s*[\d.,OoIl]+/gi, ' ')
    .replace(/[^A-Za-z0-9&'.\-\s]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (line.length < 3 || line.length > 44) return '';
  if (BOILERPLATE_HEADER_RE.test(line)) return '';
  if (REJECT_AMOUNT_LINE_RE.test(line)) return '';
  if (/\b(?:total|subtotal|tunai|cash|kembali|harga\s+jual)\b/i.test(line)) return '';
  const letterCount = (line.match(/[A-Za-z]/g) ?? []).length;
  const digitCount = (line.match(/\d/g) ?? []).length;
  if (letterCount < 3 || digitCount > Math.floor(letterCount * 0.5)) return '';

  const formatted = line
    .split(' ')
    .map((w) => {
      if (w.length <= 3 && w === w.toUpperCase() && /^[A-Z]+$/.test(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(' ');
  return cleanTransactionName(formatted, formatted);
}

function extractMerchantFromLines(lines: string[], fullText: string): string {
  // 1. Explicit merchant/recipient/sender labels on digital QRIS & transfer receipts
  const labeled = extractLabeledMerchant(lines);
  if (labeled) {
    for (const known of KNOWN_MERCHANTS) {
      if (known.pattern.test(labeled)) return known.label;
    }
    return labeled;
  }

  // 2. Known Indonesian retail/F&B/fuel/pharmacy brands
  for (const known of KNOWN_MERCHANTS) {
    if (known.pattern.test(fullText)) {
      return known.label;
    }
  }

  // 3. Clean top header line (skipping phone status bars, addresses, PT/CV, dates, totals)
  for (const rawLine of lines.slice(0, 9)) {
    const candidate = sanitizeMerchantCandidate(rawLine);
    if (candidate) return candidate;
  }

  return 'Struk Belanja';
}

function extractDetectedItems(lines: string[], totalLineIndex: number): ParsedReceiptItem[] {
  const limit = totalLineIndex >= 0 ? totalLineIndex : lines.length;
  const items: ParsedReceiptItem[] = [];

  for (let i = 0; i < limit; i += 1) {
    const line = lines[i];
    if (REJECT_AMOUNT_LINE_RE.test(line) || TENDERED_CASH_LINE_RE.test(line) || CHANGE_LINE_RE.test(line)) {
      continue;
    }
    if (BOILERPLATE_HEADER_RE.test(line)) continue;
    if (/\b(?:total|subtotal|sub\s+total|harga\s+jual|jumlah)\b/i.test(line)) continue;

    const tokens = extractAmountTokensFromReceiptLine(line);
    const priceTok = [...tokens].reverse().find((t) => t.formatted && t.value >= 500);
    if (!priceTok) continue;

    const rawName = line
      .replace(/(?:(?:rp\.?|idr)\s*)?[0-9OoIl]{1,3}(?:[.,][0-9OoIl]{3})+(?:[.,]\d{2})?(?:,-)?/gi, ' ')
      .replace(/^\s*\d+\s*[xX*]\s*/, '')
      .replace(/\s+\d+\s*[xX*]?\s*$/, '')
      .replace(/[^A-Za-z0-9&'.\-\s]/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    const letterCount = (rawName.match(/[A-Za-z]/g) ?? []).length;
    if (letterCount < 3 || rawName.length > 48) continue;

    const formatted = rawName
      .split(' ')
      .map((w) => (w.length <= 3 && w === w.toUpperCase() && /^[A-Z]+$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
      .join(' ');
    const cleanName = cleanTransactionName(formatted, '');
    if (cleanName.length >= 2) {
      items.push({ name: cleanName, price: priceTok.value });
    }
  }

  return items.slice(0, 12);
}

function extractReceiptDateTime(
  text: string,
  defaultDate: string,
  defaultTime: string,
): { date: string; time: string } {
  let date = defaultDate;
  let time = defaultTime;

  const isoMatch = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      date = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  } else {
    const dmyMatch = text.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](20\d{2}|\d{2})\b/);
    if (dmyMatch) {
      const d = Number(dmyMatch[1]);
      const m = Number(dmyMatch[2]);
      const rawY = Number(dmyMatch[3]);
      const y = rawY < 100 ? 2000 + rawY : rawY;
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2020 && y <= 2035) {
        date = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    } else {
      const wordMatch = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d{2})\b/);
      if (wordMatch) {
        const d = Number(wordMatch[1]);
        const m = MONTHS_MAP[wordMatch[2].toLowerCase()];
        const y = Number(wordMatch[3]);
        if (m && d >= 1 && d <= 31) {
          date = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
      }
    }
  }

  // Prefer timestamps paired with a date or appearing after phone status bar (line 0)
  const timeMatches = Array.from(text.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/g));
  if (timeMatches.length > 0) {
    const chosen = timeMatches.length > 1 && (timeMatches[0].index ?? 0) < 12 ? timeMatches[1] : timeMatches[0];
    time = `${String(Number(chosen[1])).padStart(2, '0')}:${chosen[2]}`;
  }

  return { date, time };
}

/**
 * Extracts structured transaction details (merchant, total amount, type, items, date/time,
 * wallet, category, candidate amounts) from raw OCR text of an Indonesian thermal receipt
 * or QRIS / e-wallet / m-banking screenshot.
 */
export function parseReceiptOcrText(
  rawOcrText: string,
  ctx: SmartParserContext,
): ParsedReceiptResult {
  const lines = rawOcrText
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const fullText = lines.join('\n');
  const txType = detectReceiptTransactionType(fullText);
  const merchant = extractMerchantFromLines(lines, fullText);
  const { date, time } = extractReceiptDateTime(fullText, ctx.defaultDate, ctx.defaultTime);

  // Track tendered cash & change for mathematical cross-check (TUNAI - KEMBALI = TOTAL)
  let tenderedCash = 0;
  let changeAmount = 0;
  for (const line of lines) {
    if (TENDERED_CASH_LINE_RE.test(line)) {
      const toks = extractAmountTokensFromReceiptLine(line);
      const best = [...toks].reverse().find((t) => t.formatted || t.value >= 1000);
      if (best) tenderedCash = best.value;
    } else if (CHANGE_LINE_RE.test(line)) {
      const toks = extractAmountTokensFromReceiptLine(line);
      const best = [...toks].reverse().find((t) => t.formatted || t.value >= 100);
      if (best) changeAmount = best.value;
    }
  }
  const cashDiffTotal =
    tenderedCash > 0 && changeAmount > 0 && tenderedCash > changeAmount
      ? tenderedCash - changeAmount
      : 0;

  interface ScoredCandidate {
    amount: number;
    score: number;
    lineIndex: number;
  }
  const scoredCandidates: ScoredCandidate[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (REJECT_AMOUNT_LINE_RE.test(line)) continue;
    if (TENDERED_CASH_LINE_RE.test(line)) continue;

    let lineScore = 0;
    let isTotalItemLine = false;
    for (const rule of PRIORITY_TOTAL_RULES) {
      if (rule.re.test(line)) {
        if (/\b(?:total\s+(?:hemat|diskon|disc|poin|point|potongan|ppn|pajak|cashback))\b/i.test(line)) {
          continue;
        }
        if (/\b(?:total\s+(?:item|qty|barang|pcs|produk))\b/i.test(line)) {
          isTotalItemLine = true;
        }
        lineScore = Math.max(lineScore, rule.score);
      }
    }

    if (lineScore > 0) {
      let tokens = extractAmountTokensFromReceiptLine(line);
      // For Alfamart-style "Total Item  3   24.500", ignore tiny item counts and require a formatted price >= 500
      if (isTotalItemLine) {
        tokens = tokens.filter((t) => (t.formatted || t.hasCurrency) && t.value >= 500);
      }

      // Handle split-line OCR where label "GRAND TOTAL" is on line i and nominal is on line i+1 or i+2
      if (tokens.length === 0 && !isTotalItemLine) {
        for (let offset = 1; offset <= 2 && i + offset < lines.length; offset += 1) {
          const nextLine = lines[i + offset];
          if (REJECT_AMOUNT_LINE_RE.test(nextLine) || TENDERED_CASH_LINE_RE.test(nextLine)) break;
          const nextTokens = extractAmountTokensFromReceiptLine(nextLine);
          if (nextTokens.length > 0) {
            tokens = nextTokens;
            break;
          }
          if (!/^(?:rp\.?|idr|:|-|=|\s)*$/i.test(nextLine)) {
            break;
          }
        }
      }

      if (tokens.length > 0) {
        const formatted = tokens.filter((t) => t.formatted || t.hasCurrency);
        const pick = (formatted.length > 0 ? formatted : tokens)[
          (formatted.length > 0 ? formatted : tokens).length - 1
        ];
        if (pick.value >= 100) {
          scoredCandidates.push({
            amount: pick.value,
            score: lineScore + (pick.formatted ? 4 : 0),
            lineIndex: i,
          });
        }
      }
    }

    // Handle digital QRIS/m-banking proof hero amount directly beneath "Pembayaran Berhasil" / "Transfer Berhasil"
    if (SUCCESS_BANNER_RE.test(line)) {
      for (let offset = 0; offset <= 2 && i + offset < lines.length; offset += 1) {
        const probe = lines[i + offset];
        if (REJECT_AMOUNT_LINE_RE.test(probe)) continue;
        const toks = extractAmountTokensFromReceiptLine(probe).filter(
          (t) => t.hasCurrency || t.formatted,
        );
        if (toks.length > 0) {
          scoredCandidates.push({
            amount: toks[toks.length - 1].value,
            score: 86,
            lineIndex: i + offset,
          });
          break;
        }
      }
    }
  }

  // Cross-check with TUNAI - KEMBALI mathematical identity
  if (cashDiffTotal >= 500) {
    let matchedExisting = false;
    for (const c of scoredCandidates) {
      if (c.amount === cashDiffTotal) {
        c.score += 25;
        matchedExisting = true;
      }
    }
    if (!matchedExisting) {
      scoredCandidates.push({
        amount: cashDiffTotal,
        score: 90,
        lineIndex: lines.length - 1,
      });
    }
  }

  // Pick highest-scoring total; break ties by preferring lower line on receipt
  scoredCandidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.lineIndex - a.lineIndex;
  });

  let bestAmount = scoredCandidates[0]?.amount ?? 0;
  let bestScore = scoredCandidates[0]?.score ?? -1;
  let bestLineIndex = scoredCandidates[0]?.lineIndex ?? -1;

  const detectedItems = extractDetectedItems(lines, bestLineIndex);

  // Boost confidence if item sum matches a scored candidate
  if (detectedItems.length >= 2) {
    const itemsSum = detectedItems.reduce((sum, item) => sum + item.price, 0);
    for (const c of scoredCandidates) {
      if (c.amount === itemsSum) {
        c.score += 8;
      }
    }
    scoredCandidates.sort((a, b) => (b.score !== a.score ? b.score - a.score : b.lineIndex - a.lineIndex));
    bestAmount = scoredCandidates[0]?.amount ?? bestAmount;
    bestScore = scoredCandidates[0]?.score ?? bestScore;
    bestLineIndex = scoredCandidates[0]?.lineIndex ?? bestLineIndex;
  }

  let confidence: ParsedReceiptResult['confidence'] = bestScore >= 65 ? 'high' : 'low';

  // Fallback when no TOTAL keyword survived OCR: prefer explicit Rp/formatted currency figures
  const fallbackPool: ExtractedAmountToken[] = [];
  if (bestAmount === 0) {
    for (const line of lines) {
      if (REJECT_AMOUNT_LINE_RE.test(line) || TENDERED_CASH_LINE_RE.test(line)) continue;
      if (/\b(?:tunai|cash|bayar)\b/i.test(line)) continue;
      for (const tok of extractAmountTokensFromReceiptLine(line)) {
        if (tok.value >= 500) {
          fallbackPool.push(tok);
        }
      }
    }
    const preferred = fallbackPool.filter((t) => t.hasCurrency);
    const formatted = fallbackPool.filter((t) => t.formatted);
    const pool = preferred.length > 0 ? preferred : formatted.length > 0 ? formatted : fallbackPool;
    if (pool.length > 0) {
      bestAmount = pool.reduce((max, t) => Math.max(max, t.value), 0);
      confidence = 'medium';
    }
  }

  // Build deduplicated 1-tap candidate amounts (chosen total first, up to 3 distinct amounts)
  const candidateSet = new Set<number>();
  if (bestAmount > 0) candidateSet.add(bestAmount);
  for (const c of scoredCandidates) {
    if (c.amount > 0 && candidateSet.size < 3) candidateSet.add(c.amount);
  }
  for (const tok of fallbackPool.filter((t) => t.formatted).sort((a, b) => b.value - a.value)) {
    if (tok.value > 0 && candidateSet.size < 3) candidateSet.add(tok.value);
  }
  const candidateAmounts = Array.from(candidateSet);

  let paymentHint: string | null = null;
  let forcedProviderId: string | undefined;
  for (const hint of PAYMENT_HINTS) {
    if (hint.re.test(fullText)) {
      paymentHint = hint.label;
      forcedProviderId = hint.providerId;
      break;
    }
  }

  const cardLastFour = detectCardLastFour(fullText);
  const { matched: matchedWallets } = matchWalletsInText(
    fullText,
    ctx.wallets,
    cardLastFour,
    forcedProviderId,
  );
  const activeWallets = ctx.wallets.filter((w) => !w.isArchived);
  const walletId = matchedWallets[0]?.id ?? activeWallets[0]?.id ?? '';

  const itemsText = detectedItems.map((it) => it.name).join(' ');
  const categoryQuery =
    merchant === 'Struk Belanja'
      ? `${itemsText} ${fullText}`
      : `${merchant} ${itemsText} ${fullText}`;
  const categoryId = inferCategoryId(
    categoryQuery,
    txType,
    ctx.categories,
    ctx.transactions,
  );

  // If receipt header was unreadable/generic ("Struk Belanja") and items were detected, use clean item name
  const resolvedNote =
    merchant === 'Struk Belanja' && detectedItems.length > 0
      ? detectedItems.length === 1
        ? detectedItems[0].name
        : `${detectedItems[0].name} + ${detectedItems.length - 1} lainnya`
      : merchant;

  return {
    merchant,
    amount: bestAmount,
    type: txType,
    date,
    time,
    walletId,
    categoryId,
    note: resolvedNote,
    paymentHint,
    confidence,
    rawText: fullText,
    candidateAmounts,
    detectedItems,
  };
}

/**
 * Preprocesses a receipt photo/video frame onto an offscreen canvas (resize + grayscale +
 * contrast stretch) for Tesseract.js fallback on Web/PWA. Native Android ML Kit uses clean RGB.
 */
export function preprocessReceiptCanvas(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  maxDimension = 1800,
): HTMLCanvasElement {
  const srcWidth =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width
        : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height
        : source.height;

  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const scale = Math.min(1, maxDimension / Math.max(safeW, safeH));
  const width = Math.max(1, Math.round(safeW * scale));
  const height = Math.max(1, Math.round(safeH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.drawImage(source, 0, 0, width, height);

  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;

    let minLum = 255;
    let maxLum = 0;
    const lums = new Uint8Array(width * height);

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      lums[p] = lum;
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }

    const range = Math.max(24, maxLum - minLum);
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const stretched = Math.min(255, Math.max(0, Math.round(((lums[p] - minLum) / range) * 255)));
      const boosted =
        stretched < 145
          ? Math.max(0, Math.round(stretched * 0.72))
          : Math.min(255, Math.round(145 + (stretched - 145) * 1.15));
      data[i] = boosted;
      data[i + 1] = boosted;
      data[i + 2] = boosted;
      data[i + 3] = 255;
    }

    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Keep raw canvas draw if image read is blocked.
  }

  return canvas;
}

export { extractAmountsFromReceiptLine };
