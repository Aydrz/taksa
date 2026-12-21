import type { TransactionType } from '../types/finance';
import {
  detectCardLastFour,
  inferCategoryId,
  matchWalletsInText,
  type SmartParserContext,
} from './smartParser';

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
}

const KNOWN_MERCHANTS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bindomaret\b/i, label: 'Indomaret' },
  { pattern: /\balfamart\b/i, label: 'Alfamart' },
  { pattern: /\balfamidi\b/i, label: 'Alfamidi' },
  { pattern: /\bsuper\s?indo\b/i, label: 'Superindo' },
  { pattern: /\bhypermart\b/i, label: 'Hypermart' },
  { pattern: /\btransmart\b/i, label: 'Transmart' },
  { pattern: /\bpertamina\b|\bspbu\b/i, label: 'SPBU Pertamina' },
  { pattern: /\bshell\b/i, label: 'SPBU Shell' },
  { pattern: /\bkopi\s+kenangan\b/i, label: 'Kopi Kenangan' },
  { pattern: /\bfore\s+coffee\b/i, label: 'Fore Coffee' },
  { pattern: /\bjanji\s+jiwa\b/i, label: 'Janji Jiwa' },
  { pattern: /\btomoro\b/i, label: 'Tomoro Coffee' },
  { pattern: /\bstarbucks\b/i, label: 'Starbucks' },
  { pattern: /\bmixue\b/i, label: 'Mixue' },
  { pattern: /\bsolaria\b/i, label: 'Solaria' },
  { pattern: /\bhokben\b|\bhoka\s*hoka\s*bento\b/i, label: 'HokBen' },
  { pattern: /\bkfc\b/i, label: 'KFC' },
  { pattern: /\bmcdonald'?s?\b/i, label: "McDonald's" },
  { pattern: /\bmie\s+gacoan\b|\bgacoan\b/i, label: 'Mie Gacoan' },
  { pattern: /\bchatime\b/i, label: 'Chatime' },
  { pattern: /\blawson\b/i, label: 'Lawson' },
  { pattern: /\bfamily\s?mart\b/i, label: 'FamilyMart' },
  { pattern: /\bkimia\s+farma\b/i, label: 'Kimia Farma' },
  { pattern: /\bapotek\s+k-?24\b/i, label: 'Apotek K-24' },
  { pattern: /\bguardian\b/i, label: 'Guardian' },
  { pattern: /\bwatsons\b/i, label: 'Watsons' },
  { pattern: /\bgramedia\b/i, label: 'Gramedia' },
  { pattern: /\bmr\.?\s*diy\b/i, label: 'MR.DIY' },
  { pattern: /\buniqlo\b/i, label: 'Uniqlo' },
  { pattern: /\bgrab\b/i, label: 'Grab' },
  { pattern: /\bgojek\b|\bgofood\b/i, label: 'Gojek' },
  { pattern: /\bshopee\b/i, label: 'Shopee' },
  { pattern: /\btokopedia\b/i, label: 'Tokopedia' },
];

const BOILERPLATE_LINE_RE =
  /^(?:pt\.?\s|cv\.?\s|tbk\b|npwp|jl\.?\s|jalan\s|telp|tlp|fax|hp\b|wa\b|struk|receipt|nota|invoice|kasir|cashier|tgl|tanggal|date|waktu|time|no\.?\s*(?:struk|nota|bon|trx|ref)|terima\s+kasih|thank\s+you|selamat\s+datang|welcome|www\.|http|@)/i;

const REJECT_AMOUNT_LINE_RE =
  /\b(?:kembali|kembalian|change|diskon|discount|potongan|hemat|voucher|ppn|pajak|tax|dpp|npwp|telp|tlp|hp|no\.?\s*(?:struk|nota|trx|ref|hp)|ref\b|trace\b|appr\b|terminal|tid\b|mid\b|poin\b|point\b|member\b|saldo\b|sisa\b)\b/i;

