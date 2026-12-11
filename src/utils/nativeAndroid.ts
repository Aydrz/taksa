import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';

export interface ApkDownloadProgress {
  percent: number;
  receivedBytes: number;
  totalBytes: number;
}

export interface NativeApkUpdateOutcome {
  status: 'installer_opened' | 'permission_required';
  sha256?: string;
  bytes?: number;
}

interface TaksaUpdaterPluginContract {
  canRequestPackageInstalls(): Promise<{ granted: boolean }>;
  openInstallPermissionSettings(): Promise<{ opened: boolean; granted: boolean }>;
  hasCachedApk(options: { version: string }): Promise<{ ready: boolean }>;
  installCachedApk(options: { version: string }): Promise<NativeApkUpdateOutcome>;
  downloadAndInstallApk(options: {
    url: string;
    version: string;
    sha256?: string;
  }): Promise<NativeApkUpdateOutcome>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (progress: ApkDownloadProgress) => void,
  ): Promise<PluginListenerHandle>;
}

const TaksaUpdater = registerPlugin<TaksaUpdaterPluginContract>('TaksaUpdater');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function canInstallApkUpdates(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await TaksaUpdater.canRequestPackageInstalls();
    return Boolean(res.granted);
  } catch {
    return false;
  }
}

export async function openApkInstallPermissionSettings(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await TaksaUpdater.openInstallPermissionSettings();
    return Boolean(res.opened || res.granted);
  } catch {
    return false;
  }
}

export async function hasCachedApkUpdate(version: string): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await TaksaUpdater.hasCachedApk({ version });
    return Boolean(res.ready);
  } catch {
    return false;
  }
}

export async function installCachedAndroidApk(version: string): Promise<NativeApkUpdateOutcome> {
  if (!isNativeAndroid()) {
    throw new Error('Pemasangan APK hanya tersedia pada aplikasi Android.');
  }
  return TaksaUpdater.installCachedApk({ version });
}

export async function downloadAndInstallAndroidApk(
  options: { url: string; version: string; sha256?: string },
  onProgress?: (progress: ApkDownloadProgress) => void,
): Promise<NativeApkUpdateOutcome> {
  if (!isNativeAndroid()) {
    throw new Error('Pengunduhan APK dalam aplikasi hanya tersedia di Android.');
  }
  let handle: PluginListenerHandle | null = null;
  if (onProgress) {
    handle = await TaksaUpdater.addListener('downloadProgress', onProgress);
  }
  try {
    return await TaksaUpdater.downloadAndInstallApk(options);
  } finally {
    if (handle) {
      await handle.remove();
    }
  }
}

export function openExternalReleaseUrl(url: string): void {
  if (typeof window === 'undefined') return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

/**
 * Keeps Android system status bar colors and icon contrast aligned with Taksa's active theme.
 */
export async function syncNativeStatusBar(resolvedTheme: 'dark' | 'light'): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({
      color: resolvedTheme === 'dark' ? '#000000' : '#FAFAFC',
    });
    await StatusBar.setStyle({
      style: resolvedTheme === 'dark' ? Style.Dark : Style.Light,
    });
  } catch {
    // Ignore on unsupported WebView runtimes.
  }
}

/**
 * Requests persistent local storage so Android does not evict IndexedDB data under storage pressure.
 */
export async function requestPersistentLocalStorage(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // Best-effort hint only.
  }
}

/**
 * Exports a UTF-8 text file (CSV or JSON backup) natively on Android via local Cache + Share Sheet,
 * allowing users to save directly to Downloads, Drive, or Files completely offline.
 */
export async function exportNativeTextFile(filename: string, content: string): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const writeResult = await Filesystem.writeFile({
    path: safeName,
    data: content,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
    recursive: true,
  });

  await Share.share({
    title: safeName,
    url: writeResult.uri,
    dialogTitle: 'Simpan atau Bagikan Berkas Taksa',
  });
  return true;
}

/**
 * Registers Android hardware back-button navigation so pressing Back closes sheets
 * or returns to Beranda before exiting the app.
 */
export function registerNativeBackHandler(onBack: () => boolean): () => void {
  if (!isNativeAndroid()) {
    return () => {};
  }
  let removed = false;
  const listenerPromise = CapApp.addListener('backButton', () => {
    const handled = onBack();
    if (!handled) {
      void CapApp.exitApp();
    }
  });
  return () => {
    if (removed) return;
    removed = true;
    void listenerPromise.then((handle) => handle.remove());
  };
}
