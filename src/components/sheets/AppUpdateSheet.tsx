import {
  ArrowSquareOut,
  DownloadSimple,
  Package,
  ShieldCheck,
} from '@phosphor-icons/react';
import { formatBytesCompact } from '../../data/appUpdater';
import { useAppUpdater } from '../../hooks/useAppUpdater';
import { isNativeAndroid } from '../../utils/nativeAndroid';
import { ActionButton } from '../ui/ActionButton';
import { BottomSheet } from '../ui/BottomSheet';

export function AppUpdateSheet() {
  const {
    installed,
    latestRelease,
    updateAvailable,
    updateSheetOpen,
    closeUpdateSheet,
    dismissBanner,
    downloading,
    downloadProgress,
    permissionRequired,
    cachedApkReady,
    installError,
    startUpdate,
    retryCachedInstall,
    openPermissionSettings,
    openInBrowser,
  } = useAppUpdater();

  if (!latestRelease) return null;

  const isAndroid = isNativeAndroid();
  const percent = downloadProgress?.percent ?? 0;
  const totalBytes = downloadProgress?.totalBytes || latestRelease.apkSizeBytes || 0;
  const receivedBytes = downloadProgress?.receivedBytes ?? 0;

  return (
    <BottomSheet
      open={updateSheetOpen}
      onClose={closeUpdateSheet}
      busy={downloading}
      title={updateAvailable ? `Pembaruan Taksa v${latestRelease.version}` : `Rilis Taksa v${latestRelease.version}`}
      subtitle={
        installed
          ? `Versi terpasang v${installed.version} ke v${latestRelease.version}${latestRelease.prerelease ? ' (Pre-release)' : ''}`
          : latestRelease.apkName
      }
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-full bg-surface flex items-center justify-center text-primary shrink-0">
              <Package size={18} weight="duotone" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink truncate">{latestRelease.apkName}</p>
              <p className="taksa-num text-xs text-muted truncate mt-0.5">
                {formatBytesCompact(latestRelease.apkSizeBytes)}
                {latestRelease.publishedAt ? ` · ${latestRelease.publishedAt.slice(0, 10)}` : ''}
              </p>
            </div>
          </div>
          {latestRelease.apkSha256 ? (
            <span
              title={latestRelease.apkSha256}
              className="taksa-num text-[11px] font-medium text-success bg-success/12 px-2.5 py-1 rounded-full shrink-0 inline-flex items-center gap-1"
            >
              <ShieldCheck size={13} weight="bold" aria-hidden="true" />
              SHA-256
            </span>
          ) : null}
        </div>

        {latestRelease.notes ? (
          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-4 flex flex-col gap-1.5">
            <p className="text-xs font-semibold text-ink">Catatan rilis</p>
            <p className="text-xs text-muted leading-relaxed whitespace-pre-line max-h-40 overflow-y-auto">
              {latestRelease.notes}
            </p>
          </div>
        ) : null}

        {downloading ? (
          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs taksa-num">
              <span className="font-medium text-ink">Mengunduh paket APK</span>
              <span className="text-muted">
                {percent >= 0 ? `${percent}%` : formatBytesCompact(receivedBytes)}
                {totalBytes > 0 ? ` · ${formatBytesCompact(receivedBytes)} / ${formatBytesCompact(totalBytes)}` : ''}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent >= 0 ? percent : undefined}
              aria-label="Progres unduhan APK Taksa"
              className="w-full h-2 rounded-full bg-surface overflow-hidden"
            >
              <div
                className="h-full rounded-full bg-[#8538FD] transition-[width] duration-150 ease-out"
                style={{ width: `${Math.max(4, percent >= 0 ? percent : 35)}%` }}
              />
            </div>
          </div>
        ) : null}

        {isAndroid && permissionRequired ? (
          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-4 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-ink">Izin pemasangan Android diperlukan</p>
              <p className="text-xs text-muted leading-relaxed">
                APK sudah diunduh dan diverifikasi aman di perangkat. Aktifkan izin pemasangan sumber tidak dikenal untuk Taksa, lalu lanjutkan pasang.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void openPermissionSettings()}
                className="min-h-[44px] px-3 rounded-full bg-surface border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink hover:border-[#8538FD]/60"
              >
                Buka Izin Android
              </button>
              <ActionButton
                type="button"
                onClick={() => void retryCachedInstall()}
                className="min-h-[44px] px-3 text-xs"
              >
                Pasang Sekarang
              </ActionButton>
            </div>
          </div>
        ) : null}

        {installError ? (
          <p role="alert" className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2.5">
            {installError}
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          {isAndroid && cachedApkReady && !permissionRequired ? (
            <ActionButton
              type="button"
              loading={downloading}
              loadingLabel="Memasang..."
              onClick={() => void retryCachedInstall()}
              className="w-full min-h-[50px] text-sm"
            >
              <DownloadSimple size={18} weight="bold" aria-hidden="true" />
              Pasang APK Terunduh
            </ActionButton>
          ) : (
            <ActionButton
              type="button"
              loading={downloading}
              loadingLabel="Mengunduh APK..."
              onClick={() => void startUpdate()}
              className="w-full min-h-[50px] text-sm"
            >
              {isAndroid ? (
                <DownloadSimple size={18} weight="bold" aria-hidden="true" />
              ) : (
                <ArrowSquareOut size={18} weight="bold" aria-hidden="true" />
              )}
              {isAndroid ? `Unduh & Pasang v${latestRelease.version}` : 'Buka Rilis GitHub'}
            </ActionButton>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={downloading}
              onClick={openInBrowser}
              className="min-h-[44px] px-3 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium text-ink inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <ArrowSquareOut size={15} weight="regular" aria-hidden="true" />
              Unduh di Browser
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={() => {
                dismissBanner();
                closeUpdateSheet();
              }}
              className="min-h-[44px] px-3 rounded-full bg-surface-alt text-xs font-medium text-muted hover:text-ink disabled:opacity-50"
            >
              Nanti saja
            </button>
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
