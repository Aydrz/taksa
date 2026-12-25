import type { AppSettings, Book, Category, Wallet } from '../types/finance';
import { buildDefaultHomeDashboardConfig } from './dashboardLayout';

export function createId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function todayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentTimeLocal(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function currentMonthLocal(): string {
  return todayIsoLocal().slice(0, 7);
}

export interface DefaultCategoryTemplate {
  name: string;
  type: 'income' | 'expense';
  icon: string;
  color: string;
}

export const DEFAULT_CATEGORY_TEMPLATES: DefaultCategoryTemplate[] = [
  { name: 'Makan & Minum', type: 'expense', icon: 'Utensils', color: '#8538FD' },
  { name: 'Transportasi', type: 'expense', icon: 'Car', color: '#66B2FD' },
  { name: 'Tagihan', type: 'expense', icon: 'Receipt', color: '#E59B37' },
  { name: 'Belanja', type: 'expense', icon: 'ShoppingBag', color: '#FE8477' },
  { name: 'Kesehatan', type: 'expense', icon: 'HeartPulse', color: '#3FC6A0' },
  { name: 'Operasional', type: 'expense', icon: 'Briefcase', color: '#AD92FD' },
  { name: 'Hiburan', type: 'expense', icon: 'Film', color: '#F3BD7F' },
  { name: 'Lainnya', type: 'expense', icon: 'Tag', color: '#A1A1A5' },
  { name: 'Gaji', type: 'income', icon: 'Banknote', color: '#3FC6A0' },
  { name: 'Usaha', type: 'income', icon: 'Store', color: '#8538FD' },
  { name: 'Proyek Lepas', type: 'income', icon: 'Laptop', color: '#66B2FD' },
  { name: 'Hadiah', type: 'income', icon: 'Gift', color: '#E59B37' },
];

export function buildDefaultBook(name = 'Pribadi', sortOrder = 0): Book {
  const ts = nowIso();
  return {
    id: createId(),
    name,
    currency: 'IDR',
    icon: sortOrder === 0 ? 'Wallet' : 'Briefcase',
    isArchived: false,
    sortOrder,
    createdAt: ts,
    updatedAt: ts,
  };
}

export function buildDefaultCategories(bookId: string): Category[] {
  return DEFAULT_CATEGORY_TEMPLATES.map((tpl) => ({
    id: createId(),
    bookId,
    name: tpl.name,
    type: tpl.type,
    icon: tpl.icon,
    color: tpl.color,
    isDefault: true,
    isArchived: false,
  }));
}

export function buildDefaultWallet(
  bookId: string,
  name = 'Tunai',
  initialBalance = 0,
  type: Wallet['type'] = 'cash',
): Wallet {
  const ts = nowIso();
  return {
    id: createId(),
    bookId,
    name,
    type,
    initialBalance: Math.trunc(initialBalance),
    currentBalance: Math.trunc(initialBalance),
    color: '#8538FD',
    icon: type === 'cash' ? 'Banknote' : type === 'bank' ? 'Landmark' : 'Smartphone',
    isArchived: false,
    createdAt: ts,
    updatedAt: ts,
  };
}

export function buildDefaultSettings(activeBookId: string): AppSettings {
  return {
    activeBookId,
    theme: 'dark',
    privacyBlur: false,
    pinEnabled: false,
    pinHash: null,
    pinSalt: null,
    autoLockMinutes: 5,
    biometricEnabled: false,
    dailyReminderEnabled: false,
    dailyReminderTime: '21:00',
    billReminderH1Enabled: true,
    homeDashboard: buildDefaultHomeDashboardConfig(),
    lastBackupAt: null,
    onboardingCompleted: false,
    schemaVersion: 1,
  };
}
