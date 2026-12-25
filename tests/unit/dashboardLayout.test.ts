import { describe, expect, it } from 'vitest';
import {
  buildDefaultHomeDashboardConfig,
  countVisibleDashboardSections,
  DASHBOARD_SECTION_IDS,
  isDashboardConfigDefault,
  moveDashboardSection,
  sanitizeHomeDashboardConfig,
  setAllDashboardSectionsVisible,
  toggleDashboardSection,
} from '../../src/data/dashboardLayout';

describe('dashboardLayout', () => {
  it('membangun konfigurasi bawaan mencakup seluruh 12 bagian tampil', () => {
    const def = buildDefaultHomeDashboardConfig();
    expect(def.sections).toHaveLength(DASHBOARD_SECTION_IDS.length);
    expect(def.sections.map((s) => s.id)).toEqual([...DASHBOARD_SECTION_IDS]);
    expect(countVisibleDashboardSections(def)).toBe(DASHBOARD_SECTION_IDS.length);
    expect(def.heroShowBalance).toBe(true);
    expect(def.heroShowCashflow).toBe(true);
    expect(def.heroShowQuickActions).toBe(true);
    expect(def.heroShowSearchButton).toBe(true);
    expect(def.heroShowThemeButton).toBe(true);
    expect(def.quickChatShowVoice).toBe(true);
    expect(def.quickChatShowPendingButton).toBe(true);
    expect(def.walletsShowAddTile).toBe(true);
    expect(def.recentLimit).toBe(6);
    expect(isDashboardConfigDefault(def)).toBe(true);
  });

  it('bisa menyembunyikan bagian apa pun termasuk hero, pasar emas, maupun keseluruhan 12 bagian', () => {
    let cfg = buildDefaultHomeDashboardConfig();
    cfg = toggleDashboardSection(cfg, 'hero', false);
    cfg = toggleDashboardSection(cfg, 'marketWatchlist', false);
    cfg = toggleDashboardSection(cfg, 'quickPresets', false);

    expect(cfg.sections.find((s) => s.id === 'hero')?.visible).toBe(false);
    expect(cfg.sections.find((s) => s.id === 'marketWatchlist')?.visible).toBe(false);
    expect(cfg.sections.find((s) => s.id === 'quickPresets')?.visible).toBe(false);
    expect(countVisibleDashboardSections(cfg)).toBe(DASHBOARD_SECTION_IDS.length - 3);
    expect(isDashboardConfigDefault(cfg)).toBe(false);

    const hiddenAll = setAllDashboardSectionsVisible(cfg, false);
    expect(countVisibleDashboardSections(hiddenAll)).toBe(0);

    const shownAll = setAllDashboardSectionsVisible(hiddenAll, true);
    expect(countVisibleDashboardSections(shownAll)).toBe(DASHBOARD_SECTION_IDS.length);
  });

  it('mengubah urutan bagian naik dan turun dengan batas aman', () => {
    const def = buildDefaultHomeDashboardConfig();
    // Moving top element up is a no-op
    const unchangedTop = moveDashboardSection(def, 'hero', 'up');
    expect(unchangedTop.sections[0].id).toBe('hero');

    // Move recentTransactions up one position
    const movedUp = moveDashboardSection(def, 'recentTransactions', 'up');
    expect(movedUp.sections[movedUp.sections.length - 2].id).toBe('recentTransactions');
    expect(isDashboardConfigDefault(movedUp)).toBe(false);

    // Move hero down once
    const heroDown = moveDashboardSection(def, 'hero', 'down');
    expect(heroDown.sections[0].id).toBe('quickChat');
    expect(heroDown.sections[1].id).toBe('hero');
  });

  it('mensanitasi input korup, duplikat, id tak dikenal, serta melengkapi bagian baru otomatis', () => {
    const cleaned = sanitizeHomeDashboardConfig({
      sections: [
        { id: 'wallets', visible: false },
        { id: 'wallets', visible: true },
        { id: 'unknown_widget', visible: false },
        { id: 'hero', visible: false },
      ],
      heroShowQuickActions: false,
      heroShowBalance: 'invalid',
      recentLimit: 10,
    });

    expect(cleaned.sections).toHaveLength(DASHBOARD_SECTION_IDS.length);
    expect(cleaned.sections[0]).toEqual({ id: 'wallets', visible: false });
    expect(cleaned.sections[1]).toEqual({ id: 'hero', visible: false });
    expect(cleaned.heroShowQuickActions).toBe(false);
    expect(cleaned.heroShowBalance).toBe(true);
    expect(cleaned.recentLimit).toBe(10);

    const badLimit = sanitizeHomeDashboardConfig({ recentLimit: 99 });
    expect(badLimit.recentLimit).toBe(6);
  });
});
