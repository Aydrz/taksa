const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;
export const MAX_PIN_ATTEMPTS = 5;
export const PIN_COOLDOWN_MS = 30_000;

export function isValidPinFormat(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function deriveKeyBits(pin: string, salt: Uint8Array): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API tidak tersedia pada peramban ini.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const derived = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_BITS,
  );
  return new Uint8Array(derived);
}

export async function hashPin(pin: string): Promise<{ hash: string; salt: string }> {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN harus terdiri dari tepat 6 digit angka.');
  }
  const saltBytes = new Uint8Array(SALT_BYTES);
  globalThis.crypto.getRandomValues(saltBytes);
  const hashBytes = await deriveKeyBits(pin, saltBytes);
  return {
    hash: bytesToBase64(hashBytes),
    salt: bytesToBase64(saltBytes),
  };
}

export async function verifyPin(
  pin: string,
  expectedHash: string,
  saltBase64: string,
): Promise<boolean> {
  if (!isValidPinFormat(pin)) return false;
  try {
    const saltBytes = base64ToBytes(saltBase64);
    const expectedBytes = base64ToBytes(expectedHash);
    const actualBytes = await deriveKeyBits(pin, saltBytes);
    return timingSafeEqual(actualBytes, expectedBytes);
  } catch {
    return false;
  }
}

export interface PinThrottleState {
  failedAttempts: number;
  lockedUntilMs: number | null;
}

export function applyPinFailure(state: PinThrottleState, nowMs = Date.now()): PinThrottleState {
  const nextAttempts = state.failedAttempts + 1;
  if (nextAttempts >= MAX_PIN_ATTEMPTS) {
    return {
      failedAttempts: 0,
      lockedUntilMs: nowMs + PIN_COOLDOWN_MS,
    };
  }
  return {
    failedAttempts: nextAttempts,
    lockedUntilMs: state.lockedUntilMs,
  };
}

export function getCooldownRemainingSeconds(state: PinThrottleState, nowMs = Date.now()): number {
  if (state.lockedUntilMs === null || state.lockedUntilMs <= nowMs) return 0;
  return Math.ceil((state.lockedUntilMs - nowMs) / 1000);
}
