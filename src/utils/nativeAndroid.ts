import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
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
