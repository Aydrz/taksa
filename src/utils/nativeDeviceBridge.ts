import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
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
  startSpeechInput(options: { prompt?: string; language?: string }): Promise<{ transcript: string }>;
  drainPendingShortcutAction(): Promise<{ action: string | null }>;
  addListener(
    eventName: 'shortcutActionReceived',
    listenerFunc: (payload: { action: string }) => void,
  ): Promise<PluginListenerHandle>;
}

const TaksaDevice = registerPlugin<TaksaDevicePluginContract>('TaksaDevice');

export type TaksaShortcutAction = 'quick-chat' | 'scan-receipt' | 'transfer';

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
): Promise<string | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await TaksaDevice.startSpeechInput({ prompt, language: 'id-ID' });
    return typeof res.transcript === 'string' && res.transcript.trim().length > 0
      ? res.transcript.trim()
      : null;
  } catch {
    return null;
  }
}

export async function drainAndroidShortcutAction(): Promise<TaksaShortcutAction | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await TaksaDevice.drainPendingShortcutAction();
    if (
      res.action === 'quick-chat' ||
      res.action === 'scan-receipt' ||
      res.action === 'transfer'
    ) {
      return res.action;
    }
    return null;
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
    if (
      payload.action === 'quick-chat' ||
      payload.action === 'scan-receipt' ||
      payload.action === 'transfer'
    ) {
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
