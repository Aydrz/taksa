import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNativeAndroid } from './nativeAndroid';

interface TaksaNotifPluginContract {
  drainSharedTexts(): Promise<{ items: Array<{ text: string; timestampMs: number }> }>;
  addListener(
    eventName: 'sharedTextReceived',
    listenerFunc: (item: { text: string; timestampMs: number }) => void,
  ): Promise<PluginListenerHandle>;
}

const TaksaNotif = registerPlugin<TaksaNotifPluginContract>('TaksaNotif');

export async function drainAndroidSharedTexts(): Promise<Array<{ text: string; timestampMs: number }>> {
  if (!isNativeAndroid()) return [];
  try {
    const res = await TaksaNotif.drainSharedTexts();
    return Array.isArray(res.items) ? res.items : [];
  } catch {
    return [];
  }
}

export function registerNativeSharedTextListener(
  onSharedText: (item: { text: string; timestampMs: number }) => void,
): () => void {
  if (!isNativeAndroid()) return () => {};
  let active = true;
  let handle: PluginListenerHandle | null = null;

  void TaksaNotif.addListener('sharedTextReceived', (item) => {
    if (active) onSharedText(item);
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