const PRIORITY_TOTAL_RULES: Array<{ re: RegExp; score: number }> = [
  {
    re: /\b(?:grand\s*total|total\s+bayar|total\s+belanja|total\s+tagihan|jumlah\s+bayar|total\s+pembayaran|total\s+akhir|net\s*total|total\s+harga|total\s+transaksi|amount\s+due|total\s+due)\b/i,
    score: 100,
  },
  {
    re: /\b(?:total\s*qris|bayar\s*qris|total\s*debit|total\s*tunai|total\s*rp)\b/i,
    score: 95,
  },
  {
    re: /(?:^|\s)total(?:\s*[:=.\-]|\s+rp|\s+\d|\s*$)/i,
    score: 82,
  },
  {
    re: /\b(?:tagihan|jumlah|nominal|dibayar|pembayaran)\b/i,
    score: 65,
  },
  {
    re: /\b(?:sub\s*total|subtotal)\b/i,
    score: 42,
  },
];

const PAYMENT_HINTS: Array<{ re: RegExp; label: string; providerId?: string }> = [
  { re: /\bgopay\b/i, label: 'GoPay', providerId: 'gopay' },
  { re: /\bovo\b/i, label: 'OVO', providerId: 'ovo' },
  { re: /\bdana\b/i, label: 'DANA', providerId: 'dana' },
  { re: /\bshopeepay\b/i, label: 'ShopeePay', providerId: 'shopeepay' },
  { re: /\blinkaja\b/i, label: 'LinkAja', providerId: 'linkaja' },
  { re: /\bqris\b/i, label: 'QRIS' },
  { re: /\b(?:mybca|bca|flazz)\b/i, label: 'BCA', providerId: 'bca' },
  { re: /\b(?:brimo|bri|brizzi)\b/i, label: 'BRI', providerId: 'bri' },
  { re: /\b(?:wondr|bni|tapcash)\b/i, label: 'BNI', providerId: 'bni' },
  { re: /\b(?:livin|mandiri|e-?money)\b/i, label: 'Mandiri', providerId: 'mandiri' },
  { re: /\b(?:bsi|byond)\b/i, label: 'BSI', providerId: 'bsi' },
  { re: /\b(?:seabank)\b/i, label: 'SeaBank', providerId: 'seabank' },
  { re: /\b(?:jago)\b/i, label: 'Bank Jago', providerId: 'jago' },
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
 */
export function parseOcrCurrencyToken(rawToken: string): number | null {
  let cleaned = rawToken
    .replace(/^(?:rp\.?|idr)\s*/i, '')
    .replace(/,-$/g, '')
    .replace(/[Oo]/g, '0')
    .replace(/[Il|]/g, '1')
    .replace(/\s+/g, '')
    .trim();

  if (!cleaned) return null;

  // Handle trailing decimal cents: ,00 or .00
  if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(cleaned)) {
    cleaned = cleaned.split(',')[0].replace(/\./g, '');
  } else if (/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(cleaned)) {
    cleaned = cleaned.split('.')[0].replace(/,/g, '');
  } else if (/^\d{1,3}(?:[.,]\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/[.,]/g, '');
  } else if (/^\d+[.,]00$/.test(cleaned)) {
    cleaned = cleaned.slice(0, -3);
  } else if (/^\d{3,9}$/.test(cleaned)) {
    // Plain integer rupiah (e.g. 25000)
  } else {
    return null;
  }

  const val = Number(cleaned);
  if (!Number.isSafeInteger(val) || val < 100 || val > 500_000_000) {
    return null;
  }
  return val;
}

function extractAmountsFromReceiptLine(line: string): number[] {
  // Strip dates and clock timestamps before hunting for prices
  const sanitized = line
    .replace(/\b\d{1,4}[/\-.]\d{1,2}[/\-.]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/(?:\*{2,}|x{2,})\s*\d{4}\b/gi, ' ');

  const results: number[] = [];
  const tokenRe = /(?:(?:rp\.?|idr)\s*)?[0-9OoIl]{1,3}(?:[.,][0-9OoIl]{3})+(?:[.,]\d{2})?(?:,-)?|(?:(?:rp\.?|idr)\s*)[0-9OoIl]{3,9}(?:,-)?|\b\d{4,8}\b/gi;

  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(sanitized)) !== null) {
    const raw = m[0];
    // Skip plain 4-digit years like 2025/2026 unless preceded by Rp
    if (/^(?:19|20)\d{2}$/.test(raw.trim())) continue;
    const val = parseOcrCurrencyToken(raw);
    if (val !== null) {
      results.push(val);
    }
  }
  return results;
}

