import { isNativeAndroid } from './nativeAndroid';
import {
  cancelNativeAndroidSpeech,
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
    .replace(/,?\s+\b(?:terus|lalu|kemudian|sama)\b\s+/gi, ', ')
    .replace(/,\s*,+/g, ', ')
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

const AMOUNT_HINT_RE =
  /(?:\d{3,}|\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta|k)\b|\b(?:ribu|seribu|rb|juta|sejuta|jt|ratus|seratus)\b)/i;

/**
 * Joins two consecutive spoken recognition chunks across a silence pause:
 * uses a comma separator when both chunks carry an amount (two distinct transactions),
 * and a space when the user merely paused mid-sentence.
 */
export function appendSpokenTranscriptChunk(existing: string, addition: string): string {
  const left = existing.trim();
  const right = addition.trim();
  if (!left) return right;
  if (!right) return left;

  const lastComma = left.lastIndexOf(',');
  const tailChunk = lastComma >= 0 ? left.slice(lastComma + 1).trim() : left;
  const bothHaveAmount = AMOUNT_HINT_RE.test(tailChunk) && AMOUNT_HINT_RE.test(right);
  const startsWithJoiner = /^(?:terus|lalu|kemudian|sama)\b|^,/i.test(right);

  if (bothHaveAmount && !startsWithJoiner) {
    return `${left}, ${right}`;
  }
  return `${left} ${right}`;
}

export interface VoiceSessionHandle {
  /** Stops manual recording and commits the accumulated transcript to onFinal. */
  stop: () => void;
  /** Silently aborts recording without committing (used when closing sheet or unmounting). */
  abort: () => void;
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
  // Always prioritize native Android runtime RECORD_AUDIO permission dialog + continuous SpeechRecognizer
  // before Web Speech API, because Android WebView exposes broken/permissionless webkitSpeechRecognition.
  if (isNativeAndroid()) {
    let aborted = false;
    let stopRequested = false;
    let latestInterimRaw = '';

    const unsubInterim = registerNativeSpeechInterimListener((partial) => {
      if (aborted) return;
      latestInterimRaw = partial;
      callbacks.onInterim?.(normalizeSpokenIndonesianFinanceText(partial));
    });

    void startNativeAndroidSpeech()
      .then((res) => {
        if (aborted) return;
        const rawTranscript = res.transcript.trim() || (stopRequested ? latestInterimRaw.trim() : '');
        if ((res.status === 'ok' || (stopRequested && res.status === 'no-speech')) && rawTranscript) {
          callbacks.onFinal(
            normalizeSpokenIndonesianFinanceText(rawTranscript),
            rawTranscript,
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
        if (!aborted) callbacks.onEnd?.();
      });

    return {
      stop: () => {
        if (aborted || stopRequested) return;
        stopRequested = true;
        void stopNativeAndroidSpeech();
      },
      abort: () => {
        if (aborted) return;
        aborted = true;
        stopRequested = true;
        unsubInterim();
        void cancelNativeAndroidSpeech();
      },
    };
  }

  const Ctor = getWebSpeechCtor();

  if (Ctor) {
    try {
      const recognition = new Ctor();
      recognition.lang = 'id-ID';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let manualStop = false;
      let aborted = false;
      let settled = false;
      let committedTranscript = '';
      let cycleTranscript = '';
      let restartTimer: ReturnType<typeof setTimeout> | null = null;

      const clearRestartTimer = () => {
        if (restartTimer !== null) {
          clearTimeout(restartTimer);
          restartTimer = null;
        }
      };

      const finalizeSession = () => {
        if (settled || aborted) return;
        settled = true;
        clearRestartTimer();
        const combined = appendSpokenTranscriptChunk(committedTranscript, cycleTranscript);
        committedTranscript = combined;
        cycleTranscript = '';

        if (combined) {
          callbacks.onFinal(normalizeSpokenIndonesianFinanceText(combined), combined);
        } else {
          callbacks.onError('Suara belum terdengar. Coba ucapkan lebih dekat ke mikrofon.');
        }
        callbacks.onEnd?.();
      };

      recognition.onresult = (ev) => {
        if (aborted || settled) return;
        let combinedCycle = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          const res = ev.results[i];
          if (res?.[0]?.transcript) {
            combinedCycle += `${res[0].transcript} `;
          }
        }
        const cleaned = combinedCycle.trim();
        if (!cleaned) return;
        cycleTranscript = cleaned;
        const preview = appendSpokenTranscriptChunk(committedTranscript, cycleTranscript);
        callbacks.onInterim?.(normalizeSpokenIndonesianFinanceText(preview));
      };

      recognition.onerror = (ev) => {
        if (aborted || settled) return;
        if ((ev.error === 'no-speech' || ev.error === 'aborted') && !manualStop) {
          return;
        }
        if (manualStop && (ev.error === 'no-speech' || ev.error === 'aborted')) {
          finalizeSession();
          return;
        }

        const captured = appendSpokenTranscriptChunk(committedTranscript, cycleTranscript);
        if (captured && (ev.error === 'network' || ev.error === 'audio-capture')) {
          finalizeSession();
          return;
        }

        settled = true;
        clearRestartTimer();
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          callbacks.onError('Izin mikrofon belum aktif. Izinkan mikrofon di browser untuk catat suara.');
        } else if (ev.error === 'network') {
          callbacks.onError('Layanan pengenal suara browser butuh koneksi atau paket bahasa HP.');
        } else if (ev.error !== 'aborted') {
          callbacks.onError('Gagal menangkap suara. Coba lagi sebentar.');
        }
        callbacks.onEnd?.();
      };

      recognition.onend = () => {
        if (aborted || settled) return;
        if (cycleTranscript) {
          committedTranscript = appendSpokenTranscriptChunk(committedTranscript, cycleTranscript);
          cycleTranscript = '';
        }

        if (!manualStop) {
          clearRestartTimer();
          restartTimer = setTimeout(() => {
            restartTimer = null;
            if (aborted || settled || manualStop) return;
            try {
              recognition.start();
            } catch {
              finalizeSession();
            }
          }, 120);
          return;
        }

        finalizeSession();
      };

      recognition.start();
      return {
        stop: () => {
          if (aborted || manualStop || settled) return;
          manualStop = true;
          if (restartTimer !== null) {
            // Browser was resting between auto-restart cycles: commit immediately.
            finalizeSession();
            return;
          }
          try {
            recognition.stop();
          } catch {
            finalizeSession();
          }
        },
        abort: () => {
          if (aborted) return;
          aborted = true;
          manualStop = true;
          settled = true;
          clearRestartTimer();
          try {
            recognition.abort();
          } catch {
            // Ignore abort after end.
          }
        },
      };
    } catch {
      // Fall through to unsupported message.
    }
  }

  callbacks.onError('Browser ini belum mendukung input suara. Gunakan Chrome atau aplikasi Android Taksa.');
  callbacks.onEnd?.();
  return { stop: () => {}, abort: () => {} };
}
