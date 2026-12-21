import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { formatMoney } from './format';
import { isNativeAndroid } from './nativeAndroid';

export interface BiometricStatus {
  supported: boolean;
  available: boolean;
  label: string;
}

export interface LocalReminderBillInput {
  id: string;
  title: string;
  amount: number;
  dueDate: string;
}

export interface LocalReminderScheduleInput {
  dailyEnabled: boolean;
  dailyTime: string;
  billH1Enabled: boolean;
  lastTxDate: string | null;
  upcomingBills: LocalReminderBillInput[];
}

export type NativeSpeechStatus =
  | 'ok'
  | 'cancelled'
  | 'permission-denied'
  | 'no-speech'
  | 'unavailable'
  | 'error';

export interface NativeSpeechResult {
  status: NativeSpeechStatus;
  transcript: string;
  permanentlyDenied?: boolean;
  message?: string;
}

export interface WidgetSnapshotInput {
  bookName: string;
  cycleLabel: string;
  currency: string;
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  dailySafeRemaining: number | null;
  privacyMasked: boolean;
}

export interface WidgetSnapshotPayload {
  bookName: string;
  cycleLabel: string;
  balanceText: string;
  maskedBalanceText: string;
  incomeText: string;
  expenseText: string;
  dailySafeText: string;
  privacyMasked: boolean;
}

export type AndroidWidgetKind = 'summary' | 'quickbar';

export type TaksaShortcutAction =
  | 'quick-chat'
  | 'quick-voice'
  | 'scan-receipt'
  | 'transfer'
  | 'expense'
  | 'income';

export interface NativeBackupFolderStatus {
  configured: boolean;
  hasPermission: boolean;
  folderLabel: string;
  backupCount: number;
  hasLatestFile?: boolean;
  latestModifiedMs?: number;
}

export interface NativePickBackupFolderResult {
  picked: boolean;
  cancelled?: boolean;
  folderLabel?: string;
  error?: string;
}

export interface NativeWriteAutoBackupResult {
  written: boolean;
  permissionLost?: boolean;
  folderLabel?: string;
  latestFileName?: string;
  dailyFileName?: string;
  keptSnapshots?: number;
  error?: string;
}

export interface NativeReadAutoBackupResult {
  found: boolean;
  fileName?: string;
  jsonContent?: string;
  modifiedMs?: number;
  error?: string;
}

const VALID_SHORTCUT_ACTIONS = new Set<TaksaShortcutAction>([
  'quick-chat',
  'quick-voice',
  'scan-receipt',
  'transfer',
  'expense',
  'income',
]);

function isShortcutAction(val: string | null | undefined): val is TaksaShortcutAction {
  return typeof val === 'string' && VALID_SHORTCUT_ACTIONS.has(val as TaksaShortcutAction);
}

interface TaksaDevicePluginContract {
  getBiometricStatus(): Promise<{ available: boolean; label?: string }>;
  authenticateBiometric(options: {
    title: string;
    subtitle: string;
  }): Promise<{ authenticated: boolean; error?: string }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  scheduleLocalReminders(
    options: LocalReminderScheduleInput,
  ): Promise<{ scheduled: boolean; permissionGranted: boolean }>;
  startSpeechInput(options: {
    prompt?: string;
    language?: string;
  }): Promise<{
    transcript?: string;
    status?: NativeSpeechStatus;
    permanentlyDenied?: boolean;
    message?: string;
  }>;
  stopSpeechInput(): Promise<{ stopped: boolean }>;
  cancelSpeechInput(): Promise<{ cancelled: boolean }>;
  openAppSettings(): Promise<{ opened: boolean }>;
  updateWidgetData(options: WidgetSnapshotPayload): Promise<{ updated: boolean }>;
  getWidgetPinSupport(): Promise<{ supported: boolean }>;
  requestPinWidget(options: { kind: AndroidWidgetKind }): Promise<{ requested: boolean }>;
  drainPendingShortcutAction(): Promise<{ action: string | null }>;
  getBackupFolderStatus(): Promise<NativeBackupFolderStatus>;
  pickBackupFolder(): Promise<NativePickBackupFolderResult>;
  clearBackupFolder(): Promise<{ cleared: boolean }>;
  writeAutoBackupFile(options: {
    jsonContent: string;
    dateKey: string;
    keepDays: number;
  }): Promise<NativeWriteAutoBackupResult>;
  readLatestAutoBackup(): Promise<NativeReadAutoBackupResult>;
  addListener(
    eventName: 'shortcutActionReceived',
    listenerFunc: (payload: { action: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechInterim',
    listenerFunc: (payload: { transcript: string }) => void,
  ): Promise<PluginListenerHandle>;
}

const TaksaDevice = registerPlugin<TaksaDevicePluginContract>('TaksaDevice');

export function buildWidgetSnapshot(input: WidgetSnapshotInput): WidgetSnapshotPayload {
  const currency = input.currency || 'IDR';
  const cleanBook = input.bookName.trim() || 'Pribadi';
  const bookLabel = /^buku\s+/i.test(cleanBook) ? cleanBook : `Buku ${cleanBook}`;
  const maskedBalanceText = formatMoney(0, currency, { masked: true });
  const dailySafeText =
    input.dailySafeRemaining !== null
      ? input.dailySafeRemaining >= 0
        ? `Aman ${formatMoney(input.dailySafeRemaining, currency, { compact: true })}/hr`
        : `Lewat ${formatMoney(Math.abs(input.dailySafeRemaining), currency, { compact: true })}`
      : '';

  return {
    bookName: bookLabel,
    cycleLabel: input.cycleLabel.trim() || 'Bulan ini',
    balanceText: formatMoney(input.totalBalance, currency),
    maskedBalanceText,
    incomeText: formatMoney(input.monthlyIncome, currency, { compact: true }),
    expenseText: formatMoney(input.monthlyExpense, currency, { compact: true }),
    dailySafeText,
    privacyMasked: Boolean(input.privacyMasked),
  };
}

export async function syncNativeWidgetSnapshot(input: WidgetSnapshotInput): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const payload = buildWidgetSnapshot(input);
    const res = await TaksaDevice.updateWidgetData(payload);
    return Boolean(res.updated);
  } catch {
    return false;
  }
}

