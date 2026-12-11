import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  checkForAppUpdate,
  getAutoUpdatePreference,
  getDismissedUpdateVersion,
  getInstalledVersionInfo,
  recordUpdateCheckTimestamp,
  setAutoUpdatePreference,
  setDismissedUpdateVersion,
  shouldRunAutoUpdateCheck,
  type InstalledVersionInfo,
  type RemoteReleaseInfo,
  type UpdateCheckResult,
} from '../data/appUpdater';
import {
  canInstallApkUpdates,
  downloadAndInstallAndroidApk,
  hasCachedApkUpdate,
  installCachedAndroidApk,
  isNativeAndroid,
  openApkInstallPermissionSettings,
  openExternalReleaseUrl,
  type ApkDownloadProgress,
} from '../utils/nativeAndroid';

interface AppUpdaterContextValue {
  installed: InstalledVersionInfo | null;
  autoCheckEnabled: boolean;
  setAutoCheckEnabled: (enabled: boolean) => void;
  checking: boolean;
  lastCheckedAt: string | null;
  lastResult: UpdateCheckResult | null;
  latestRelease: RemoteReleaseInfo | null;
  updateAvailable: boolean;
  bannerVisible: boolean;
  checkError: string | null;
  updateSheetOpen: boolean;
  openUpdateSheet: () => void;
  closeUpdateSheet: () => void;
  dismissBanner: () => void;
  downloading: boolean;
  downloadProgress: ApkDownloadProgress | null;
  permissionRequired: boolean;
  cachedApkReady: boolean;
  installError: string | null;
  checkNow: (manual?: boolean) => Promise<UpdateCheckResult | null>;
  startUpdate: () => Promise<void>;
  retryCachedInstall: () => Promise<void>;
  openPermissionSettings: () => Promise<void>;
  openInBrowser: () => void;
}

const AppUpdaterContext = createContext<AppUpdaterContextValue | null>(null);

