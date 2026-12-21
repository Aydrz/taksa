import { registerPlugin } from '@capacitor/core';
import { preprocessReceiptCanvas } from '../data/receiptParser';
import { isNativeAndroid } from './nativeAndroid';
import { openNativeAppSettings } from './nativeDeviceBridge';

export type NativeReceiptOcrStatus =
  | 'ok'
  | 'cancelled'
  | 'permission-denied'
  | 'no-text'
  | 'error';

interface NativeReceiptScanResponse {
  status?: NativeReceiptOcrStatus;
  text?: string;
  previewDataUrl?: string;
  engine?: string;
  permanentlyDenied?: boolean;
  message?: string;
}

interface TaksaOcrPluginContract {
  recognizeBase64(options: { base64: string }): Promise<NativeReceiptScanResponse>;
  captureReceiptPhoto(): Promise<NativeReceiptScanResponse>;
  pickReceiptFromGallery(): Promise<NativeReceiptScanResponse>;
}

const TaksaOcr = registerPlugin<TaksaOcrPluginContract>('TaksaOcr');

export interface ReceiptOcrProgress {
  status: string;
  percent: number;
}

export interface ReceiptOcrResult {
  text: string;
  engine: 'mlkit-android' | 'tesseract-local';
  previewDataUrl?: string;
}

export interface NativeDirectScanResult {
  status: NativeReceiptOcrStatus;
  text: string;
  previewDataUrl: string;
  engine: 'mlkit-android';
  message?: string;
}

async function runNativeDirectScan(
  invoker: () => Promise<NativeReceiptScanResponse>,
): Promise<NativeDirectScanResult> {
  if (!isNativeAndroid()) {
    return {
      status: 'error',
      text: '',
      previewDataUrl: '',
      engine: 'mlkit-android',
      message: 'Scan native hanya tersedia di aplikasi Android Taksa.',
    };
  }
  try {
    const res = await invoker();
    const text = typeof res.text === 'string' ? res.text : '';
    const previewDataUrl = typeof res.previewDataUrl === 'string' ? res.previewDataUrl : '';
    const status: NativeReceiptOcrStatus =
      res.status ?? (text.trim().length > 0 ? 'ok' : 'no-text');
    if (status === 'permission-denied' && res.permanentlyDenied) {
      void openNativeAppSettings();
    }
    return {
      status,
      text,
      previewDataUrl,
      engine: 'mlkit-android',
      message: res.message,
    };
  } catch (err) {
    return {
      status: 'error',
      text: '',
      previewDataUrl: '',
      engine: 'mlkit-android',
      message:
        err instanceof Error && err.message
          ? err.message
          : 'Gagal membaca struk dengan kamera perangkat.',
    };
  }
}

/**
 * Launches Android's native camera with runtime CAMERA permission, EXIF auto-rotation,
 * full-resolution RGB decoding, and ML Kit 2D row-aligned OCR.
 */
export function captureReceiptPhotoNative(): Promise<NativeDirectScanResult> {
  return runNativeDirectScan(() => TaksaOcr.captureReceiptPhoto());
}

/**
 * Launches Android's native gallery picker (no storage permission required), EXIF auto-rotation,
 * full-resolution RGB decoding, and ML Kit 2D row-aligned OCR.
 */
export function pickReceiptGalleryNative(): Promise<NativeDirectScanResult> {
  return runNativeDirectScan(() => TaksaOcr.pickReceiptFromGallery());
}

/**
 * Draws an image/video frame to a clean RGB canvas sized generously for OCR without
 * destructive binarization (ideal for ML Kit; Tesseract path applies grayscale enhancement).
 */
export function renderRgbReceiptCanvas(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  maxDimension = 2200,
): HTMLCanvasElement {
  const srcWidth =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width
        : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height
        : source.height;

  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const scale = Math.min(1, maxDimension / Math.max(safeW, safeH));
  const width = Math.max(1, Math.round(safeW * scale));
  const height = Math.max(1, Math.round(safeH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(source, 0, 0, width, height);
  }
  return canvas;
}

/**
 * Runs on-device receipt OCR without paid APIs:
 * 1) On Android APK, sends full-color RGB canvas to native Google ML Kit Text Recognition
 *    with 2D bounding-box row reconstruction (sub-second, 100% offline).
 * 2) On Web/PWA (or if native ML Kit is unavailable), enhances contrast for Tesseract.js locally.
 */
export async function recognizeReceiptCanvas(
  rgbCanvas: HTMLCanvasElement,
  onProgress?: (progress: ReceiptOcrProgress) => void,
): Promise<ReceiptOcrResult> {
  if (isNativeAndroid()) {
    onProgress?.({ status: 'Membaca struk dengan ML Kit perangkat...', percent: 35 });
    try {
      const dataUrl = rgbCanvas.toDataURL('image/jpeg', 0.94);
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

  onProgress?.({ status: 'Meningkatkan kontras struk...', percent: 10 });
  const enhancedCanvas = preprocessReceiptCanvas(rgbCanvas, 1800);

  onProgress?.({ status: 'Menyiapkan mesin OCR lokal...', percent: 16 });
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
        : Math.min(29, Math.max(16, Math.round(rawPct * 0.28)));
    onProgress?.({ status: statusText, percent: mappedPct });
  };

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    try {
      worker = await createWorker('ind+eng', 1, { logger });
    } catch {
      worker = await createWorker('eng', 1, { logger });
    }
    const result = await worker.recognize(enhancedCanvas);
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