export async function getNativeWidgetPinSupport(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await TaksaDevice.getWidgetPinSupport();
    return Boolean(res.supported);
  } catch {
    return false;
  }
}

export async function requestPinAndroidWidget(kind: AndroidWidgetKind): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await TaksaDevice.requestPinWidget({ kind });
    return Boolean(res.requested);
  } catch {
    return false;
  }
}

export async function getNativeBiometricStatus(): Promise<BiometricStatus> {
  if (!isNativeAndroid()) {
    return {
      supported: false,
      available: false,
      label: 'Tersedia di aplikasi Android APK',
    };
  }
  try {
    const res = await TaksaDevice.getBiometricStatus();
    return {
      supported: true,
      available: Boolean(res.available),
      label: res.label || (res.available ? 'Sidik Jari / Wajah siap' : 'Biometrik belum diatur di HP'),
    };
  } catch {
    return {
      supported: false,
      available: false,
      label: 'Biometrik tidak tersedia di perangkat ini',
    };
  }
}

export async function authenticateWithNativeBiometric(
  subtitle = 'Verifikasi identitas untuk membuka Taksa',
): Promise<{ authenticated: boolean; error?: string }> {
  if (!isNativeAndroid()) {
    return { authenticated: false, error: 'Biometrik hanya tersedia di Android APK.' };
  }
  try {
    return await TaksaDevice.authenticateBiometric({
      title: 'Buka Kunci Taksa',
      subtitle,
    });
  } catch (err) {
    return {
      authenticated: false,
      error: err instanceof Error ? err.message : 'Verifikasi biometrik dibatalkan.',
    };
  }
}

export async function requestLocalReminderPermission(): Promise<boolean> {
  if (isNativeAndroid()) {
    try {
      const res = await TaksaDevice.requestNotificationPermission();
      return Boolean(res.granted);
    } catch {
      return false;
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') return true;
    try {
      const res = await Notification.requestPermission();
      return res === 'granted';
    } catch {
      return false;
    }
  }
  return false;
}

export async function syncNativeLocalReminders(
  input: LocalReminderScheduleInput,
): Promise<{ scheduled: boolean; permissionGranted: boolean }> {
  if (!isNativeAndroid()) {
    const granted =
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted';
    return { scheduled: input.dailyEnabled || input.billH1Enabled, permissionGranted: granted };
  }
  try {
    return await TaksaDevice.scheduleLocalReminders(input);
  } catch {
    return { scheduled: false, permissionGranted: false };
  }
}

export async function startNativeAndroidSpeech(
  prompt = 'Ucapkan transaksi, misal bensin 30 ribu gopay',
): Promise<NativeSpeechResult> {
  if (!isNativeAndroid()) {
    return {
      status: 'unavailable',
      transcript: '',
      message: 'Layanan suara bawaan hanya tersedia di aplikasi Android Taksa.',
    };
  }
  try {
    const res = await TaksaDevice.startSpeechInput({ prompt, language: 'id-ID' });
    const transcript = typeof res.transcript === 'string' ? res.transcript.trim() : '';
    const status: NativeSpeechStatus =
      res.status ?? (transcript.length > 0 ? 'ok' : 'no-speech');
    return {
      status,
      transcript,
      permanentlyDenied: Boolean(res.permanentlyDenied),
      message: res.message,
    };
  } catch (err) {
    return {
      status: 'error',
      transcript: '',
      message:
        err instanceof Error && err.message
          ? err.message
          : 'Gagal membuka layanan suara Android.',
    };
  }
}

export async function stopNativeAndroidSpeech(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await TaksaDevice.stopSpeechInput();
  } catch {
    // Ignore stop errors when no recognizer is active.
  }
}

