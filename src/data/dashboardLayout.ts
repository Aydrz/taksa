import type {
  DashboardSectionId,
  HomeDashboardConfig,
  HomeDashboardRecentLimit,
  HomeDashboardSectionConfig,
} from '../types/finance';

export const DASHBOARD_SECTION_IDS: readonly DashboardSectionId[] = [
  'hero',
  'quickChat',
  'quickPresets',
  'dailySafe',
  'pendingCaptures',
  'updateBanner',
  'wallets',
  'marketWatchlist',
  'activePlans',
  'h1Bills',
  'dueReminders',
  'recentTransactions',
] as const;

export interface DashboardSectionMeta {
  id: DashboardSectionId;
  title: string;
  description: string;
  dynamicNote?: string;
  hasDetails?: boolean;
}

export const DASHBOARD_SECTION_META: Record<DashboardSectionId, DashboardSectionMeta> = {
  hero: {
    id: 'hero',
    title: 'Kartu Saldo Utama',
    description: 'Saldo tersedia, masuk/keluar, dan 4 aksi cepat',
    hasDetails: true,
  },
  quickChat: {
    id: 'quickChat',
    title: 'Catat Cepat & Suara',
    description: 'Ketik kalimat transaksi, mikrofon, dan antrean',
    hasDetails: true,
  },
  quickPresets: {
    id: 'quickPresets',
    title: 'Preset 1-Ketuk',
    description: 'Tombol cepat transaksi rutin sekali tekan',
  },
  dailySafe: {
    id: 'dailySafe',
    title: 'Kendali Harian',
    description: 'Ring pengeluaran hari ini dan sisa jatah harian',
  },
  pendingCaptures: {
    id: 'pendingCaptures',
    title: 'Antrean Perlu Dicek',
    description: 'Konfirmasi hasil tempel atau bagikan mutasi',
    dynamicNote: 'Tampil saat ada antrean',
  },
  updateBanner: {
    id: 'updateBanner',
    title: 'Info Pembaruan APK',
    description: 'Pemberitahuan jika versi Taksa baru tersedia',
    dynamicNote: 'Tampil saat ada update',
  },
  wallets: {
    id: 'wallets',
    title: 'Daftar Dompet',
    description: 'Strip horizontal ikon dan saldo dompet aktif',
    hasDetails: true,
  },
  marketWatchlist: {
    id: 'marketWatchlist',
    title: 'Pasar & Emas (XAU/IDR)',
    description: 'Harga emas spot realtime dan market pilihan',
  },
  activePlans: {
    id: 'activePlans',
    title: 'Ringkasan Rencana',
    description: 'Pantau rencana arus kas yang sedang berjalan',
    dynamicNote: 'Tampil saat ada rencana aktif',
  },
  h1Bills: {
    id: 'h1Bills',
    title: 'Pengingat Tagihan H-1',
    description: 'Peringatan tagihan rutin jatuh tempo besok',
    dynamicNote: 'Tampil saat ada tagihan besok',
  },
  dueReminders: {
    id: 'dueReminders',
    title: 'Rutin Jatuh Tempo',
    description: 'Daftar transaksi rutin yang perlu dicatat hari ini',
    dynamicNote: 'Tampil saat jatuh tempo',
  },
  recentTransactions: {
    id: 'recentTransactions',
    title: 'Transaksi Terbaru',
    description: 'Daftar transaksi terakhir di buku kas aktif',
    hasDetails: true,
  },
};

export const RECENT_LIMIT_OPTIONS: readonly HomeDashboardRecentLimit[] = [3, 6, 10] as const;

const LOCAL_DASHBOARD_KEY = 'taksa_home_dashboard_v1';
const VALID_SECTION_ID_SET = new Set<string>(DASHBOARD_SECTION_IDS);

export function buildDefaultHomeDashboardConfig(): HomeDashboardConfig {
  return {
    sections: DASHBOARD_SECTION_IDS.map((id) => ({ id, visible: true })),
    heroShowBalance: true,
    heroShowCashflow: true,
    heroShowQuickActions: true,
    heroShowSearchButton: true,
    heroShowThemeButton: true,
    quickChatShowVoice: true,
    quickChatShowPendingButton: true,
    walletsShowAddTile: true,
    recentLimit: 6,
  };
}

