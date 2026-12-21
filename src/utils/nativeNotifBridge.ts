import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNativeAndroid } from './nativeAndroid';

export interface NativeCapturedNotification {
  packageName: string;
  appLabel: string;
  title: string;
  text: string;
  timestampMs: number;
}

export interface NativeNotifStatus {
  supported: boolean;
  permissionGranted: boolean;
  captureEnabled: boolean;
  bufferedCount: number;
}

interface TaksaNotifPluginContract {
  getStatus(): Promise<NativeNotifStatus>;
  openNotificationAccessSettings(): Promise<{ opened: boolean }>;
  setCaptureEnabled(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
  drainCapturedNotifications(): Promise<{ items: NativeCapturedNotification[] }>;
  drainSharedTexts(): Promise<{ items: Array<{ text: string; timestampMs: number }> }>;
  addListener(
    eventName: 'bankNotificationCaptured',
    listenerFunc: (item: NativeCapturedNotification) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'sharedTextReceived',
    listenerFunc: (item: { text: string; timestampMs: number }) => void,
  ): Promise<PluginListenerHandle>;
}

const TaksaNotif = registerPlugin<TaksaNotifPluginContract>('TaksaNotif');

export async function getNativeNotifStatus(): Promise<NativeNotifStatus> {
  if (!isNativeAndroid()) {
    return {
      supported: false,
      permissionGranted: false,
      captureEnabled: false,
      bufferedCount: 0,
    };
  }
  try {
    return await TaksaNotif.getStatus();
  } catch {
    return {
      supported: false,
      permissionGranted: false,
      captureEnabled: false,
      bufferedCount: 0,
    };
  }
}

export async function openAndroidNotificationAccessSettings(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await TaksaNotif.openNotificationAccessSettings();
    return Boolean(res.opened);
  } catch {
    return false;
  }
}

export async function setAndroidNotifCaptureEnabled(enabled: boolean): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await TaksaNotif.setCaptureEnabled({ enabled });
    return Boolean(res.enabled);
  } catch {
    return false;
  }
}

export async function drainAndroidCapturedNotifications(): Promise<NativeCapturedNotification[]> {
  if (!isNativeAndroid()) return [];
  try {
    const res = await TaksaNotif.drainCapturedNotifications();
    return Array.isArray(res.items) ? res.items : [];
  } catch {
    return [];
  }
}

export async function drainAndroidSharedTexts(): Promise<Array<{ text: string; timestampMs: number }>> {
  if (!isNativeAndroid()) return [];
  try {
    const res = await TaksaNotif.drainSharedTexts();
    return Array.isArray(res.items) ? res.items : [];
  } catch {
    return [];
  }
}

export function registerNativeCaptureListeners(handlers: {
  onNotification: (item: NativeCapturedNotification) => void;
  onSharedText: (item: { text: string; timestampMs: number }) => void;
}): () => void {
  if (!isNativeAndroid()) return () => {};
  let active = true;
  const handles: PluginListenerHandle[] = [];

  void TaksaNotif.addListener('bankNotificationCaptured', (item) => {
    if (active) handlers.onNotification(item);
  })
    .then((h) => {
      if (active) handles.push(h);
      else void h.remove();
    })
    .catch(() => {});

  void TaksaNotif.addListener('sharedTextReceived', (item) => {
    if (active) handlers.onSharedText(item);
  })
    .then((h) => {
      if (active) handles.push(h);
      else void h.remove();
    })
    .catch(() => {});

  return () => {
    active = false;
    for (const h of handles) {
      void h.remove();
    }
  };
}
