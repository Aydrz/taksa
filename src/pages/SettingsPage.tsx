import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Archive,
  ArrowsClockwise,
  CheckCircle,
  ClipboardText,
  Clock,
  DownloadSimple,
  FileCsv,
  Fingerprint,
  FolderOpen,
  FolderSimple,
  Lock,
  Palette,
  Plus,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  SquaresFour,
  Tag,
  Trash,
  UploadSimple,
} from '@phosphor-icons/react';
import { AUTO_BACKUP_KEEP_OPTIONS } from '../data/autoBackupService';
import {
  countVisibleDashboardSections,
  isDashboardConfigDefault,
} from '../data/dashboardLayout';
import {
  buildTransactionsCsv,
  parseBackupJson,
  triggerFileDownload,
} from '../data/backupService';
import { hashPin, isValidPinFormat, verifyPin } from '../data/pinCrypto';
import { useAppUpdater } from '../hooks/useAppUpdater';
import { useAsyncAction, useKeyedAsyncAction } from '../hooks/useAsyncAction';
import { useTaksa } from '../hooks/useTaksaStore';
import type { BackupPayloadV1, CategoryType, ThemePreference } from '../types/finance';
import { isNativeAndroid } from '../utils/nativeAndroid';
import {
  authenticateWithNativeBiometric,
  getNativeBiometricStatus,
  getNativeWidgetPinSupport,
  requestLocalReminderPermission,
  requestPinAndroidWidget,
  type AndroidWidgetKind,
  type BiometricStatus,
} from '../utils/nativeDeviceBridge';
import { ActionButton, LoadingSpinner } from '../components/ui/ActionButton';
import { BottomSheet } from '../components/ui/BottomSheet';
import { AVAILABLE_ICON_NAMES, CategoryIcon } from '../components/ui/CategoryIcon';
import { TaksaSelect } from '../components/ui/TaksaSelect';

const CAT_COLORS = ['#8538FD', '#3FC6A0', '#66B2FD', '#E59B37', '#FE8477', '#A1A1A5'];