export function AppUpdaterProvider({ children }: { children: ReactNode }) {
  const [installed, setInstalled] = useState<InstalledVersionInfo | null>(null);
  const [autoCheckEnabled, setAutoCheckState] = useState<boolean>(() => getAutoUpdatePreference());
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<UpdateCheckResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [updateSheetOpen, setUpdateSheetOpen] = useState(false);
  const [dismissedVersion, setDismissedVersionState] = useState<string | null>(() =>
    getDismissedUpdateVersion(),
  );

  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<ApkDownloadProgress | null>(null);
  const [permissionRequired, setPermissionRequired] = useState(false);
  const [cachedApkReady, setCachedApkReady] = useState(false);
  const [installError, setInstallError] = useState<string | null>(null);

  const checkLockRef = useRef(false);
  const installLockRef = useRef(false);
  const autoCheckedBootRef = useRef(false);

  useEffect(() => {
    let active = true;
    void getInstalledVersionInfo().then((info) => {
      if (active) setInstalled(info);
    });
    return () => {
      active = false;
    };
  }, []);

  const checkNow = useCallback(async (manual = true): Promise<UpdateCheckResult | null> => {
    if (checkLockRef.current) return null;
    if (manual && typeof navigator !== 'undefined' && navigator.onLine === false) {
      setCheckError('Perangkat sedang luring. Sambungkan internet untuk memeriksa pembaruan');
      return null;
    }

    checkLockRef.current = true;
    setChecking(true);
    if (manual) {
      setCheckError(null);
    }

    try {
      const currentInstalled = installed ?? (await getInstalledVersionInfo());
      setInstalled(currentInstalled);
      const res = await checkForAppUpdate({ installed: currentInstalled });
      setLastResult(res);
      setLastCheckedAt(res.checkedAt);
      setCheckError(null);
      recordUpdateCheckTimestamp();

      if (res.status === 'update-available' && res.latest && isNativeAndroid()) {
        const cached = await hasCachedApkUpdate(res.latest.version);
        setCachedApkReady(cached);
        if (cached) {
          const canInstall = await canInstallApkUpdates();
          setPermissionRequired(!canInstall);
        }
      } else {
        setCachedApkReady(false);
        setPermissionRequired(false);
      }

      return res;
    } catch (err) {
      if (manual) {
        setCheckError(
          err instanceof Error ? err.message : 'Gagal memeriksa pembaruan aplikasi',
        );
      }
      return null;
    } finally {
      checkLockRef.current = false;
      setChecking(false);
    }
  }, [installed]);

  // Silent throttled background check on startup when online.
  useEffect(() => {
    if (!installed || autoCheckedBootRef.current) return;
    autoCheckedBootRef.current = true;
    if (!shouldRunAutoUpdateCheck()) return;
    const timer = window.setTimeout(() => {
      void checkNow(false);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [checkNow, installed]);

  const latestRelease = lastResult?.latest ?? null;
  const updateAvailable = lastResult?.status === 'update-available' && Boolean(latestRelease);
  const bannerVisible =
    updateAvailable &&
    Boolean(latestRelease) &&
    dismissedVersion !== latestRelease?.version;

  // Re-evaluate install permission automatically when user returns from Android Settings.
  useEffect(() => {
    if (!isNativeAndroid() || !permissionRequired) return;
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      void canInstallApkUpdates().then((granted) => {
        if (granted) {
          setPermissionRequired(false);
        }
      });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [permissionRequired]);

  const setAutoCheckEnabled = useCallback((enabled: boolean) => {
    setAutoUpdatePreference(enabled);
    setAutoCheckState(enabled);
  }, []);

  const dismissBanner = useCallback(() => {
    if (!latestRelease) return;
    setDismissedUpdateVersion(latestRelease.version);
    setDismissedVersionState(latestRelease.version);
  }, [latestRelease]);

  const openUpdateSheet = useCallback(() => {
    setInstallError(null);
    setUpdateSheetOpen(true);
  }, []);

  const closeUpdateSheet = useCallback(() => {
    if (downloading) return;
    setUpdateSheetOpen(false);
  }, [downloading]);

  const startUpdate = useCallback(async () => {
    if (!latestRelease || installLockRef.current) return;
    setInstallError(null);

    if (!isNativeAndroid()) {
      openExternalReleaseUrl(latestRelease.releaseUrl);
      return;
    }

    installLockRef.current = true;
    setDownloading(true);
    setDownloadProgress({ percent: 0, receivedBytes: 0, totalBytes: latestRelease.apkSizeBytes ?? 0 });

    try {
      const outcome = await downloadAndInstallAndroidApk(
        {
          url: latestRelease.apkUrl,
          version: latestRelease.version,
          sha256: latestRelease.apkSha256,
        },
        (progress) => setDownloadProgress(progress),
      );

      setCachedApkReady(true);
      if (outcome.status === 'permission_required') {
        setPermissionRequired(true);
      } else {
        setPermissionRequired(false);
      }
    } catch (err) {
      setInstallError(
        err instanceof Error ? err.message : 'Gagal mengunduh berkas APK pembaruan',
      );
    } finally {
      installLockRef.current = false;
      setDownloading(false);
    }
  }, [latestRelease]);

  const retryCachedInstall = useCallback(async () => {
    if (!latestRelease || installLockRef.current || !isNativeAndroid()) return;
    setInstallError(null);
    installLockRef.current = true;
    try {
      const outcome = await installCachedAndroidApk(latestRelease.version);
      if (outcome.status === 'permission_required') {
        setPermissionRequired(true);
      } else {
        setPermissionRequired(false);
      }
    } catch (err) {
      setInstallError(
        err instanceof Error ? err.message : 'Gagal membuka pemasang APK Android',
      );
    } finally {
      installLockRef.current = false;
    }
  }, [latestRelease]);

  const openPermissionSettings = useCallback(async () => {
    await openApkInstallPermissionSettings();
  }, []);

  const openInBrowser = useCallback(() => {
    if (!latestRelease) return;
    openExternalReleaseUrl(latestRelease.apkUrl || latestRelease.releaseUrl);
  }, [latestRelease]);

  const value = useMemo<AppUpdaterContextValue>(
    () => ({
      installed,
      autoCheckEnabled,
      setAutoCheckEnabled,
      checking,
      lastCheckedAt,
      lastResult,
      latestRelease,
      updateAvailable,
      bannerVisible,
      checkError,
      updateSheetOpen,
      openUpdateSheet,
      closeUpdateSheet,
      dismissBanner,
      downloading,
      downloadProgress,
      permissionRequired,
      cachedApkReady,
      installError,
      checkNow,
      startUpdate,
      retryCachedInstall,
      openPermissionSettings,
      openInBrowser,
    }),
    [
      installed,
      autoCheckEnabled,
      setAutoCheckEnabled,
      checking,
      lastCheckedAt,
      lastResult,
      latestRelease,
      updateAvailable,
      bannerVisible,
      checkError,
      updateSheetOpen,
      openUpdateSheet,
      closeUpdateSheet,
      dismissBanner,
      downloading,
      downloadProgress,
      permissionRequired,
      cachedApkReady,
      installError,
      checkNow,
      startUpdate,
      retryCachedInstall,
      openPermissionSettings,
      openInBrowser,
    ],
  );

  return <AppUpdaterContext.Provider value={value}>{children}</AppUpdaterContext.Provider>;
}

export function useAppUpdater(): AppUpdaterContextValue {
  const ctx = useContext(AppUpdaterContext);
  if (!ctx) {
    throw new Error('useAppUpdater harus dipanggil di dalam AppUpdaterProvider.');
  }
  return ctx;
}