export function sanitizeHomeDashboardConfig(raw: unknown): HomeDashboardConfig {
  const defaults = buildDefaultHomeDashboardConfig();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const obj = raw as Partial<Record<keyof HomeDashboardConfig, unknown>>;
  const seen = new Set<DashboardSectionId>();
  const sections: HomeDashboardSectionConfig[] = [];

  if (Array.isArray(obj.sections)) {
    for (const entry of obj.sections) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as { id?: unknown; visible?: unknown };
      if (typeof rec.id !== 'string' || !VALID_SECTION_ID_SET.has(rec.id)) continue;
      const id = rec.id as DashboardSectionId;
      if (seen.has(id)) continue;
      seen.add(id);
      sections.push({
        id,
        visible: typeof rec.visible === 'boolean' ? rec.visible : true,
      });
    }
  }

  for (const id of DASHBOARD_SECTION_IDS) {
    if (!seen.has(id)) {
      sections.push({ id, visible: true });
    }
  }

  const asBool = (value: unknown, fallback: boolean): boolean =>
    typeof value === 'boolean' ? value : fallback;

  const recentLimit: HomeDashboardRecentLimit =
    obj.recentLimit === 3 || obj.recentLimit === 6 || obj.recentLimit === 10
      ? obj.recentLimit
      : defaults.recentLimit;

  return {
    sections,
    heroShowBalance: asBool(obj.heroShowBalance, defaults.heroShowBalance),
    heroShowCashflow: asBool(obj.heroShowCashflow, defaults.heroShowCashflow),
    heroShowQuickActions: asBool(obj.heroShowQuickActions, defaults.heroShowQuickActions),
    heroShowSearchButton: asBool(obj.heroShowSearchButton, defaults.heroShowSearchButton),
    heroShowThemeButton: asBool(obj.heroShowThemeButton, defaults.heroShowThemeButton),
    quickChatShowVoice: asBool(obj.quickChatShowVoice, defaults.quickChatShowVoice),
    quickChatShowPendingButton: asBool(
      obj.quickChatShowPendingButton,
      defaults.quickChatShowPendingButton,
    ),
    walletsShowAddTile: asBool(obj.walletsShowAddTile, defaults.walletsShowAddTile),
    recentLimit,
  };
}

export function toggleDashboardSection(
  config: HomeDashboardConfig,
  id: DashboardSectionId,
  visible?: boolean,
): HomeDashboardConfig {
  const safe = sanitizeHomeDashboardConfig(config);
  return {
    ...safe,
    sections: safe.sections.map((item) =>
      item.id === id ? { ...item, visible: visible ?? !item.visible } : item,
    ),
  };
}

export function moveDashboardSection(
  config: HomeDashboardConfig,
  id: DashboardSectionId,
  direction: 'up' | 'down',
): HomeDashboardConfig {
  const safe = sanitizeHomeDashboardConfig(config);
  const idx = safe.sections.findIndex((item) => item.id === id);
  if (idx < 0) return safe;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= safe.sections.length) return safe;
  const next = [...safe.sections];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return { ...safe, sections: next };
}

export function setAllDashboardSectionsVisible(
  config: HomeDashboardConfig,
  visible: boolean,
): HomeDashboardConfig {
  const safe = sanitizeHomeDashboardConfig(config);
  return {
    ...safe,
    sections: safe.sections.map((item) => ({ ...item, visible })),
  };
}

export function countVisibleDashboardSections(config: HomeDashboardConfig): number {
  return sanitizeHomeDashboardConfig(config).sections.filter((s) => s.visible).length;
}

export function isDashboardConfigDefault(config: HomeDashboardConfig): boolean {
  const safe = sanitizeHomeDashboardConfig(config);
  const def = buildDefaultHomeDashboardConfig();
  if (
    safe.heroShowBalance !== def.heroShowBalance ||
    safe.heroShowCashflow !== def.heroShowCashflow ||
    safe.heroShowQuickActions !== def.heroShowQuickActions ||
    safe.heroShowSearchButton !== def.heroShowSearchButton ||
    safe.heroShowThemeButton !== def.heroShowThemeButton ||
    safe.quickChatShowVoice !== def.quickChatShowVoice ||
    safe.quickChatShowPendingButton !== def.quickChatShowPendingButton ||
    safe.walletsShowAddTile !== def.walletsShowAddTile ||
    safe.recentLimit !== def.recentLimit
  ) {
    return false;
  }
  return safe.sections.every(
    (item, idx) => item.id === def.sections[idx]?.id && item.visible === def.sections[idx]?.visible,
  );
}

export function readHomeDashboardCacheSync(): HomeDashboardConfig | null {
  try {
    const raw = localStorage.getItem(LOCAL_DASHBOARD_KEY);
    if (!raw) return null;
    return sanitizeHomeDashboardConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeHomeDashboardCacheSync(config: HomeDashboardConfig): void {
  try {
    localStorage.setItem(LOCAL_DASHBOARD_KEY, JSON.stringify(sanitizeHomeDashboardConfig(config)));
  } catch {
    // Ignore storage restrictions
  }
}
