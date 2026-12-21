import { registerPlugin } from '@capacitor/core';
import { isNativeAndroid } from './nativeAndroid';

interface TaksaOcrPluginContract {
  recognizeBase64(options: { base64: string }): Promise<{ text: string; engine: string }>;
}

const TaksaOcr = registerPlugin<TaksaOcrPluginContract>('TaksaOcr');

export interface ReceiptOcrProgress {
  status: string;
  percent: number;
}

export interface ReceiptOcrResult {
  text: string;
  engine: 'mlkit-android' | 'tesseract-local';
}

/**
 * Runs on-device receipt OCR without paid APIs:
 * 1) On Android APK, tries native Google ML Kit Text Recognition (sub-second, 100% offline).
 * 2) On Web/PWA (or if native ML Kit is unavailable), dynamically loads Tesseract.js locally.
 */
export async function recognizeReceiptCanvas(
  canvas: HTMLCanvasElement,
  onProgress?: (progress: ReceiptOcrProgress) => void,
): Promise<ReceiptOcrResult> {
  if (isNativeAndroid()) {
    onProgress?.({ status: 'Membaca struk dengan ML Kit perangkat...', percent: 35 });
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const nativeRes = await TaksaOcr.recognizeBase64({ base64 });
      if (nativeRes && typeof nativeRes.text === 'string' && nativeRes.text.trim().length > 0) {
        onProgress?.({ status: 'Selesai membaca struk', percent: 100 });
        return { text: nativeRes.text, engine: 'mlkit-android' };
      }
    } catch {
      // Fall through cleanly to local Tesseract.js engine.
    }
  }

  onProgress?.({ status: 'Menyiapkan mesin OCR lokal...', percent: 12 });
  const { createWorker } = await import('tesseract.js');

  const logger = (msg: { status?: string; progress?: number }) => {
    const rawPct = typeof msg.progress === 'number' ? Math.round(msg.progress * 100) : 0;
    const statusText =
      msg.status === 'recognizing text'
        ? 'Membaca teks pada struk...'
        : msg.status === 'loading language traineddata'
          ? 'Memuat kamus teks lokal...'
          : 'Menyiapkan OCR lokal...';
    const mappedPct =
      msg.status === 'recognizing text'
        ? Math.min(98, Math.max(30, 30 + Math.round(rawPct * 0.68)))
        : Math.min(29, Math.max(12, Math.round(rawPct * 0.28)));
    onProgress?.({ status: statusText, percent: mappedPct });
  };

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    try {
      worker = await createWorker('ind+eng', 1, { logger });
    } catch {
      // Fallback to English-only model if Indonesian traineddata fails offline
      worker = await createWorker('eng', 1, { logger });
    }
    const result = await worker.recognize(canvas);
    onProgress?.({ status: 'Selesai membaca struk', percent: 100 });
    return {
      text: result.data.text ?? '',
      engine: 'tesseract-local',
    };
  } finally {
    if (worker) {
      await worker.terminate();
    }
  }
}

export function loadImageFileToElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Berkas gambar struk tidak dapat dibaca.'));
    };
    img.src = url;
  });
}
