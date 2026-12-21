import { isNativeAndroid } from './nativeAndroid';
import {
  openNativeAppSettings,
  registerNativeSpeechInterimListener,
  startNativeAndroidSpeech,
  stopNativeAndroidSpeech,
} from './nativeDeviceBridge';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getWebSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isVoiceLedgerSupported(): boolean {
  return isNativeAndroid() || getWebSpeechCtor() !== null;
}

const BASIC_WORDS: Record<string, number> = {
  nol: 0,
  satu: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
  sepuluh: 10,
  sebelas: 11,
};

function parseIndonesianNumberWords(tokens: string[]): number | null {
  if (tokens.length === 0) return null;
  let total = 0;
  let current = 0;
  let consumed = false;

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok === 'setengah') {
      if (current === 0 && total === 0) {
        current = 0.5;
      } else {
        current += 0.5;
      }
      consumed = true;
      continue;
    }
    if (tok === 'seratus') {
      current += 100;
      consumed = true;
      continue;
    }
    if (tok === 'seribu') {
      total += (current || 1) * 1000;
      current = 0;
      consumed = true;
      continue;
    }
    if (tok === 'sejuta') {
      total += (current || 1) * 1_000_000;
      current = 0;
      consumed = true;
      continue;
    }
    if (tok in BASIC_WORDS) {
      current += BASIC_WORDS[tok];
      consumed = true;
      continue;
    }
    if (/^\d+(?:[.,]\d+)?$/.test(tok)) {
      current += Number(tok.replace(',', '.'));
      consumed = true;
      continue;
    }
    if (tok === 'belas') {
      current += 10;
      consumed = true;
      continue;
    }
    if (tok === 'puluh') {
      current = (current || 1) * 10;
      consumed = true;
      continue;
    }
    if (tok === 'ratus') {
      current = (current || 1) * 100;
      consumed = true;
      continue;
    }
    if (tok === 'ribu' || tok === 'rb') {
      total += (current || 1) * 1000;
      current = 0;
      consumed = true;
      continue;
    }
    if (tok === 'juta' || tok === 'jt') {
      total += (current || 1) * 1_000_000;
      current = 0;
      consumed = true;
      continue;
    }
    return null;
  }

  if (!consumed) return null;
  const val = Math.round(total + current);
  return val > 0 ? val : null;
}

const NUMBER_WORD_SET = new Set([
  ...Object.keys(BASIC_WORDS),
  'belas',
  'puluh',
  'ratus',
  'seratus',
  'ribu',
  'seribu',
  'rb',
  'juta',
  'sejuta',
  'jt',
  'setengah',
]);

const MAGNITUDE_SET = new Set(['ribu', 'seribu', 'rb', 'juta', 'sejuta', 'jt', 'ratus', 'seratus']);

/**
 * Normalizes spoken Indonesian speech-to-text transcripts into clean smartParser input.
 * Examples:
 * - "bensin tiga puluh ribu gopay terus es teh lima ribu tunai" -> "bensin 30000 gopay, es teh 5000 tunai"
 * - "gaji masuk 8 koma 5 juta bni" -> "gaji masuk 8,5jt bni"
 * - "kopi 25 ribu dana" -> "kopi 25rb dana"
 */
