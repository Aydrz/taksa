import { useCallback, useEffect, useRef, useState } from 'react';
import { Backspace, Fingerprint, Lock } from '@phosphor-icons/react';
import {
  applyPinFailure,
  getCooldownRemainingSeconds,
  verifyPin,
  type PinThrottleState,
} from '../../data/pinCrypto';
import { useTaksa } from '../../hooks/useTaksaStore';
import {
  authenticateWithNativeBiometric,
  getNativeBiometricStatus,
} from '../../utils/nativeDeviceBridge';
import { LoadingSpinner } from '../ui/ActionButton';
import { TaksaMark } from '../ui/TaksaMark';

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];

export function PinLockOverlay() {
  const { settings, isLocked, unlockApp } = useTaksa();
  const [digits, setDigits] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [shakeCount, setShakeCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [throttle, setThrottle] = useState<PinThrottleState>({
    failedAttempts: 0,
    lockedUntilMs: null,
  });
  const [cooldownSec, setCooldownSec] = useState(0);
  const [biometricReady, setBiometricReady] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const verifyLockRef = useRef(false);
  const autoPromptedRef = useRef(false);

  const triggerBiometricUnlock = useCallback(async () => {
    if (bioBusy || verifyLockRef.current) return;
    setBioBusy(true);
    setErrorMsg(null);
    try {
      const res = await authenticateWithNativeBiometric();
      if (res.authenticated) {
        setDigits('');
        setThrottle({ failedAttempts: 0, lockedUntilMs: null });
        unlockApp();
      } else if (res.error) {
        setErrorMsg(res.error);
      }
    } finally {
      setBioBusy(false);
    }
  }, [bioBusy, unlockApp]);

  useEffect(() => {
    if (!isLocked) {
      autoPromptedRef.current = false;
      return;
    }
    if (!settings?.biometricEnabled) {
      setBiometricReady(false);
      return;
    }
    let active = true;
    void getNativeBiometricStatus().then((status) => {
      if (!active) return;
      setBiometricReady(status.available);
      if (status.available && !autoPromptedRef.current) {
        autoPromptedRef.current = true;
        void triggerBiometricUnlock();
      }
    });
    return () => {
      active = false;
    };
  }, [isLocked, settings?.biometricEnabled, triggerBiometricUnlock]);

  useEffect(() => {
    if (!throttle.lockedUntilMs) return;
    const tick = () => {
      const rem = getCooldownRemainingSeconds(throttle);
      setCooldownSec(rem);
      if (rem <= 0) {
        setThrottle({ failedAttempts: 0, lockedUntilMs: null });
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [throttle]);

  if (!isLocked || !settings?.pinEnabled || !settings.pinHash || !settings.pinSalt) {
    return null;
  }

  const handleDigit = async (key: string) => {
    if (cooldownSec > 0 || verifyLockRef.current) return;
    setErrorMsg(null);

    if (key === 'del') {
      setDigits((prev) => prev.slice(0, -1));
      return;
    }
    if (!/^\d$/.test(key) || digits.length >= 6) return;

    const next = `${digits}${key}`;
    setDigits(next);

    if (next.length === 6) {
      verifyLockRef.current = true;
      setVerifying(true);
      try {
        const ok = await verifyPin(next, settings.pinHash!, settings.pinSalt!);
        if (ok) {
          setDigits('');
          setThrottle({ failedAttempts: 0, lockedUntilMs: null });
          unlockApp();
        } else {
          const nextThrottle = applyPinFailure(throttle);
          setThrottle(nextThrottle);
          const rem = getCooldownRemainingSeconds(nextThrottle);
          setCooldownSec(rem);
          setDigits('');
          setShakeCount((c) => c + 1);
          setErrorMsg(
            rem > 0
              ? `Terlalu banyak percobaan salah. Tunggu ${rem} detik.`
              : 'PIN tidak cocok. Coba lagi.',
          );
        }
      } finally {
        verifyLockRef.current = false;
        setVerifying(false);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-lock-title"
      className="taksa-page-enter fixed inset-0 z-50 bg-bg text-ink flex flex-col items-center justify-center px-6 py-8 overflow-hidden"
    >
      <div className="relative z-10 w-full max-w-[340px] flex flex-col items-center">
        <div className="w-14 h-14 rounded-2xl bg-surface border border-[var(--taksa-border-subtle)] flex items-center justify-center mb-4">
          <TaksaMark size={30} />
        </div>
        <h1 id="pin-lock-title" className="text-xl font-bold flex items-center gap-2">
          <Lock size={19} weight="duotone" aria-hidden="true" />
          Masukkan PIN Taksa
        </h1>
        <p className="text-xs text-muted mt-1 text-center">
          Data keuangan tetap tersimpan aman di perangkat ini.
        </p>

        <div
          key={shakeCount}
          className={`flex items-center gap-3 my-7 ${shakeCount > 0 ? 'taksa-shake' : ''}`}
          aria-label={`${digits.length} dari 6 digit terisi`}
        >
          {Array.from({ length: 6 }, (_, i) => {
            const filled = i < digits.length;
            return (
              <span
                key={i}
                className={`w-3.5 h-3.5 rounded-full border transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-taksa)] ${
                  filled
                    ? 'bg-[#8538FD] border-[#8538FD] scale-115'
                    : 'bg-transparent border-border scale-100'
                }`}
              />
            );
          })}
        </div>

        {verifying ? (
          <p role="status" className="text-xs font-medium text-primary mb-4 inline-flex items-center gap-2">
            <LoadingSpinner size={14} />
            Memverifikasi PIN...
          </p>
        ) : cooldownSec > 0 ? (
          <p role="alert" className="text-xs font-medium text-warning mb-4 text-center taksa-num">
            Coba lagi dalam {cooldownSec} detik.
          </p>
        ) : errorMsg ? (
          <p role="alert" className="text-xs font-medium text-danger mb-4 text-center">
            {errorMsg}
          </p>
        ) : (
          <div className="h-4 mb-4" aria-hidden="true" />
        )}

        <div className="grid grid-cols-3 gap-3 w-full">
          {DIGITS.map((k, idx) => {
            if (k === 'bio') {
              if (!biometricReady) return <span key={idx} aria-hidden="true" />;
              return (
                <button
                  key={k}
                  type="button"
                  disabled={bioBusy || verifying}
                  onClick={() => void triggerBiometricUnlock()}
                  aria-label="Buka kunci dengan sidik jari atau wajah"
                  className="h-16 rounded-2xl bg-surface border border-[var(--taksa-border-subtle)] flex items-center justify-center text-primary hover:bg-surface-alt active:scale-95 disabled:opacity-40 transition-[transform,background-color,opacity] duration-150"
                >
                  {bioBusy ? (
                    <LoadingSpinner size={18} />
                  ) : (
                    <Fingerprint size={24} weight="duotone" aria-hidden="true" />
                  )}
                </button>
              );
            }
            if (k === 'del') {
              return (
                <button
                  key={k}
                  type="button"
                  disabled={cooldownSec > 0 || verifying || digits.length === 0}
                  onClick={() => void handleDigit('del')}
                  aria-label="Hapus satu digit"
                  className="h-16 rounded-2xl bg-surface border border-[var(--taksa-border-subtle)] flex items-center justify-center text-ink hover:bg-surface-alt active:scale-95 disabled:opacity-40 transition-[transform,background-color,opacity] duration-150"
                >
                  <Backspace size={21} weight="regular" aria-hidden="true" />
                </button>
              );
            }
            return (
              <button
                key={k}
                type="button"
                disabled={cooldownSec > 0 || verifying}
                onClick={() => void handleDigit(k)}
                className="h-16 rounded-2xl bg-surface border border-[var(--taksa-border-subtle)] text-xl font-semibold taksa-num text-ink hover:bg-surface-alt active:scale-95 disabled:opacity-40 transition-[transform,background-color,opacity] duration-150"
              >
                {k}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
