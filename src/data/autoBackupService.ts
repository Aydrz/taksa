import type { BackupPayloadV1 } from '../types/finance';
import { isNativeAndroid } from '../utils/nativeAndroid';
import {
  clearNativeBackupFolder,
  getNativeBackupFolderStatus,
  pickNativeBackupFolder,
  readNativeLatestAutoBackup,
  writeNativeAutoBackup,
} from '../utils/nativeDeviceBridge';
import { parseBackupJson } from './backupService';
import { defaultDb, type TaksaDB } from './db';
import { nowIso, todayIsoLocal } from './defaultSeeds';

export const AUTO_BACKUP_CONFIG_KEY = 'auto_backup_config_v1';
const AUTO_BACKUP_CONFIG_LS = 'taksa_auto_backup_config_v1';

export const AUTO_BACKUP_LATEST_FILE = 'taksa-autobackup-latest.json';
export const AUTO_BACKUP_DAILY_REGEX = /^taksa-autobackup-(\d{4}-\d{2}-\d{2})\.json$/i;
export const AUTO_BACKUP_KEEP_OPTIONS = [3, 7, 14, 30] as const;

export interface AutoBackupConfig {
  enabled: boolean;
  keepDays: number;
  folderLabel: string | null;
  hasFolderAccess: boolean;
  lastAutoBackupAt: string | null;
  lastDailyDate: string | null;
  lastStatus: 'idle' | 'ok' | 'error';
  lastError: string | null;
  snapshotCount: number;
}

export const DEFAULT_AUTO_BACKUP_CONFIG: AutoBackupConfig = {
  enabled: false,
  keepDays: 7,
  folderLabel: null,
  hasFolderAccess: false,
  lastAutoBackupAt: null,
  lastDailyDate: null,
  lastStatus: 'idle',
  lastError: null,
  snapshotCount: 0,
};

interface BrowserFileWritable {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

interface BrowserFileHandle {
  kind: 'file';
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<BrowserFileWritable>;
}

interface BrowserDirectoryHandle {
  kind: 'directory';
  name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<BrowserFileHandle>;
  removeEntry(name: string): Promise<void>;
  values(): AsyncIterable<BrowserFileHandle | BrowserDirectoryHandle>;
}

let activeWebDirHandle: BrowserDirectoryHandle | null = null;

export function buildDailyAutoBackupFileName(dateISO: string): string {
  const clean = /^\d{4}-\d{2}-\d{2}$/.test(dateISO) ? dateISO : todayIsoLocal();
  return `taksa-autobackup-${clean}.json`;
}

/**
 * Selects only Taksa daily rolling snapshot filenames older than the newest `keepDays`
 * so unrelated user files in the chosen folder are NEVER touched.
 */
export function selectStaleDailyBackupFiles(fileNames: string[], keepDays: number): string[] {
  const safeKeep = Math.max(1, Math.min(30, Math.round(keepDays || 7)));
  const dailyFiles = fileNames
    .filter((name) => AUTO_BACKUP_DAILY_REGEX.test(name))
    .sort((a, b) => b.localeCompare(a, 'en', { sensitivity: 'base' }));
  return dailyFiles.slice(safeKeep);
}

export function clampKeepDays(days: number): number {
  if (!Number.isFinite(days)) return 7;
  return Math.max(1, Math.min(30, Math.round(days)));
}

export function sanitizeAutoBackupConfig(raw: unknown): AutoBackupConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AUTO_BACKUP_CONFIG };
  const c = raw as Partial<AutoBackupConfig>;
  return {
    enabled: Boolean(c.enabled),
    keepDays: clampKeepDays(typeof c.keepDays === 'number' ? c.keepDays : 7),
    folderLabel: typeof c.folderLabel === 'string' && c.folderLabel.trim() ? c.folderLabel.trim() : null,
    hasFolderAccess: Boolean(c.hasFolderAccess),
    lastAutoBackupAt:
      typeof c.lastAutoBackupAt === 'string' && c.lastAutoBackupAt ? c.lastAutoBackupAt : null,
    lastDailyDate: typeof c.lastDailyDate === 'string' && c.lastDailyDate ? c.lastDailyDate : null,
    lastStatus: c.lastStatus === 'ok' || c.lastStatus === 'error' ? c.lastStatus : 'idle',
    lastError: typeof c.lastError === 'string' && c.lastError.trim() ? c.lastError.trim() : null,
    snapshotCount:
      typeof c.snapshotCount === 'number' && Number.isFinite(c.snapshotCount) && c.snapshotCount >= 0
        ? Math.round(c.snapshotCount)
        : 0,
  };
}

export function readAutoBackupConfigSync(): AutoBackupConfig {
  try {
    const raw = localStorage.getItem(AUTO_BACKUP_CONFIG_LS);
    if (!raw) return { ...DEFAULT_AUTO_BACKUP_CONFIG };
    return sanitizeAutoBackupConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_AUTO_BACKUP_CONFIG };
  }
}