export function SettingsPage() {
  const {
    settings,
    activeBook,
    allBooksWallets,
    categories,
    transactions,
    pendingCaptures,
    selectedMonth,
    setPendingReviewOpen,
    homeDashboard,
    resetHomeDashboard,
    setDashboardEditorOpen,
    setTheme,
    createCategory,
    updateCategory,
    updateSecuritySettings,
    exportBackupPayload,
    restoreBackupPayload,
    autoBackupConfig,
    autoBackupSupported,
    pickAutoBackupFolder,
    toggleAutoBackupEnabled,
    setAutoBackupKeepDays,
    triggerAutoBackupNow,
    loadAutoBackupForRestore,
    disconnectAutoBackup,
    refreshAutoBackupStatus,
    notify,
  } = useTaksa();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [restorePreview, setRestorePreview] = useState<BackupPayloadV1 | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<CategoryType>('expense');
  const [catIcon, setCatIcon] = useState('Tag');
  const [catColor, setCatColor] = useState('#8538FD');

  const [pinSheetOpen, setPinSheetOpen] = useState(false);
  const [pinStep, setPinStep] = useState<'set' | 'disable'>('set');
  const [pinCurrent, setPinCurrent] = useState('');
  const [pinNew, setPinNew] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const exportCsvAction = useAsyncAction({ minDurationMs: 140 });
  const exportJsonAction = useAsyncAction({ minDurationMs: 180 });
  const autoBackupPickAction = useAsyncAction();
  const autoBackupRunAction = useAsyncAction({ minDurationMs: 160 });
  const autoBackupRestoreAction = useAsyncAction();
  const autoBackupDisconnectAction = useAsyncAction();
  const restoreAction = useAsyncAction();
  const saveCategoryAction = useAsyncAction();
  const savePinAction = useAsyncAction();
  const categoryRowAction = useKeyedAsyncAction();
  const [biometricStatus, setBiometricStatus] = useState<BiometricStatus | null>(null);
  const [togglingBio, setTogglingBio] = useState(false);
  const [widgetPinSupported, setWidgetPinSupported] = useState(false);
  const [pinningWidget, setPinningWidget] = useState<AndroidWidgetKind | null>(null);
  const nativeAndroid = isNativeAndroid();

  const refreshDeviceStatus = useCallback(async () => {
    const bio = await getNativeBiometricStatus();
    setBiometricStatus(bio);
    await refreshAutoBackupStatus();
    if (!nativeAndroid) return;
    const pinOk = await getNativeWidgetPinSupport();
    setWidgetPinSupported(pinOk);
  }, [nativeAndroid, refreshAutoBackupStatus]);

  const handlePinWidget = async (kind: AndroidWidgetKind) => {
    if (!nativeAndroid || pinningWidget) return;
    setPinningWidget(kind);
    try {
      const ok = await requestPinAndroidWidget(kind);
      if (ok) {
        notify(
          kind === 'summary'
            ? 'Konfirmasi penambahan Widget Saldo di layar utama HP.'
            : 'Konfirmasi penambahan Widget Pintasan Cepat di layar utama HP.',
        );
      } else {
        notify('Peluncur HP ini tidak mendukung pasang otomatis. Tekan tahan layar utama lalu pilih Widget > Taksa.');
      }
    } finally {
      setPinningWidget(null);
    }
  };

  useEffect(() => {
    void refreshDeviceStatus();
    if (!nativeAndroid) return;
    const onFocus = () => {
      void refreshDeviceStatus();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [nativeAndroid, refreshDeviceStatus]);

  const handleToggleBiometric = async () => {
    if (togglingBio || !settings?.pinEnabled) return;
    const next = !settings.biometricEnabled;
    if (!nativeAndroid || !biometricStatus?.available) {
      notify(biometricStatus?.label || 'Biometrik tersedia di aplikasi Android APK.');
      return;
    }
    setTogglingBio(true);
    try {
      if (next) {
        const res = await authenticateWithNativeBiometric(
          'Konfirmasi sidik jari atau wajah untuk mengaktifkan buka kunci biometrik',
        );
        if (!res.authenticated) {
          notify(res.error || 'Aktivasi biometrik dibatalkan.');
          return;
        }
      }
      await updateSecuritySettings({ biometricEnabled: next });
      notify(next ? 'Buka kunci biometrik diaktifkan.' : 'Buka kunci biometrik dimatikan.');
    } finally {
      setTogglingBio(false);
    }
  };

  const handleToggleDailyReminder = async () => {
    const next = !settings?.dailyReminderEnabled;
    if (next) {
      await requestLocalReminderPermission();
    }
    await updateSecuritySettings({
      dailyReminderEnabled: next,
      dailyReminderTime: settings?.dailyReminderTime || '21:00',
    });
    notify(
      next
        ? `Pengingat harian diatur pukul ${settings?.dailyReminderTime || '21:00'}.`
        : 'Pengingat harian dimatikan.',
    );
  };

  const handleToggleBillH1Reminder = async () => {
    const next = !(settings?.billReminderH1Enabled ?? true);
    if (next) {
      await requestLocalReminderPermission();
    }
    await updateSecuritySettings({ billReminderH1Enabled: next });
    notify(next ? 'Pengingat tagihan H-1 diaktifkan.' : 'Pengingat tagihan H-1 dimatikan.');
  };
  const {
    installed,
    autoCheckEnabled,
    setAutoCheckEnabled,
    checking,
    lastCheckedAt,
    lastResult,
    latestRelease,
    updateAvailable,
    checkError,
    checkNow,
    openUpdateSheet,
  } = useAppUpdater();

  const handleExportCsv = async () => {
    await exportCsvAction.run(async () => {
      try {
        const csv = buildTransactionsCsv(transactions, allBooksWallets, categories, true);
        const slug = (activeBook?.name ?? 'taksa').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        await triggerFileDownload(`taksa-${slug}-${selectedMonth}.csv`, csv, 'text/csv;charset=utf-8;');
        notify(isNativeAndroid() ? 'Berkas CSV siap disimpan atau dibagikan.' : 'Berkas CSV berhasil diunduh.');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal mengekspor berkas CSV.');
      }
    });
  };

  const handlePrintPdf = () => {
    if (isNativeAndroid()) {
      notify('Gunakan Ekspor CSV atau Backup JSON untuk menyimpan laporan di perangkat Android.');
      return;
    }
    window.print();
  };

  const handleExportJson = async () => {
    await exportJsonAction.run(async () => {
      try {
        const payload = await exportBackupPayload();
        const json = JSON.stringify(payload, null, 2);
        await triggerFileDownload(
          `taksa-backup-v1-${payload.exportedAt.slice(0, 10)}.json`,
          json,
          'application/json;charset=utf-8;',
        );
        notify(
          isNativeAndroid()
            ? 'Cadangan JSON siap disimpan atau dibagikan.'
            : 'Cadangan JSON penuh berhasil diunduh.',
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal membuat cadangan JSON.');
      }
    });
  };

  const handleRestoreFromAutoFolder = async () => {
    if (autoBackupRestoreAction.busy) return;
    setRestoreError(null);
    await autoBackupRestoreAction.run(async () => {
      const res = await loadAutoBackupForRestore();
      if (!res.payload) {
        setRestoreError(res.error || 'Belum ada cadangan JSON di folder backup otomatis.');
        return;
      }
      setRestorePreview(res.payload);
    });
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      setRestorePreview(parsed);
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Berkas cadangan tidak valid.');
    }
  };

  const confirmRestore = async () => {
    if (!restorePreview || restoreAction.busy) return;
    const done = await restoreAction.run(async () => {
      await restoreBackupPayload(restorePreview);
      return true;
    });
    if (done) {
      setRestorePreview(null);
    }
  };

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!catName.trim() || saveCategoryAction.busy) return;
    const saved = await saveCategoryAction.run(async () => {
      await createCategory({
        name: catName,
        type: catType,
        icon: catIcon,
        color: catColor,
      });
      return true;
    });
    if (saved) {
      setCatName('');
      setCatSheetOpen(false);
    }
  };

  const handleSavePin = async (e: FormEvent) => {
    e.preventDefault();
    if (savePinAction.busy) return;
    setPinError(null);

    if (pinStep === 'disable') {
      if (!settings?.pinHash || !settings.pinSalt) return;
      const disabledOk = await savePinAction.run(async () => {
        const valid = await verifyPin(pinCurrent, settings.pinHash!, settings.pinSalt!);
        if (!valid) {
          setPinError('PIN saat ini tidak cocok.');
          return false;
        }
        await updateSecuritySettings({ pinEnabled: false, pinHash: null, pinSalt: null });
        notify('Kunci PIN dinonaktifkan.');
        return true;
      });
      if (disabledOk) {
        setPinSheetOpen(false);
      }
      return;
    }

    if (!isValidPinFormat(pinNew)) {
      setPinError('PIN harus berupa tepat 6 digit angka.');
      return;
    }
    if (pinNew !== pinConfirm) {
      setPinError('Konfirmasi PIN tidak sama.');
      return;
    }
    const enabledOk = await savePinAction.run(async () => {
      const { hash, salt } = await hashPin(pinNew);
      await updateSecuritySettings({
        pinEnabled: true,
        pinHash: hash,
        pinSalt: salt,
      });
      notify('Kunci PIN 6 digit diaktifkan.');
      return true;
    });
    if (enabledOk) {
      setPinNew('');
      setPinConfirm('');
      setPinSheetOpen(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="taksa-title text-[34px] text-ink pt-1">
        <span className="block">Pengaturan</span>
        <span className="block taksa-title-muted">Data</span>
      </h1>

      {/* Theme Selector (3-state: Dark, Light, System) */}
      <section aria-label="Tema tampilan" className="taksa-card p-4 flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <Palette size={19} weight="duotone" className="text-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink">Tema Tampilan</h2>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'dark', label: 'Gelap' },
              { id: 'light', label: 'Terang' },
              { id: 'system', label: 'Sistem' },
            ] as Array<{ id: ThemePreference; label: string }>
          ).map((item) => {
            const active = settings?.theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => void setTheme(item.id)}
                className={`min-h-[44px] rounded-full text-xs font-semibold border transition-[background-color,color,border-color,transform] duration-200 ease-[var(--ease-taksa)] active:scale-95 ${
                  active
                    ? 'taksa-cta-pill border-transparent'
                    : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-[var(--taksa-border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal size={18} weight="duotone" className="text-primary shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink">Dashboard Utama</p>
              <p className="taksa-num text-[11px] text-muted truncate mt-0.5">
                {countVisibleDashboardSections(homeDashboard)} dari {homeDashboard.sections.length} bagian tampil
                {isDashboardConfigDefault(homeDashboard) ? ' · Bawaan' : ' · Dikustomisasi'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {!isDashboardConfigDefault(homeDashboard) ? (
              <button
                type="button"
                onClick={() => void resetHomeDashboard()}
                className="min-h-[36px] px-3 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium text-muted hover:text-ink"
              >
                Reset
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setDashboardEditorOpen(true)}
              className="min-h-[36px] px-3.5 rounded-full bg-[#8538FD]/14 border border-[#8538FD]/40 text-xs font-semibold text-primary hover:bg-[#8538FD]/20 active:scale-95 transition-colors"
            >
              Edit
            </button>
          </div>
        </div>
      </section>

      {/* Reports & Backup JSON */}
      <section aria-label="Ekspor laporan dan cadangan" className="taksa-card p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Laporan & Cadangan Lokal</h2>
          {settings?.lastBackupAt ? (
            <span className="text-[11px] text-muted">
              Cadangan terakhir: {settings.lastBackupAt.slice(0, 10)}
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <ActionButton
            type="button"
            variant="secondary"
            loading={exportCsvAction.busy}
            loadingLabel="Menyiapkan..."
            onClick={() => void handleExportCsv()}
            className="min-h-[48px] px-3.5 rounded-2xl text-xs"
          >
            <FileCsv size={17} weight="duotone" aria-hidden="true" />
            Ekspor CSV
          </ActionButton>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="min-h-[48px] px-3.5 rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink inline-flex items-center justify-center gap-2 hover:border-[#8538FD]"
          >
            <Printer size={17} weight="duotone" aria-hidden="true" />
            Cetak / PDF
          </button>
          <ActionButton
            type="button"
            loading={exportJsonAction.busy}
            loadingLabel="Menyiapkan..."
            onClick={() => void handleExportJson()}
            className="min-h-[48px] px-3.5 text-xs"
          >
            <DownloadSimple size={17} weight="bold" aria-hidden="true" />
            Backup JSON
          </ActionButton>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[48px] px-3.5 rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink inline-flex items-center justify-center gap-2 hover:border-[#8538FD]"
          >
            <UploadSimple size={17} weight="duotone" aria-hidden="true" />
            Pulihkan JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
            aria-label="Pilih berkas cadangan JSON"
          />
        </div>

        {restoreError ? (
          <p role="alert" className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2.5">
            {restoreError}
          </p>
        ) : null}

        {/* Auto-Backup JSON to Device Folder (Android SAF + Desktop Folder) */}
        <div className="pt-3 border-t border-[var(--taksa-border-subtle)] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FolderSimple size={18} weight="duotone" className="text-primary shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">Backup Otomatis JSON (Lokal)</p>
                <p className="text-[11px] text-muted leading-snug">
                  Simpan ke folder HP tanpa cloud & tahan uninstall
                </p>
              </div>
            </div>
            <span
              className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                autoBackupConfig.enabled && autoBackupConfig.hasFolderAccess
                  ? 'bg-success/15 text-success'
                  : 'bg-surface-alt text-muted'
              }`}
            >
              {autoBackupConfig.enabled && autoBackupConfig.hasFolderAccess ? 'Aktif' : 'Nonaktif'}
            </span>
          </div>

          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-[11px] text-muted">Folder Tujuan</p>
                <p className="text-xs font-medium text-ink truncate mt-0.5">
                  {autoBackupConfig.folderLabel
                    ? autoBackupConfig.folderLabel
                    : autoBackupSupported
                      ? 'Belum dipilih'
                      : 'Tersedia di Android APK / Chrome Desktop'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <ActionButton
                  type="button"
                  variant="secondary"
                  loading={autoBackupPickAction.busy}
                  loadingLabel="Membuka..."
                  disabled={!autoBackupSupported}
                  onClick={() => void autoBackupPickAction.run(() => pickAutoBackupFolder())}
                  className="min-h-[36px] px-3 rounded-full text-xs"
                >
                  <FolderOpen size={14} weight="duotone" aria-hidden="true" />
                  <span>{autoBackupConfig.folderLabel ? 'Ganti' : 'Pilih Folder'}</span>
                </ActionButton>
                {autoBackupConfig.folderLabel ? (
                  <button
                    type="button"
                    disabled={autoBackupDisconnectAction.busy}
                    onClick={() => void autoBackupDisconnectAction.run(() => disconnectAutoBackup())}
                    aria-label="Putuskan folder backup otomatis"
                    className="w-9 h-9 rounded-full bg-danger/12 text-danger flex items-center justify-center hover:bg-danger/20 disabled:opacity-50"
                  >
                    <Trash size={14} weight="duotone" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>

            {autoBackupSupported ? (
              <>
                <div className="pt-2.5 border-t border-[var(--taksa-border-subtle)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink">Otomatis simpan saat data berubah</p>
                    <p className="text-[11px] text-muted">
                      Menulis taksa-autobackup-latest.json + rotasi harian
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoBackupConfig.enabled && autoBackupConfig.hasFolderAccess}
                    aria-label="Aktifkan backup otomatis JSON ke folder perangkat"
                    onClick={() =>
                      void toggleAutoBackupEnabled(
                        !(autoBackupConfig.enabled && autoBackupConfig.hasFolderAccess),
                      )
                    }
                    className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                      autoBackupConfig.enabled && autoBackupConfig.hasFolderAccess
                        ? 'bg-[#8538FD]'
                        : 'bg-[var(--taksa-well-bg)] border border-[var(--taksa-border)]'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                        autoBackupConfig.enabled && autoBackupConfig.hasFolderAccess
                          ? 'translate-x-6'
                          : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <span className="text-[11px] text-muted">Simpan cadangan harian:</span>
                  <div className="inline-flex items-center gap-1">
                    {AUTO_BACKUP_KEEP_OPTIONS.map((days) => {
                      const active = autoBackupConfig.keepDays === days;
                      return (
                        <button
                          key={days}
                          type="button"
                          onClick={() => void setAutoBackupKeepDays(days)}
                          className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-semibold taksa-num transition-colors ${
                            active
                              ? 'bg-[#8538FD] text-white'
                              : 'bg-surface border border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                          }`}
                        >
                          {days} hr
                        </button>
                      );
                    })}
                  </div>
                </div>

                {autoBackupConfig.hasFolderAccess ? (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <ActionButton
                      type="button"
                      variant="secondary"
                      loading={autoBackupRunAction.busy}
                      loadingLabel="Menyimpan..."
                      onClick={() => void autoBackupRunAction.run(() => triggerAutoBackupNow())}
                      className="min-h-[40px] px-3 rounded-xl text-xs"
                    >
                      <ArrowsClockwise size={14} weight="bold" aria-hidden="true" />
                      <span>Backup Sekarang</span>
                    </ActionButton>
                    <ActionButton
                      type="button"
                      variant="secondary"
                      loading={autoBackupRestoreAction.busy}
                      loadingLabel="Membaca..."
                      onClick={() => void handleRestoreFromAutoFolder()}
                      className="min-h-[40px] px-3 rounded-xl text-xs"
                    >
                      <UploadSimple size={14} weight="duotone" aria-hidden="true" />
                      <span>Pulihkan Folder</span>
                    </ActionButton>
                  </div>
                ) : null}
              </>
            ) : null}

            {autoBackupConfig.lastError ? (
              <p role="alert" className="text-[11px] text-danger leading-snug">
                {autoBackupConfig.lastError}
              </p>
            ) : autoBackupConfig.lastAutoBackupAt ? (
              <p className="taksa-num text-[11px] text-muted">
                Tersimpan otomatis:{' '}
                {new Intl.DateTimeFormat('id-ID', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }).format(new Date(autoBackupConfig.lastAutoBackupAt))}
                {autoBackupConfig.snapshotCount > 0
                  ? ` · ${autoBackupConfig.snapshotCount} file harian`
                  : ''}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* PIN Security */}
      <section aria-label="Keamanan PIN lokal" className="taksa-card p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Lock size={19} weight="duotone" className="text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-ink">Kunci PIN 6 Digit</h2>
              <p className="text-xs text-muted">
                Hash PBKDF2-SHA256 lokal dengan salt acak perangkat.
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
              settings?.pinEnabled ? 'bg-success/15 text-success' : 'bg-surface-alt text-muted'
            }`}
          >
            {settings?.pinEnabled ? 'Aktif' : 'Nonaktif'}
          </span>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setPinError(null);
              setPinCurrent('');
              setPinNew('');
              setPinConfirm('');
              setPinStep(settings?.pinEnabled ? 'disable' : 'set');
              setPinSheetOpen(true);
            }}
            className="min-h-[44px] px-4 rounded-full bg-surface-alt text-xs font-semibold text-ink hover:bg-[#8538FD] hover:text-white transition-colors inline-flex items-center gap-1.5"
          >
            <ShieldCheck size={16} weight="duotone" aria-hidden="true" />
            {settings?.pinEnabled ? 'Nonaktifkan PIN' : 'Aktifkan PIN 6 Digit'}
          </button>

          {settings?.pinEnabled ? (
            <div className="flex flex-col gap-2.5 w-full pt-1">
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Fingerprint size={18} weight="duotone" className="text-primary shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink">Buka dengan Sidik Jari / Wajah</p>
                    <p className="text-[11px] text-muted truncate">
                      {biometricStatus?.label ?? 'BiometricPrompt lokal perangkat'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  disabled={togglingBio || !biometricStatus?.available}
                  aria-checked={Boolean(settings.biometricEnabled)}
                  aria-label="Buka kunci dengan sidik jari atau wajah"
                  onClick={() => void handleToggleBiometric()}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 disabled:opacity-45 ${
                    settings.biometricEnabled
                      ? 'bg-[#8538FD]'
                      : 'bg-surface border border-[var(--taksa-border-subtle)]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                      settings.biometricEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs text-muted w-full sm:w-auto">
                <label htmlFor="autolock-min" className="shrink-0">
                  Kunci otomatis:
                </label>
                <TaksaSelect
                  id="autolock-min"
                  label="Kunci otomatis"
                  sheetTitle="Waktu Kunci Otomatis"
                  value={String(settings.autoLockMinutes)}
                  onChange={(val) => void updateSecuritySettings({ autoLockMinutes: Number(val) })}
                  className="min-w-[175px]"
                  options={[
                    { value: '1', label: '1 menit', description: 'Kunci cepat setelah keluar aplikasi' },
                    { value: '5', label: '5 menit', description: 'Seimbang untuk pemakaian harian' },
                    { value: '15', label: '15 menit', description: 'Jeda lebih lama saat berpindah aplikasi' },
                    { value: '0', label: 'Hanya saat dibuka ulang', description: 'Tidak mengunci otomatis saat minimalkan' },
                  ]}
                />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Daily Local Reminder & Android Home Screen Shortcuts */}
      <section aria-label="Pengingat lokal harian dan pintasan" className="taksa-card p-4 flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <Clock size={19} weight="duotone" className="text-primary shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-ink">Pengingat, Pintasan & Widget</h2>
            <p className="text-xs text-muted">
              Notifikasi lokal tanpa server push, pintasan ikon, dan widget layar beranda Android.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink">Pengingat catat harian</p>
            <p className="text-[11px] text-muted">Hanya muncul bila hari itu belum mencatat transaksi</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(settings?.dailyReminderEnabled)}
            aria-label="Aktifkan pengingat catat harian"
            onClick={() => void handleToggleDailyReminder()}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
              settings?.dailyReminderEnabled
                ? 'bg-[#8538FD]'
                : 'bg-surface border border-[var(--taksa-border-subtle)]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                settings?.dailyReminderEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {settings?.dailyReminderEnabled ? (
          <div className="flex items-center justify-between gap-3 px-1">
            <label htmlFor="daily-reminder-time" className="text-xs text-muted">
              Jam pengingat harian
            </label>
            <input
              id="daily-reminder-time"
              type="time"
              value={settings.dailyReminderTime || '21:00'}
              onChange={(e) =>
                void updateSecuritySettings({ dailyReminderTime: e.target.value || '21:00' })
              }
              className="min-h-[40px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-xs font-semibold taksa-num text-ink"
            />
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink">Pengingat tagihan rutin H-1</p>
            <p className="text-[11px] text-muted">Mengingatkan 1 hari sebelum tagihan bulanan jatuh tempo</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings?.billReminderH1Enabled ?? true}
            aria-label="Aktifkan pengingat tagihan H-1"
            onClick={() => void handleToggleBillH1Reminder()}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
              (settings?.billReminderH1Enabled ?? true)
                ? 'bg-[#8538FD]'
                : 'bg-surface border border-[var(--taksa-border-subtle)]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                (settings?.billReminderH1Enabled ?? true) ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {nativeAndroid ? (
          <div className="flex flex-col gap-2.5 rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-3.5">
            <div className="flex items-center gap-2">
              <SquaresFour size={16} weight="duotone" className="text-primary shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink">Widget Layar Beranda Android</p>
                <p className="text-[11px] text-muted">
                  Tampilkan saldo aktif, tombol privasi, dan pintasan Catat, Suara, Struk, serta Transfer langsung di home screen.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={pinningWidget !== null}
                onClick={() => void handlePinWidget('summary')}
                className="min-h-[42px] px-3 rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink hover:border-[#8538FD] transition-colors disabled:opacity-55"
              >
                {pinningWidget === 'summary' ? 'Meminta...' : 'Widget Saldo (4x2)'}
              </button>
              <button
                type="button"
                disabled={pinningWidget !== null}
                onClick={() => void handlePinWidget('quickbar')}
                className="min-h-[42px] px-3 rounded-xl bg-surface border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink hover:border-[#8538FD] transition-colors disabled:opacity-55"
              >
                {pinningWidget === 'quickbar' ? 'Meminta...' : 'Widget Cepat (4x1)'}
              </button>
            </div>
            {!widgetPinSupported ? (
              <p className="text-[11px] text-muted">
                Bisa juga dipasang manual: tekan tahan layar utama HP, pilih Widget, lalu pilih Taksa.
              </p>
            ) : null}
          </div>
        ) : null}

        <p className="text-[11px] text-muted px-0.5">
          Pintasan Android: tekan tahan ikon Taksa di layar utama HP untuk langsung membuka Catat Cepat, Scan Struk, atau Transfer.
        </p>
      </section>

      {/* Local Bank Statement Paste & Share Capture */}
      <section aria-label="Impor teks mutasi lokal" className="taksa-card p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardText size={19} weight="duotone" className="text-primary shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-ink">Impor Teks Mutasi & Bagikan (Lokal)</h2>
              <p className="text-xs text-muted">
                Tempel teks mutasi bank/e-wallet atau gunakan menu Bagikan ke Taksa di Android. Pesan OTP dan PIN otomatis dilewati tanpa izin baca notifikasi sistem.
              </p>
            </div>
          </div>
          {pendingCaptures.length > 0 ? (
            <span className="taksa-num text-xs font-semibold px-2.5 py-1 rounded-full bg-[#8538FD]/16 text-primary shrink-0">
              {pendingCaptures.length} perlu dicek
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setPendingReviewOpen(true)}
            className="taksa-cta-pill min-h-[44px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ClipboardText size={16} weight="duotone" aria-hidden="true" />
            Tempel Teks & Buka Antrean
          </button>
          <span className="text-[11px] text-muted">
            {nativeAndroid
              ? 'Pilih teks mutasi dari m-banking lalu tekan Bagikan -> Taksa untuk masuk antrean otomatis.'
              : 'Di Android APK, teks mutasi juga bisa dikirim lewat menu Bagikan ke Taksa.'}
          </span>
        </div>
      </section>

      {/* App Update Checker */}
      <section aria-label="Pembaruan aplikasi" className="taksa-card p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <ArrowsClockwise size={19} weight="duotone" className="text-primary shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-ink">Pembaruan Aplikasi</h2>
              <p className="taksa-num text-xs text-muted truncate">
                {installed
                  ? `Versi v${installed.version} (Build ${installed.buildCode}) · ${
                      installed.platform === 'android' ? 'Android APK' : 'Web PWA'
                    }`
                  : 'Memeriksa informasi versi'}
              </p>
            </div>
          </div>
          {updateAvailable && latestRelease ? (
            <span className="taksa-num text-xs font-semibold px-2.5 py-1 rounded-full bg-[#8538FD]/16 text-primary shrink-0">
              v{latestRelease.version} tersedia
            </span>
          ) : lastResult?.status === 'up-to-date' ? (
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-success/15 text-success inline-flex items-center gap-1 shrink-0">
              <CheckCircle size={13} weight="bold" aria-hidden="true" />
              Terbaru
            </span>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink">Cek pembaruan otomatis</p>
            <p className="text-[11px] text-muted">Saat perangkat terhubung ke internet</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoCheckEnabled}
            aria-label="Cek pembaruan otomatis"
            onClick={() => setAutoCheckEnabled(!autoCheckEnabled)}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
              autoCheckEnabled ? 'bg-[#8538FD]' : 'bg-surface border border-[var(--taksa-border-subtle)]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                autoCheckEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <ActionButton
            type="button"
            variant="secondary"
            loading={checking}
            loadingLabel="Memeriksa rilis..."
            onClick={() => void checkNow(true)}
            className="min-h-[44px] px-4 text-xs"
          >
            <ArrowsClockwise size={15} weight="bold" aria-hidden="true" />
            Cek Pembaruan
          </ActionButton>

          {updateAvailable && latestRelease ? (
            <ActionButton
              type="button"
              onClick={openUpdateSheet}
              className="min-h-[44px] px-4 text-xs"
            >
              <DownloadSimple size={15} weight="bold" aria-hidden="true" />
              Unduh & Pasang v{latestRelease.version}
            </ActionButton>
          ) : null}
        </div>

        {checkError ? (
          <p role="alert" className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2">
            {checkError}
          </p>
        ) : lastCheckedAt ? (
          <p className="taksa-num text-[11px] text-muted">
            Terakhir diperiksa:{' '}
            {new Intl.DateTimeFormat('id-ID', {
              dateStyle: 'medium',
              timeStyle: 'short',
            }).format(new Date(lastCheckedAt))}
          </p>
        ) : null}
      </section>

      {/* Custom Categories */}
      <section aria-label="Kategori kustom" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink flex items-center gap-2">
            <Tag size={17} weight="duotone" className="text-primary" aria-hidden="true" />
            Kategori Buku {activeBook?.name}
          </h2>
          <button
            type="button"
            onClick={() => setCatSheetOpen(true)}
            className="min-h-[44px] px-3.5 rounded-full bg-surface-alt text-xs font-semibold text-ink inline-flex items-center gap-1.5"
          >
            <Plus size={15} weight="bold" aria-hidden="true" />
            Kategori
          </button>
        </div>

        <div className="taksa-card divide-y divide-[var(--taksa-border-subtle)]">
          {categories.map((cat) => (
            <div key={cat.id} className="p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-surface-alt flex items-center justify-center shrink-0">
                  <CategoryIcon name={cat.icon} size={16} color={cat.color} />
                </span>
                <div className="min-w-0">
                  <p className={`text-sm font-semibold truncate ${cat.isArchived ? 'text-muted line-through' : 'text-ink'}`}>
                    {cat.name}
                  </p>
                  <p className="text-[11px] text-muted">
                    {cat.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={categoryRowAction.isBusy(cat.id)}
                aria-busy={categoryRowAction.isBusy(cat.id) || undefined}
                onClick={() =>
                  void categoryRowAction.run(cat.id, () => updateCategory(cat.id, { isArchived: !cat.isArchived }))
                }
                aria-label={cat.isArchived ? `Tampilkan kategori ${cat.name}` : `Sembunyikan kategori ${cat.name}`}
                className="min-h-[40px] px-3 rounded-full bg-surface-alt text-xs font-medium text-muted hover:text-ink inline-flex items-center gap-1.5 active:scale-95 disabled:opacity-60 transition-[transform,opacity,color]"
              >
                {categoryRowAction.isBusy(cat.id) ? (
                  <LoadingSpinner size={13} />
                ) : (
                  <Archive size={14} weight="duotone" aria-hidden="true" />
                )}
                {categoryRowAction.isBusy(cat.id)
                  ? 'Memproses...'
                  : cat.isArchived
                    ? 'Aktifkan'
                    : 'Sembunyikan'}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Restore Preview Sheet */}
      <BottomSheet
        open={restorePreview !== null}
        onClose={() => setRestorePreview(null)}
        busy={restoreAction.busy}
        title="Konfirmasi Pulihkan Cadangan"
        subtitle="Seluruh data aktif akan digantikan dan saldo direkonsiliasi ulang"
      >
        {restorePreview ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-2.5 text-xs taksa-num">
              <div className="rounded-xl bg-surface-alt p-3">
                <p className="text-muted">Buku Kas</p>
                <p className="text-base font-bold text-ink mt-0.5">{restorePreview.counts.books}</p>
              </div>
              <div className="rounded-xl bg-surface-alt p-3">
                <p className="text-muted">Dompet</p>
                <p className="text-base font-bold text-ink mt-0.5">{restorePreview.counts.wallets}</p>
              </div>
              <div className="rounded-xl bg-surface-alt p-3">
                <p className="text-muted">Transaksi</p>
                <p className="text-base font-bold text-ink mt-0.5">{restorePreview.counts.transactions}</p>
              </div>
              <div className="rounded-xl bg-surface-alt p-3">
                <p className="text-muted">Anggaran & Target</p>
                <p className="text-base font-bold text-ink mt-0.5">
                  {restorePreview.counts.budgets + restorePreview.counts.savingsGoals}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted">
              Tanggal ekspor: {restorePreview.exportedAt.slice(0, 19).replace('T', ' ')}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={restoreAction.busy}
                onClick={() => setRestorePreview(null)}
                className="min-h-[48px] rounded-full bg-surface-alt text-sm font-semibold text-ink disabled:opacity-50"
              >
                Batal
              </button>
              <ActionButton
                type="button"
                loading={restoreAction.busy}
                loadingLabel="Memulihkan..."
                onClick={() => void confirmRestore()}
                className="min-h-[48px] text-sm px-3"
              >
                Pulihkan Sekarang
              </ActionButton>
            </div>
          </div>
        ) : null}
      </BottomSheet>

      {/* New Category Sheet */}
      <BottomSheet
        open={catSheetOpen}
        onClose={() => setCatSheetOpen(false)}
        busy={saveCategoryAction.busy}
        title="Kategori Baru"
      >
        <form onSubmit={(e) => void handleSaveCategory(e)} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-surface-alt">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setCatType(t)}
                className={`min-h-[44px] rounded-xl text-sm font-semibold ${
                  catType === t ? 'bg-[#8538FD] text-white' : 'text-muted'
                }`}
              >
                {t === 'expense' ? 'Pengeluaran' : 'Pemasukan'}
              </button>
            ))}
          </div>
          <div>
            <label htmlFor="c-name" className="block text-xs text-muted mb-1">
              Nama Kategori
            </label>
            <input
              id="c-name"
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Misal: Perlengkapan Kerja"
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>
          <div>
            <span className="block text-xs text-muted mb-2">Ikon</span>
            <div className="grid grid-cols-5 gap-2">
              {AVAILABLE_ICON_NAMES.slice(0, 15).map((iconName) => (
                <button
                  key={iconName}
                  type="button"
                  aria-label={`Pilih ikon ${iconName}`}
                  onClick={() => setCatIcon(iconName)}
                  className={`min-h-[44px] rounded-xl border flex items-center justify-center ${
                    catIcon === iconName
                      ? 'bg-[#8538FD]/20 border-[#8538FD] text-primary'
                      : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted'
                  }`}
                >
                  <CategoryIcon name={iconName} size={18} />
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="block text-xs text-muted mb-2">Warna</span>
            <div className="flex items-center gap-3">
              {CAT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Pilih warna ${hex}`}
                  onClick={() => setCatColor(hex)}
                  className={`w-10 h-10 rounded-full ${
                    catColor === hex ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
          <ActionButton
            type="submit"
            loading={saveCategoryAction.busy}
            loadingLabel="Menyimpan kategori..."
            className="w-full min-h-[50px] text-sm"
          >
            Simpan Kategori
          </ActionButton>
        </form>
      </BottomSheet>

      {/* PIN Setup / Disable Sheet */}
      <BottomSheet
        open={pinSheetOpen}
        onClose={() => setPinSheetOpen(false)}
        busy={savePinAction.busy}
        title={pinStep === 'disable' ? 'Nonaktifkan Kunci PIN' : 'Buat PIN 6 Digit'}
      >
        <form onSubmit={(e) => void handleSavePin(e)} className="flex flex-col gap-4">
          {pinStep === 'disable' ? (
            <div>
              <label htmlFor="pin-curr" className="block text-xs text-muted mb-1">
                Masukkan PIN Saat Ini
              </label>
              <input
                id="pin-curr"
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                value={pinCurrent}
                onChange={(e) => setPinCurrent(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6 digit angka"
                className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-base tracking-[0.25em] taksa-num text-ink"
              />
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="pin-new" className="block text-xs text-muted mb-1">
                  PIN Baru (6 digit angka)
                </label>
                <input
                  id="pin-new"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pinNew}
                  onChange={(e) => setPinNew(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6 digit angka"
                  className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-base tracking-[0.25em] taksa-num text-ink"
                />
              </div>
              <div>
                <label htmlFor="pin-conf" className="block text-xs text-muted mb-1">
                  Ulangi PIN Baru
                </label>
                <input
                  id="pin-conf"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pinConfirm}
                  onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6 digit angka"
                  className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-base tracking-[0.25em] taksa-num text-ink"
                />
              </div>
            </>
          )}

          {pinError ? (
            <p role="alert" className="text-xs text-danger">
              {pinError}
            </p>
          ) : null}

          <ActionButton
            type="submit"
            loading={savePinAction.busy}
            loadingLabel={pinStep === 'disable' ? 'Menonaktifkan PIN...' : 'Mengenkripsi PIN...'}
            className="w-full min-h-[50px] text-sm"
          >
            {pinStep === 'disable' ? 'Nonaktifkan PIN' : 'Aktifkan PIN'}
          </ActionButton>
        </form>
      </BottomSheet>
    </div>
  );
}
