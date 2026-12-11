const CURRENCY_PREFIX: Record<string, string> = {
  IDR: 'Rp ',
  USD: '$',
  EUR: '€',
  SGD: 'S$',
  MYR: 'RM ',
};

export function formatMoney(
  amount: number,
  currency = 'IDR',
  options?: { signed?: boolean; masked?: boolean; compact?: boolean },
): string {
  if (options?.masked) return '••••••••';
  const prefix = CURRENCY_PREFIX[currency] ?? `${currency} `;
  const abs = Math.abs(Math.trunc(amount));
  const sign = amount < 0 ? '-' : options?.signed && amount > 0 ? '+' : '';

  if (options?.compact && abs >= 1_000_000) {
    const millions = (abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1).replace('.', ',');
    return `${sign}${prefix}${millions} jt`;
  }
  if (options?.compact && abs >= 10_000) {
    const thousands = Math.round(abs / 1_000);
    return `${sign}${prefix}${thousands} rb`;
  }

  const formatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(abs);
  return `${sign}${prefix}${formatted}`;
}

export function formatNumberInput(digitsOnly: string): string {
  const clean = digitsOnly.replace(/\D/g, '');
  if (!clean) return '';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(clean));
}

export function parseNumberInput(value: string): number {
  const clean = value.replace(/\D/g, '');
  if (!clean) return 0;
  const parsed = Number.parseInt(clean, 10);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

const MONTHS_FULL_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const MONTHS_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export function formatMonthLabel(monthISO: string): string {
  const [y, m] = monthISO.split('-').map(Number);
  const idx = Math.max(0, Math.min(11, (m || 1) - 1));
  return `${MONTHS_FULL_ID[idx]} ${y}`;
}

export function formatDayHeading(dateISO: string, todayISO: string): string {
  if (dateISO === todayISO) return 'Hari Ini';
  const [ty, tm, td] = todayISO.split('-').map(Number);
  const yesterday = new Date(Date.UTC(ty, tm - 1, td - 1));
  const yISO = `${yesterday.getUTCFullYear()}-${String(yesterday.getUTCMonth() + 1).padStart(2, '0')}-${String(yesterday.getUTCDate()).padStart(2, '0')}`;
  if (dateISO === yISO) return 'Kemarin';

  const [y, m, d] = dateISO.split('-').map(Number);
  const idx = Math.max(0, Math.min(11, (m || 1) - 1));
  return `${d} ${MONTHS_SHORT_ID[idx]} ${y}`;
}

export function formatShortDate(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const idx = Math.max(0, Math.min(11, (m || 1) - 1));
  return `${d} ${MONTHS_SHORT_ID[idx]} ${y}`;
}

export function shiftMonth(monthISO: string, delta: number): string {
  const [y, m] = monthISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}