export async function readAutoBackupConfig(db: TaksaDB = defaultDb): Promise<AutoBackupConfig> {
  try {
    const rec = await db.app_settings.get(AUTO_BACKUP_CONFIG_KEY);
    if (rec?.value) return sanitizeAutoBackupConfig(rec.value);
  } catch {
    // Fall back to localStorage.
  }
  return readAutoBackupConfigSync();
}

export async function writeAutoBackupConfig(
  config: AutoBackupConfig,
  db: TaksaDB = defaultDb,
): Promise<AutoBackupConfig> {
  const clean = sanitizeAutoBackupConfig(config);
  try {
    localStorage.setItem(AUTO_BACKUP_CONFIG_LS, JSON.stringify(clean));
  } catch {
    // Ignore localStorage quota error.
  }
  try {
    await db.app_settings.put({ key: AUTO_BACKUP_CONFIG_KEY, value: clean });
  } catch {
    // Ignore IndexedDB error in restricted environments.
  }
  return clean;
}

export function isWebDirectoryPickerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

export function isAutoBackupFolderSupported(): boolean {
  return isNativeAndroid() || isWebDirectoryPickerSupported();
}

export async function hydrateAutoBackupConfig(db: TaksaDB = defaultDb): Promise<AutoBackupConfig> {
  const stored = await readAutoBackupConfig(db);
  if (isNativeAndroid()) {
    const nativeStatus = await getNativeBackupFolderStatus();
    const merged: AutoBackupConfig = {
      ...stored,
      folderLabel: nativeStatus.configured ? nativeStatus.folderLabel || stored.folderLabel : null,
      hasFolderAccess: nativeStatus.configured && nativeStatus.hasPermission,
      snapshotCount: nativeStatus.configured ? nativeStatus.backupCount : 0,
      lastError:
        nativeStatus.configured && !nativeStatus.hasPermission
          ? 'Izin folder backup tercabut. Pilih ulang folder di Pengaturan.'
          : stored.lastError,
    };
    return writeAutoBackupConfig(merged, db);
  }

  return {
    ...stored,
    hasFolderAccess: Boolean(activeWebDirHandle),
    folderLabel: activeWebDirHandle ? activeWebDirHandle.name : stored.folderLabel,
  };
}

export async function selectAutoBackupFolder(
  current: AutoBackupConfig,
  db: TaksaDB = defaultDb,
): Promise<{ ok: boolean; cancelled?: boolean; config: AutoBackupConfig; error?: string }> {
  if (isNativeAndroid()) {
    const res = await pickNativeBackupFolder();
    if (!res.picked) {
      return { ok: false, cancelled: res.cancelled, config: current, error: res.error };
    }
    const next = await writeAutoBackupConfig(
      {
        ...current,
        enabled: true,
        folderLabel: res.folderLabel || 'Folder Backup',
        hasFolderAccess: true,
        lastError: null,
      },
      db,
    );
    return { ok: true, config: next };
  }

  if (isWebDirectoryPickerSupported()) {
    try {
      const picker = (
        window as unknown as {
          showDirectoryPicker: (opts?: { mode?: 'readwrite' }) => Promise<BrowserDirectoryHandle>;
        }
      ).showDirectoryPicker;
      const dirHandle = await picker({ mode: 'readwrite' });
      activeWebDirHandle = dirHandle;
      const next = await writeAutoBackupConfig(
        {
          ...current,
          enabled: true,
          folderLabel: dirHandle.name,
          hasFolderAccess: true,
          lastError: null,
        },
        db,
      );
      return { ok: true, config: next };
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      return {
        ok: false,
        cancelled: isAbort,
        config: current,
        error: isAbort ? undefined : 'Gagal membuka pemilih folder browser.',
      };
    }
  }

  return {
    ok: false,
    config: current,
    error: 'Auto-backup folder otomatis tersedia di aplikasi Android APK atau Chrome/Edge desktop.',
  };
}

export async function disconnectAutoBackupFolder(
  current: AutoBackupConfig,
  db: TaksaDB = defaultDb,
): Promise<AutoBackupConfig> {
  if (isNativeAndroid()) {
    await clearNativeBackupFolder();
  }
  activeWebDirHandle = null;
  return writeAutoBackupConfig(
    {
      ...current,
      enabled: false,
      folderLabel: null,
      hasFolderAccess: false,
      snapshotCount: 0,
      lastError: null,
      lastStatus: 'idle',
    },
    db,
  );
}