export async function cancelNativeAndroidSpeech(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await TaksaDevice.cancelSpeechInput();
  } catch {
    // Ignore cancel errors when no recognizer is active.
  }
}

export function registerNativeSpeechInterimListener(
  onInterim: (transcript: string) => void,
): () => void {
  if (!isNativeAndroid()) return () => {};
  let active = true;
  let handle: PluginListenerHandle | null = null;

  void TaksaDevice.addListener('speechInterim', (payload) => {
    if (!active) return;
    if (typeof payload.transcript === 'string' && payload.transcript.trim()) {
      onInterim(payload.transcript.trim());
    }
  })
    .then((h) => {
      if (active) handle = h;
      else void h.remove();
    })
    .catch(() => {});

  return () => {
    active = false;
    if (handle) {
      void handle.remove();
    }
  };
}

export async function openNativeAppSettings(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await TaksaDevice.openAppSettings();
    return Boolean(res.opened);
  } catch {
    return false;
  }
}

export async function drainAndroidShortcutAction(): Promise<TaksaShortcutAction | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await TaksaDevice.drainPendingShortcutAction();
    return isShortcutAction(res.action) ? res.action : null;
  } catch {
    return null;
  }
}

export function registerAndroidShortcutListener(
  onAction: (action: TaksaShortcutAction) => void,
): () => void {
  if (!isNativeAndroid()) return () => {};
  let active = true;
  let handle: PluginListenerHandle | null = null;

  void TaksaDevice.addListener('shortcutActionReceived', (payload) => {
    if (!active) return;
    if (isShortcutAction(payload.action)) {
      onAction(payload.action);
    }
  })
    .then((h) => {
      if (active) handle = h;
      else void h.remove();
    })
    .catch(() => {});

  return () => {
    active = false;
    if (handle) {
      void handle.remove();
    }
  };
}

export async function getNativeBackupFolderStatus(): Promise<NativeBackupFolderStatus> {
  if (!isNativeAndroid()) {
    return {
      configured: false,
      hasPermission: false,
      folderLabel: '',
      backupCount: 0,
    };
  }
  try {
    return await TaksaDevice.getBackupFolderStatus();
  } catch {
    return {
      configured: false,
      hasPermission: false,
      folderLabel: '',
      backupCount: 0,
    };
  }
}

export async function pickNativeBackupFolder(): Promise<NativePickBackupFolderResult> {
  if (!isNativeAndroid()) {
    return {
      picked: false,
      error: 'Pemilih folder SAF native hanya tersedia di aplikasi Android APK.',
    };
  }
  try {
    return await TaksaDevice.pickBackupFolder();
  } catch (err) {
    return {
      picked: false,
      error: err instanceof Error ? err.message : 'Gagal memilih folder backup.',
    };
  }
}

export async function clearNativeBackupFolder(): Promise<boolean> {
  if (!isNativeAndroid()) return true;
  try {
    const res = await TaksaDevice.clearBackupFolder();
    return Boolean(res.cleared);
  } catch {
    return false;
  }
}

export async function writeNativeAutoBackup(
  jsonContent: string,
  dateKey: string,
  keepDays: number,
): Promise<NativeWriteAutoBackupResult> {
  if (!isNativeAndroid()) {
    return {
      written: false,
      error: 'Auto-backup folder native hanya tersedia di aplikasi Android APK.',
    };
  }
  try {
    return await TaksaDevice.writeAutoBackupFile({ jsonContent, dateKey, keepDays });
  } catch (err) {
    return {
      written: false,
      error: err instanceof Error ? err.message : 'Gagal menulis file backup otomatis.',
    };
  }
}

export async function readNativeLatestAutoBackup(): Promise<NativeReadAutoBackupResult> {
  if (!isNativeAndroid()) {
    return {
      found: false,
      error: 'Baca backup otomatis dari folder hanya tersedia di aplikasi Android APK.',
    };
  }
  try {
    return await TaksaDevice.readLatestAutoBackup();
  } catch (err) {
    return {
      found: false,
      error: err instanceof Error ? err.message : 'Gagal membaca cadangan dari folder.',
    };
  }
}
