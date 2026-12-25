import { useEffect, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  CaretDown,
  CaretUp,
  Eye,
  EyeSlash,
  SlidersHorizontal,
} from '@phosphor-icons/react';
import {
  countVisibleDashboardSections,
  DASHBOARD_SECTION_META,
  isDashboardConfigDefault,
  moveDashboardSection,
  RECENT_LIMIT_OPTIONS,
  setAllDashboardSectionsVisible,
  toggleDashboardSection,
} from '../../data/dashboardLayout';
import { useTaksa } from '../../hooks/useTaksaStore';
import type { DashboardSectionId, HomeDashboardConfig } from '../../types/finance';
import { BottomSheet } from '../ui/BottomSheet';

function CompactSwitch({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
        checked
          ? 'bg-[#8538FD]'
          : 'bg-[var(--taksa-well-bg)] border border-[var(--taksa-border)]'
      }`}
    >
      <span
        className={`block w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function DashboardEditorSheet() {
  const {
    homeDashboard,
    updateHomeDashboard,
    resetHomeDashboard,
    dashboardEditorOpen,
    setDashboardEditorOpen,
  } = useTaksa();

  const [expandedDetails, setExpandedDetails] = useState<Partial<Record<DashboardSectionId, boolean>>>(
    {},
  );
  const topAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!dashboardEditorOpen) return;
    const scroller = topAnchorRef.current?.closest('.taksa-sheet-scroll');
    if (scroller) {
      scroller.scrollTop = 0;
    }
  }, [dashboardEditorOpen]);

  const visibleCount = countVisibleDashboardSections(homeDashboard);
  const totalCount = homeDashboard.sections.length;
  const isDefault = isDashboardConfigDefault(homeDashboard);

  const patchConfig = (patch: Partial<HomeDashboardConfig>) => {
    void updateHomeDashboard({ ...homeDashboard, ...patch });
  };

  const toggleDetails = (id: DashboardSectionId) => {
    setExpandedDetails((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderSectionDetails = (id: DashboardSectionId) => {
    if (id === 'hero') {
      const items: Array<{ key: keyof HomeDashboardConfig; label: string }> = [
        { key: 'heroShowBalance', label: 'Nominal saldo dan tombol privasi' },
        { key: 'heroShowCashflow', label: 'Ringkasan masuk dan keluar' },
        { key: 'heroShowQuickActions', label: '4 tombol aksi cepat (Keluar, Masuk, Transfer, Scan)' },
        { key: 'heroShowSearchButton', label: 'Tombol cari di pojok atas kartu' },
        { key: 'heroShowThemeButton', label: 'Tombol ganti tema di pojok atas kartu' },
      ];
      return (
        <div className="pt-2.5 mt-0.5 border-t border-[var(--taksa-border-subtle)] flex flex-col gap-2">
          {items.map((sub) => {
            const val = Boolean(homeDashboard[sub.key]);
            return (
              <div key={sub.key} className="flex items-center justify-between gap-3 py-0.5">
                <span className={`text-xs ${val ? 'text-ink' : 'text-muted'}`}>{sub.label}</span>
                <CompactSwitch
                  checked={val}
                  label={sub.label}
                  onToggle={() => patchConfig({ [sub.key]: !val })}
                />
              </div>
            );
          })}
        </div>
      );
    }

    if (id === 'quickChat') {
      const items: Array<{ key: keyof HomeDashboardConfig; label: string }> = [
        { key: 'quickChatShowVoice', label: 'Tombol rekam suara mikrofon' },
        { key: 'quickChatShowPendingButton', label: 'Tombol antrean dan tempel mutasi' },
      ];
      return (
        <div className="pt-2.5 mt-0.5 border-t border-[var(--taksa-border-subtle)] flex flex-col gap-2">
          {items.map((sub) => {
            const val = Boolean(homeDashboard[sub.key]);
            return (
              <div key={sub.key} className="flex items-center justify-between gap-3 py-0.5">
                <span className={`text-xs ${val ? 'text-ink' : 'text-muted'}`}>{sub.label}</span>
                <CompactSwitch
                  checked={val}
                  label={sub.label}
                  onToggle={() => patchConfig({ [sub.key]: !val })}
                />
              </div>
            );
          })}
        </div>
      );
    }

    if (id === 'wallets') {
      return (
        <div className="pt-2.5 mt-0.5 border-t border-[var(--taksa-border-subtle)] flex items-center justify-between gap-3 py-0.5">
          <span className={`text-xs ${homeDashboard.walletsShowAddTile ? 'text-ink' : 'text-muted'}`}>
            Tombol Tambah Dompet di ujung daftar
          </span>
          <CompactSwitch
            checked={homeDashboard.walletsShowAddTile}
            label="Tombol Tambah Dompet di ujung daftar"
            onToggle={() => patchConfig({ walletsShowAddTile: !homeDashboard.walletsShowAddTile })}
          />
        </div>
      );
    }

    if (id === 'recentTransactions') {
      return (
        <div className="pt-2.5 mt-0.5 border-t border-[var(--taksa-border-subtle)] flex items-center justify-between gap-3">
          <span className="text-xs text-muted">Jumlah baris tampil</span>
          <div className="inline-flex items-center gap-1.5">
            {RECENT_LIMIT_OPTIONS.map((count) => {
              const active = homeDashboard.recentLimit === count;
              return (
                <button
                  key={count}
                  type="button"
                  aria-pressed={active}
                  onClick={() => patchConfig({ recentLimit: count })}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-medium taksa-num transition-colors ${
                    active
                      ? 'bg-[#8538FD] text-white'
                      : 'bg-surface border border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                  }`}
                >
                  {count}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <BottomSheet
      open={dashboardEditorOpen}
      onClose={() => setDashboardEditorOpen(false)}
      title="Edit Dashboard Utama"
      subtitle="Atur tampilan dan urutan Beranda"
    >
      <div ref={topAnchorRef} className="flex flex-col gap-4">
        {/* Summary & Quick Bulk Actions */}
        <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal size={16} weight="duotone" className="text-primary shrink-0" aria-hidden="true" />
              <span className="taksa-num text-xs font-medium text-ink">
                {visibleCount} dari {totalCount} bagian tampil
              </span>
            </div>
            <span className="text-[11px] text-muted">Tersimpan otomatis</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={visibleCount === totalCount}
              onClick={() => void updateHomeDashboard(setAllDashboardSectionsVisible(homeDashboard, true))}
              className="min-h-[36px] px-2.5 rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-[11.5px] font-medium text-ink inline-flex items-center justify-center gap-1.5 hover:border-[#8538FD]/50 disabled:opacity-40 transition-colors"
            >
              <Eye size={14} weight="regular" aria-hidden="true" />
              <span>Semua</span>
            </button>
            <button
              type="button"
              disabled={visibleCount === 0}
              onClick={() => void updateHomeDashboard(setAllDashboardSectionsVisible(homeDashboard, false))}
              className="min-h-[36px] px-2.5 rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-[11.5px] font-medium text-ink inline-flex items-center justify-center gap-1.5 hover:border-[#8538FD]/50 disabled:opacity-40 transition-colors"
            >
              <EyeSlash size={14} weight="regular" aria-hidden="true" />
              <span>Sembunyi</span>
            </button>
            <button
              type="button"
              disabled={isDefault}
              onClick={() => void resetHomeDashboard()}
              className="min-h-[36px] px-2.5 rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-[11.5px] font-medium text-ink inline-flex items-center justify-center gap-1.5 hover:border-[#8538FD]/50 disabled:opacity-40 transition-colors"
            >
              <ArrowCounterClockwise size={14} weight="regular" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Full List of All 12 Dashboard Sections */}
        <div className="flex flex-col gap-2" role="list" aria-label="Daftar bagian Dashboard Utama">
          {homeDashboard.sections.map((section, idx) => {
            const meta = DASHBOARD_SECTION_META[section.id];
            const isFirst = idx === 0;
            const isLast = idx === totalCount - 1;
            const detailsOpen = Boolean(expandedDetails[section.id]);

            return (
              <div
                key={section.id}
                role="listitem"
                className={`rounded-2xl border p-3 flex flex-col gap-2 transition-colors ${
                  section.visible
                    ? 'bg-surface-alt/80 border-[var(--taksa-border-subtle)]'
                    : 'bg-surface/60 border-[var(--taksa-border-subtle)]/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={isFirst}
                      onClick={() =>
                        void updateHomeDashboard(moveDashboardSection(homeDashboard, section.id, 'up'))
                      }
                      aria-label={`Naikkan ${meta.title}`}
                      className="w-7 h-7 rounded-lg bg-surface border border-[var(--taksa-border-subtle)] flex items-center justify-center text-muted hover:text-ink active:scale-95 disabled:opacity-30 transition-colors"
                    >
                      <CaretUp size={13} weight="bold" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={isLast}
                      onClick={() =>
                        void updateHomeDashboard(moveDashboardSection(homeDashboard, section.id, 'down'))
                      }
                      aria-label={`Turunkan ${meta.title}`}
                      className="w-7 h-7 rounded-lg bg-surface border border-[var(--taksa-border-subtle)] flex items-center justify-center text-muted hover:text-ink active:scale-95 disabled:opacity-30 transition-colors"
                    >
                      <CaretDown size={13} weight="bold" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[13.5px] font-medium leading-snug ${
                        section.visible ? 'text-ink' : 'text-muted'
                      }`}
                    >
                      {meta.title}
                    </p>
                    <p className="text-[11.5px] text-muted leading-snug mt-0.5">
                      {meta.description}
                    </p>
                    {meta.dynamicNote ? (
                      <p className="text-[10.5px] text-muted/85 mt-0.5">{meta.dynamicNote}</p>
                    ) : null}
                    {meta.hasDetails && section.visible ? (
                      <button
                        type="button"
                        aria-expanded={detailsOpen}
                        onClick={() => toggleDetails(section.id)}
                        className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-medium text-primary hover:underline"
                      >
                        <span>{detailsOpen ? 'Tutup rincian' : 'Atur rincian'}</span>
                        {detailsOpen ? (
                          <CaretUp size={12} weight="bold" aria-hidden="true" />
                        ) : (
                          <CaretDown size={12} weight="bold" aria-hidden="true" />
                        )}
                      </button>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={section.visible}
                    aria-label={`Tampilkan ${meta.title}`}
                    onClick={() =>
                      void updateHomeDashboard(toggleDashboardSection(homeDashboard, section.id))
                    }
                    className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                      section.visible
                        ? 'bg-[#8538FD]'
                        : 'bg-[var(--taksa-well-bg)] border border-[var(--taksa-border)]'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                        section.visible ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {meta.hasDetails && section.visible && detailsOpen
                  ? renderSectionDetails(section.id)
                  : null}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setDashboardEditorOpen(false)}
          className="taksa-cta-pill w-full min-h-[46px] rounded-full text-xs font-semibold"
        >
          Selesai
        </button>
      </div>
    </BottomSheet>
  );
}