export function normalizeSpokenIndonesianFinanceText(raw: string): string {
  let text = raw
    .trim()
    .replace(/\brupiah\b/gi, '')
    .replace(/\b(\d+)\s+koma\s+(\d+)\s*(juta|jt)\b/gi, '$1,$2jt')
    .replace(/\b(\d+)\s+koma\s+(\d+)\s*(ribu|rb)\b/gi, '$1,$2rb')
    .replace(/\b(\d+(?:[.,]\d+)?)\s+ribu\b/gi, '$1rb')
    .replace(/\b(\d+(?:[.,]\d+)?)\s+juta\b/gi, '$1jt')
    .replace(/\s+\b(?:terus|lalu|kemudian|sama)\b\s+/gi, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Handle spoken "delapan koma lima juta" -> "8,5jt"
  text = text.replace(
    /\b(satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)\s+koma\s+(satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan)\s*(juta|jt|ribu|rb)\b/gi,
    (_m, a: string, b: string, unit: string) => {
      const n1 = BASIC_WORDS[a.toLowerCase()];
      const n2 = BASIC_WORDS[b.toLowerCase()];
      const shortUnit = unit.toLowerCase().startsWith('j') ? 'jt' : 'rb';
      return `${n1},${n2}${shortUnit}`;
    },
  );

  // Convert contiguous Indonesian number word spans that include a magnitude (ribu/juta/ratus)
  const words = text.split(' ');
  const out: string[] = [];
  let i = 0;
  while (i < words.length) {
    const clean = words[i].toLowerCase().replace(/^[,.;:]+|[,.;:]+$/g, '');
    if (NUMBER_WORD_SET.has(clean)) {
      const span: string[] = [];
      let j = i;
      let hasMagnitude = false;
      let trailingPunct = '';
      while (j < words.length) {
        const rawTok = words[j];
        const stripped = rawTok.toLowerCase().replace(/^[,.;:]+|[,.;:]+$/g, '');
        if (!NUMBER_WORD_SET.has(stripped) && !/^\d+(?:[.,]\d+)?$/.test(stripped)) {
          break;
        }
        span.push(stripped);
        if (MAGNITUDE_SET.has(stripped)) hasMagnitude = true;
        const punctMatch = rawTok.match(/([,.;:]+)$/);
        if (punctMatch) {
          trailingPunct = punctMatch[1];
          j += 1;
          break;
        }
        j += 1;
      }

      if (hasMagnitude) {
        const parsed = parseIndonesianNumberWords(span);
        if (parsed !== null) {
          out.push(`${parsed}${trailingPunct}`);
          i = j;
          continue;
        }
      }
    }
    out.push(words[i]);
    i += 1;
  }

  return out
    .join(' ')
    .replace(/\s+,/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export interface VoiceSessionHandle {
  stop: () => void;
}

export interface VoiceSessionCallbacks {
  onInterim?: (text: string) => void;
  onFinal: (normalizedText: string, rawTranscript: string) => void;
  onError: (message: string) => void;
  onEnd?: () => void;
}

export function startVoiceLedgerSession(
  callbacks: VoiceSessionCallbacks,
): VoiceSessionHandle {
  // Always prioritize native Android runtime RECORD_AUDIO permission dialog + Android speech services
  // before Web Speech API, because Android WebView exposes broken/permissionless webkitSpeechRecognition.
  if (isNativeAndroid()) {
    let cancelled = false;
    const unsubInterim = registerNativeSpeechInterimListener((partial) => {
      if (cancelled) return;
      callbacks.onInterim?.(normalizeSpokenIndonesianFinanceText(partial));
    });

    void startNativeAndroidSpeech()
      .then((res) => {
        if (cancelled) return;
        if (res.status === 'ok' && res.transcript) {
          callbacks.onFinal(
            normalizeSpokenIndonesianFinanceText(res.transcript),
            res.transcript,
          );
          return;
        }
        if (res.status === 'cancelled') {
          return;
        }
        if (res.status === 'permission-denied') {
          callbacks.onError(
            res.message ||
              'Izin mikrofon belum aktif. Pilih Izinkan pada dialog Android untuk mencatat dengan suara.',
          );
          if (res.permanentlyDenied) {
            void openNativeAppSettings();
          }
          return;
        }
        callbacks.onError(
          res.message || 'Suara belum tertangkap. Coba ucapkan lebih jelas ke mikrofon.',
        );
      })
      .finally(() => {
        unsubInterim();
        if (!cancelled) callbacks.onEnd?.();
      });

    return {
      stop: () => {
        cancelled = true;
        unsubInterim();
        void stopNativeAndroidSpeech();
      },
    };
  }

  const Ctor = getWebSpeechCtor();

  if (Ctor) {
    try {
      const recognition = new Ctor();
      recognition.lang = 'id-ID';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let settled = false;
      let latestTranscript = '';

      recognition.onresult = (ev) => {
        let combined = '';
        let hasFinal = false;
        for (let i = 0; i < ev.results.length; i += 1) {
          const res = ev.results[i];
          if (res?.[0]?.transcript) {
            combined += `${res[0].transcript} `;
          }
          if (res?.isFinal) hasFinal = true;
        }
        const cleaned = combined.trim();
        if (!cleaned) return;
        latestTranscript = cleaned;
        const normalized = normalizeSpokenIndonesianFinanceText(cleaned);
        callbacks.onInterim?.(normalized);
        if (hasFinal && !settled) {
          settled = true;
          callbacks.onFinal(normalized, cleaned);
        }
      };

      recognition.onerror = (ev) => {
        if (settled) return;
        settled = true;
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          callbacks.onError('Izin mikrofon belum aktif. Izinkan mikrofon di browser untuk catat suara.');
        } else if (ev.error === 'no-speech') {
          callbacks.onError('Suara belum terdengar. Coba ucapkan lebih dekat ke mikrofon.');
        } else if (ev.error === 'network') {
          callbacks.onError('Layanan pengenal suara browser butuh koneksi atau paket bahasa HP.');
        } else if (ev.error !== 'aborted') {
          callbacks.onError('Gagal menangkap suara. Coba lagi sebentar.');
        }
      };

      recognition.onend = () => {
        if (!settled && latestTranscript) {
          settled = true;
          callbacks.onFinal(
            normalizeSpokenIndonesianFinanceText(latestTranscript),
            latestTranscript,
          );
        }
        callbacks.onEnd?.();
      };

      recognition.start();
      return {
        stop: () => {
          try {
            recognition.stop();
          } catch {
            // Ignore stop after end.
          }
        },
      };
    } catch {
      // Fall through to unsupported message.
    }
  }

  callbacks.onError('Browser ini belum mendukung input suara. Gunakan Chrome atau aplikasi Android Taksa.');
  callbacks.onEnd?.();
  return { stop: () => {} };
}