function extractMerchantFromLines(lines: string[], fullText: string): string {
  for (const known of KNOWN_MERCHANTS) {
    if (known.pattern.test(fullText)) {
      return known.label;
    }
  }

  for (const rawLine of lines.slice(0, 7)) {
    const line = rawLine.replace(/[^A-Za-z0-9&'.\-\s]/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (line.length < 3 || line.length > 44) continue;
    if (BOILERPLATE_LINE_RE.test(line)) continue;
    const letterCount = (line.match(/[A-Za-z]/g) ?? []).length;
    const digitCount = (line.match(/\d/g) ?? []).length;
    if (letterCount < 3 || digitCount > letterCount) continue;
    return line
      .split(' ')
      .map((w) => (w.length <= 3 && w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
      .join(' ');
  }

  return 'Struk Belanja';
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

  const timeMatch = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/);
  if (timeMatch) {
    time = `${String(Number(timeMatch[1])).padStart(2, '0')}:${timeMatch[2]}`;
  }

  return { date, time };
}

/**
 * Extracts structured expense details (merchant, total amount, date/time, wallet, category)
 * from raw OCR text of an Indonesian thermal receipt or QRIS/payment screenshot.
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
  const merchant = extractMerchantFromLines(lines, fullText);
  const { date, time } = extractReceiptDateTime(fullText, ctx.defaultDate, ctx.defaultTime);

  let bestScore = -1;
  let bestAmount = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (REJECT_AMOUNT_LINE_RE.test(line)) continue;

    let lineScore = 0;
    for (const rule of PRIORITY_TOTAL_RULES) {
      if (rule.re.test(line)) {
        // Guard against "Total Item: 3" or "Total Qty: 2"
        if (/\b(?:total\s+(?:item|qty|barang|pcs|produk|hemat|diskon|poin|point))\b/i.test(line)) {
          continue;
        }
        lineScore = Math.max(lineScore, rule.score);
      }
    }

    if (lineScore > 0) {
      let amounts = extractAmountsFromReceiptLine(line);
      // Handle split-line OCR where label "TOTAL" is on line i and nominal is on line i+1
      if (amounts.length === 0 && i + 1 < lines.length && !REJECT_AMOUNT_LINE_RE.test(lines[i + 1])) {
        amounts = extractAmountsFromReceiptLine(lines[i + 1]);
      }
      if (amounts.length > 0) {
        const candidate = amounts[amounts.length - 1];
        // Prefer higher keyword priority; break ties in favor of lower-down line on receipt
        if (lineScore > bestScore || (lineScore === bestScore && candidate >= bestAmount)) {
          bestScore = lineScore;
          bestAmount = candidate;
        }
      }
    }
  }

  let confidence: ParsedReceiptResult['confidence'] = bestScore >= 65 ? 'high' : 'low';

  // Fallback: if no TOTAL label survived OCR, pick largest plausible non-rejected currency figure
  if (bestAmount === 0) {
    let fallbackMax = 0;
    for (const line of lines) {
      if (REJECT_AMOUNT_LINE_RE.test(line)) continue;
      if (/\b(?:tunai|cash|bayar)\b/i.test(line)) continue;
      const amounts = extractAmountsFromReceiptLine(line);
      for (const val of amounts) {
        if (val >= 500 && val > fallbackMax) {
          fallbackMax = val;
        }
      }
    }
    if (fallbackMax > 0) {
      bestAmount = fallbackMax;
      confidence = 'medium';
    }
  }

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

  const categoryId = inferCategoryId(
    `${merchant} ${fullText}`,
    'expense',
    ctx.categories,
    ctx.transactions,
  );

  return {
    merchant,
    amount: bestAmount,
    type: 'expense',
    date,
    time,
    walletId,
    categoryId,
    note: merchant,
    paymentHint,
    confidence,
    rawText: fullText,
  };
}

/**
 * Preprocesses a receipt photo/video frame onto an offscreen canvas (resize + grayscale +
 * contrast stretch) to significantly improve on-device OCR accuracy on faded thermal receipts.
 */
export function preprocessReceiptCanvas(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  maxDimension = 1400,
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
      // Stretch contrast + slight gamma push so dark ink pops against pale thermal background
      const stretched = Math.min(255, Math.max(0, Math.round(((lums[p] - minLum) / range) * 255)));
      const boosted = stretched < 145 ? Math.max(0, Math.round(stretched * 0.72)) : Math.min(255, Math.round(145 + (stretched - 145) * 1.15));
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