async function writeWebAutoBackup(
  dirHandle: BrowserDirectoryHandle,
  jsonContent: string,
  dateKey: string,
  keepDays: number,
): Promise<{ keptSnapshots: number }> {
  const writeTextFile = async (name: string) => {
    const fileHandle = await dirHandle.getFileHandle(name, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(jsonContent);
    await writable.close();
  };

  await writeTextFile(AUTO_BACKUP_LATEST_FILE);
  await writeTextFile(buildDailyAutoBackupFileName(dateKey));

  const names: string[] = [];
  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file') {
      names.push(entry.name);
    }
  }
  const stale = selectStaleDailyBackupFiles(names, keepDays);
  for (const name of stale) {
    try {
      await dirHandle.removeEntry(name);
    } catch {
      // Ignore individual cleanup error.
    }
  }
  const totalDaily = names.filter((n) => AUTO_BACKUP_DAILY_REGEX.test(n)).length;
  return { keptSnapshots: Math.max(1, totalDaily - stale.length) };
}

export async function executeAutoBackupWrite(
  payload: BackupPayloadV1,
  current: AutoBackupConfig,
  db: TaksaDB = defaultDb,
): Promise<{ ok: boolean; config: AutoBackupConfig; error?: string }> {
  const dateKey = todayIsoLocal();
  const jsonContent = JSON.stringify(payload, null, 2);
  const keepDays = clampKeepDays(current.keepDays);

  if (isNativeAndroid()) {
    const res = await writeNativeAutoBackup(jsonContent, dateKey, keepDays);
    if (!res.written) {
      const failed = await writeAutoBackupConfig(
        {
          ...current,
          hasFolderAccess: res.permissionLost ? false : current.hasFolderAccess,
          lastStatus: 'error',
          lastError: res.error || 'Gagal menyimpan cadangan otomatis.',
        },
        db,
      );
      return { ok: false, config: failed, error: failed.lastError ?? undefined };
    }
    const okConfig = await writeAutoBackupConfig(
      {
        ...current,
        folderLabel: res.folderLabel || current.folderLabel,
        hasFolderAccess: true,
        lastAutoBackupAt: nowIso(),
        lastDailyDate: dateKey,
        lastStatus: 'ok',
        lastError: null,
        snapshotCount: typeof res.keptSnapshots === 'number' ? res.keptSnapshots : current.snapshotCount,
      },
      db,
    );
    return { ok: true, config: okConfig };
  }

  if (activeWebDirHandle) {
    try {
      const { keptSnapshots } = await writeWebAutoBackup(
        activeWebDirHandle,
        jsonContent,
        dateKey,
        keepDays,
      );
      const okConfig = await writeAutoBackupConfig(
        {
          ...current,
          folderLabel: activeWebDirHandle.name,
          hasFolderAccess: true,
          lastAutoBackupAt: nowIso(),
          lastDailyDate: dateKey,
          lastStatus: 'ok',
          lastError: null,
          snapshotCount: keptSnapshots,
        },
        db,
      );
      return { ok: true, config: okConfig };
    } catch (err) {
      const failed = await writeAutoBackupConfig(
        {
          ...current,
          hasFolderAccess: false,
          lastStatus: 'error',
          lastError: err instanceof Error ? err.message : 'Gagal menulis ke folder browser.',
        },
        db,
      );
      return { ok: false, config: failed, error: failed.lastError ?? undefined };
    }
  }

  return {
    ok: false,
    config: current,
    error: 'Pilih folder tujuan backup terlebih dahulu.',
  };
}

export async function readLatestAutoBackupPayload(): Promise<{
  payload: BackupPayloadV1 | null;
  fileName?: string;
  error?: string;
}> {
  if (isNativeAndroid()) {
    const res = await readNativeLatestAutoBackup();
    if (!res.found || !res.jsonContent) {
      return { payload: null, error: res.error || 'Belum ada cadangan JSON di folder tersebut.' };
    }
    try {
      const parsed = parseBackupJson(res.jsonContent);
      return { payload: parsed, fileName: res.fileName };
    } catch (err) {
      return {
        payload: null,
        error: err instanceof Error ? err.message : 'Format berkas cadangan tidak valid.',
      };
    }
  }

  if (activeWebDirHandle) {
    try {
      let targetHandle: BrowserFileHandle | null = null;
      try {
        targetHandle = await activeWebDirHandle.getFileHandle(AUTO_BACKUP_LATEST_FILE);
      } catch {
        const dailyNames: string[] = [];
        for await (const entry of activeWebDirHandle.values()) {
          if (entry.kind === 'file' && AUTO_BACKUP_DAILY_REGEX.test(entry.name)) {
            dailyNames.push(entry.name);
          }
        }
        dailyNames.sort((a, b) => b.localeCompare(a));
        if (dailyNames[0]) {
          targetHandle = await activeWebDirHandle.getFileHandle(dailyNames[0]);
        }
      }
      if (!targetHandle) {
        return { payload: null, error: 'Belum ada cadangan Taksa di folder tersebut.' };
      }
      const file = await targetHandle.getFile();
      const parsed = parseBackupJson(await file.text());
      return { payload: parsed, fileName: targetHandle.name };
    } catch (err) {
      return {
        payload: null,
        error: err instanceof Error ? err.message : 'Gagal membaca cadangan dari folder.',
      };
    }
  }

  return { payload: null, error: 'Pilih folder backup terlebih dahulu.' };
}
