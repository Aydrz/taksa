import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowCounterClockwise,
  Camera,
  Check,
  ImageSquare,
  ListChecks,
  Scan,
  WarningCircle,
} from '@phosphor-icons/react';
import { currentTimeLocal, todayIsoLocal } from '../../data/defaultSeeds';
import {
  parseReceiptOcrText,
  type ParsedReceiptResult,
} from '../../data/receiptParser';
import { cleanTransactionName, inferCategoryId } from '../../data/smartParser';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { useTaksa } from '../../hooks/useTaksaStore';
import type { TransactionType } from '../../types/finance';
import { formatMoney, formatNumberInput, parseNumberInput } from '../../utils/format';
import { isNativeAndroid } from '../../utils/nativeAndroid';
import {
  captureReceiptPhotoNative,
  loadImageFileToElement,
  pickReceiptGalleryNative,
  recognizeReceiptCanvas,
  renderRgbReceiptCanvas,
  type ReceiptOcrProgress,
} from '../../utils/receiptOcr';
import { ActionButton } from '../ui/ActionButton';
import { BottomSheet } from '../ui/BottomSheet';
import { CategoryIcon } from '../ui/CategoryIcon';
import { TaksaSelect } from '../ui/TaksaSelect';
import { WalletAvatar } from '../wallet/WalletAvatar';

type ScanStage = 'capture' | 'scanning' | 'review';

export function ReceiptScanSheet() {
  const {
    receiptScanOpen,
    setReceiptScanOpen,
    activeBook,
    wallets,
    categories,
    transactions,
    settings,
    saveTransaction,
    stageFromNotificationText,
    setPendingReviewOpen,
    notify,
  } = useTaksa();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const scanSessionRef = useRef(0);
  const categoryManualRef = useRef(false);

  const [stage, setStage] = useState<ScanStage>('capture');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<ReceiptOcrProgress>({
    status: 'Menyiapkan OCR lokal...',
    percent: 0,
  });
  const [ocrEngineLabel, setOcrEngineLabel] = useState<string>('');
  const [parsedResult, setParsedResult] = useState<ParsedReceiptResult | null>(null);
  const [showRawText, setShowRawText] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  // Editable review fields
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayIsoLocal());
  const [time, setTime] = useState(currentTimeLocal());
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState('');

  const saveAction = useAsyncAction();
  const nativeAndroid = isNativeAndroid();
  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const activeCategories = useMemo(
    () => categories.filter((c) => !c.isArchived && c.type === txType),
    [categories, txType],
  );
  const latestDefaultsRef = useRef({ walletId: '', categoryId: '' });
  latestDefaultsRef.current = {
    walletId: wallets[0]?.id ?? '',
    categoryId: activeCategories[0]?.id ?? '',
  };

  const stopCameraStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startLiveCamera = useCallback(async () => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera langsung tidak tersedia di browser ini. Gunakan tombol Kamera HP atau Galeri di bawah.');
      return;
    }
    stopCameraStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.requestAnimationFrame(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        'Izin kamera browser tidak aktif atau kamera tidak ditemukan. Gunakan tombol Kamera HP atau Galeri di bawah.',
      );
      setCameraActive(false);
    }
  }, [stopCameraStream]);

  useEffect(() => {
    if (!receiptScanOpen) {
      scanSessionRef.current += 1;
      stopCameraStream();
      setStage('capture');
      setPreviewUrl(null);
      setParsedResult(null);
      setScanError(null);
      setCameraError(null);
      setShowRawText(false);
      categoryManualRef.current = false;
      return;
    }
    setTxType('expense');
    setWalletId(latestDefaultsRef.current.walletId);
    setCategoryId(latestDefaultsRef.current.categoryId);
  }, [receiptScanOpen, stopCameraStream]);

  useEffect(() => {
    if (!activeCategories.some((c) => c.id === categoryId)) {
      setCategoryId(activeCategories[0]?.id ?? '');
    }
  }, [activeCategories, categoryId]);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  const applyParsedOcrResult = useCallback(
    (ocrText: string, engine: 'mlkit-android' | 'tesseract-local', snapshotUrl: string) => {
      const trimmed = ocrText.trim();
      if (trimmed.length < 3) {
        setScanError(
          'Teks pada foto struk tidak terbaca jelas. Foto lebih dekat di tempat terang dan pastikan tidak buram.',
        );
        setStage('capture');
        return;
      }

      const parsed = parseReceiptOcrText(trimmed, {
        bookId: activeBook?.id ?? '',
        wallets,
        categories,
        transactions,
        defaultDate: todayIsoLocal(),
        defaultTime: currentTimeLocal(),
        source: 'paste',
        sourceLabel: 'Scan Struk',
      });

      const resolvedType: 'expense' | 'income' = parsed.type === 'income' ? 'income' : 'expense';
      const matchingCats = categories.filter((c) => !c.isArchived && c.type === resolvedType);

      if (snapshotUrl) {
        setPreviewUrl(snapshotUrl);
      }
      setOcrEngineLabel(engine === 'mlkit-android' ? 'ML Kit Perangkat' : 'Tesseract Lokal');
      setParsedResult(parsed);
      setTxType(resolvedType);
      setAmountText(parsed.amount > 0 ? formatNumberInput(String(parsed.amount)) : '');
      setNote(parsed.note);
      setDate(parsed.date);
      setTime(parsed.time);
      setWalletId(parsed.walletId || wallets[0]?.id || '');
      setCategoryId(parsed.categoryId || matchingCats[0]?.id || '');
      categoryManualRef.current = false;
      setShowRawText(false);
      setStage('review');
    },
    [activeBook?.id, categories, transactions, wallets],
  );

  const handleNativeAndroidScan = async (source: 'camera' | 'gallery') => {
    const sessionId = ++scanSessionRef.current;
    stopCameraStream();
    setScanError(null);
    setCameraError(null);
    setPreviewUrl(null);
    setStage('scanning');
    setProgress({
      status:
        source === 'camera'
          ? 'Membuka kamera HP dan menyiapkan ML Kit...'
          : 'Memilih foto struk dari galeri...',
      percent: 25,
    });

    const res =
      source === 'camera'
        ? await captureReceiptPhotoNative()
        : await pickReceiptGalleryNative();

    if (scanSessionRef.current !== sessionId) return;

    if (res.status === 'cancelled') {
      setStage('capture');
      return;
    }
    if (res.status === 'permission-denied' || res.status === 'error' || res.status === 'no-text') {
      setScanError(
        res.message ||
          'Teks struk belum terbaca. Pastikan foto tajam, terang, dan area total terlihat penuh.',
      );
      setStage('capture');
      return;
    }

    setProgress({ status: 'Menyusun baris dan nominal struk...', percent: 92 });
    applyParsedOcrResult(res.text, 'mlkit-android', res.previewDataUrl);
  };

  const runOcrOnRgbCanvas = useCallback(
    async (rgbCanvas: HTMLCanvasElement, snapshotDataUrl: string) => {
      const sessionId = ++scanSessionRef.current;
      stopCameraStream();
      setPreviewUrl(snapshotDataUrl);
      setStage('scanning');
      setScanError(null);
      setProgress({ status: 'Menyiapkan gambar struk...', percent: 8 });

      try {
        const ocr = await recognizeReceiptCanvas(rgbCanvas, (p) => {
          if (scanSessionRef.current === sessionId) {
            setProgress(p);
          }
        });
        if (scanSessionRef.current !== sessionId) return;

        applyParsedOcrResult(ocr.text, ocr.engine, snapshotDataUrl);
      } catch (err) {
        if (scanSessionRef.current !== sessionId) return;
        setScanError(
          err instanceof Error
            ? err.message
            : 'Gagal memindai teks struk. Coba ambil foto lebih dekat dan terang.',
        );
        setStage('capture');
      }
    },
    [applyParsedOcrResult, stopCameraStream],
  );

  const handleCaptureFromVideo = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      setCameraError('Kamera belum siap menangkap gambar. Coba lagi sebentar.');
      return;
    }
    const rgbCanvas = renderRgbReceiptCanvas(video, 2200);
    const previewCanvas = renderRgbReceiptCanvas(video, 640);
    await runOcrOnRgbCanvas(rgbCanvas, previewCanvas.toDataURL('image/jpeg', 0.8));
  };

  const handleFilePicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const img = await loadImageFileToElement(file);
      const rgbCanvas = renderRgbReceiptCanvas(img, 2400);
      const previewCanvas = renderRgbReceiptCanvas(img, 640);
      await runOcrOnRgbCanvas(rgbCanvas, previewCanvas.toDataURL('image/jpeg', 0.8));
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Gagal memuat foto struk.');
    }
  };

  const handleReviewNoteChange = (nextNote: string) => {
    setNote(nextNote);
    if (categoryManualRef.current) return;
    const cleaned = cleanTransactionName(nextNote, '');
    if (cleaned.length < 2) return;
    const inferred = inferCategoryId(cleaned, txType, categories, transactions);
    if (inferred) {
      setCategoryId(inferred);
    }
  };

  const handleSwitchType = (nextType: 'expense' | 'income') => {
    setTxType(nextType);
    categoryManualRef.current = false;
    const cleaned = cleanTransactionName(note, '');
    const inferred = inferCategoryId(
      cleaned || parsedResult?.rawText || '',
      nextType,
      categories,
      transactions,
    );
    if (inferred) {
      setCategoryId(inferred);
    }
  };

  const handleSaveDirect = async (e: FormEvent) => {
    e.preventDefault();
    if (saveAction.busy) return;
    const amount = parseNumberInput(amountText);
    if (amount <= 0) {
      setScanError('Nominal belum terbaca atau masih 0. Isi nominal total struk terlebih dahulu.');
      return;
    }
    if (!walletId) {
      setScanError('Pilih dompet pembayaran terlebih dahulu.');
      return;
    }
    setScanError(null);
    const cleanNote = note.trim() ? cleanTransactionName(note, note.trim()) : 'Struk Belanja';
    const saved = await saveAction.run(async () => {
      await saveTransaction({
        type: txType as TransactionType,
        amount,
        walletId,
        toWalletId: null,
        categoryId: categoryId || null,
        date,
        time,
        note: cleanNote,
        adminFee: 0,
      });
      return true;
    });
    if (saved) {
      notify('Transaksi dari scan struk berhasil disimpan.');
      setReceiptScanOpen(false);
    }
  };

  const handleSendToQueue = async () => {
    if (saveAction.busy) return;
    const amount = parseNumberInput(amountText);
    const cleanNote = note.trim() ? cleanTransactionName(note, note.trim()) : 'Struk Belanja';
    const prefix = txType === 'income' ? 'uang masuk ' : '';
    const line = `${prefix}${cleanNote} ${amount > 0 ? `Rp${amount}` : ''}`.trim();
    if (amount <= 0) {
      setScanError('Nominal belum terisi. Lengkapi nominal sebelum masuk ke antrean.');
      return;
    }
    const added = await saveAction.run(() =>
      stageFromNotificationText(line, 'paste', 'Scan Struk'),
    );
    if ((added ?? 0) > 0) {
      setReceiptScanOpen(false);
      setPendingReviewOpen(true);
    }
  };

  const handleClose = () => {
    if (saveAction.busy) return;
    scanSessionRef.current += 1;
    stopCameraStream();
    setReceiptScanOpen(false);
  };

  const currentAmountValue = parseNumberInput(amountText);

  return (
    <BottomSheet
      open={receiptScanOpen}
      onClose={handleClose}
      busy={saveAction.busy}
      title="Scan Struk Otomatis"
      subtitle="OCR lokal di perangkat, foto struk tidak dikirim ke server"
    >
      {/* Hidden browser camera & gallery file inputs (Web / PWA path) */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleFilePicked(e)}
        className="hidden"
        aria-label="Ambil foto struk dengan kamera HP"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFilePicked(e)}
        className="hidden"
        aria-label="Pilih foto struk dari galeri"
      />

      {stage === 'capture' ? (
        <div className="flex flex-col gap-4">
          {!nativeAndroid && cameraActive ? (
            <div className="relative overflow-hidden rounded-[22px] bg-black aspect-[3/4] max-h-[340px] border border-[var(--taksa-border-subtle)]">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-dashed border-white/65 shadow-[0_0_0_9999px_rgba(0,0,0,0.32)]"
              />
              <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-2.5 px-4">
                <button
                  type="button"
                  onClick={() => void handleCaptureFromVideo()}
                  className="taksa-cta-pill min-h-[46px] px-5 rounded-full text-xs font-semibold inline-flex items-center gap-2 shadow-lg active:scale-95 transition-transform"
                >
                  <Scan size={17} weight="bold" aria-hidden="true" />
                  Ambil & Baca Struk
                </button>
                <button
                  type="button"
                  onClick={stopCameraStream}
                  className="min-h-[46px] px-3.5 rounded-full bg-black/65 text-white text-xs font-medium border border-white/20"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-[22px] bg-surface-alt border border-dashed border-[var(--taksa-border-subtle)] p-5 text-center flex flex-col items-center gap-3">
              <span className="w-14 h-14 rounded-full bg-[#8538FD]/14 text-primary flex items-center justify-center">
                <Camera size={26} weight="duotone" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-1 max-w-[290px]">
                <p className="text-sm font-semibold text-ink">Pindai Struk Belanja atau QRIS</p>
                <p className="text-xs text-muted leading-relaxed">
                  Foto tegak lurus di tempat terang agar nama toko, daftar barang, dan total terbaca akurat di perangkat.
                </p>
              </div>
              {nativeAndroid ? (
                <button
                  type="button"
                  onClick={() => void handleNativeAndroidScan('camera')}
                  className="taksa-cta-pill min-h-[46px] px-5 rounded-full text-xs font-semibold inline-flex items-center gap-2 active:scale-95 transition-transform"
                >
                  <Camera size={16} weight="bold" aria-hidden="true" />
                  Foto Struk dengan Kamera HP
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startLiveCamera()}
                  className="taksa-cta-pill min-h-[46px] px-5 rounded-full text-xs font-semibold inline-flex items-center gap-2 active:scale-95 transition-transform"
                >
                  <Camera size={16} weight="bold" aria-hidden="true" />
                  Nyalakan Kamera Langsung
                </button>
              )}
            </div>
          )}

          {nativeAndroid ? (
            <button
              type="button"
              onClick={() => void handleNativeAndroidScan('gallery')}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink hover:border-[#8538FD]/50 inline-flex items-center justify-center gap-2 active:scale-[0.98]"
            >
              <ImageSquare size={16} weight="duotone" aria-hidden="true" />
              Pilih Foto Struk / Screenshot dari Galeri
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="min-h-[48px] px-3.5 rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink hover:border-[#8538FD]/50 inline-flex items-center justify-center gap-2 active:scale-[0.98]"
              >
                <Camera size={16} weight="duotone" aria-hidden="true" />
                Kamera Bawaan HP
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="min-h-[48px] px-3.5 rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink hover:border-[#8538FD]/50 inline-flex items-center justify-center gap-2 active:scale-[0.98]"
              >
                <ImageSquare size={16} weight="duotone" aria-hidden="true" />
                Pilih dari Galeri
              </button>
            </div>
          )}

          {cameraError ? (
            <p role="status" className="text-xs text-muted bg-surface-alt rounded-xl px-3.5 py-2.5">
              {cameraError}
            </p>
          ) : null}

          {scanError ? (
            <p
              role="alert"
              className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2.5 flex items-start gap-2"
            >
              <WarningCircle size={15} weight="bold" className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>{scanError}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {stage === 'scanning' ? (
        <div className="flex flex-col items-center gap-4 py-3">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Pratinjau foto struk yang sedang dipindai"
              className="w-full max-h-[220px] object-contain rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)]"
            />
          ) : null}

          <div className="w-full flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink">{progress.status}</span>
              <span className="taksa-num font-semibold text-primary">{progress.percent}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-alt overflow-hidden">
              <div
                style={{ width: `${Math.max(8, progress.percent)}%` }}
                className="h-full rounded-full bg-[#8538FD] transition-[width] duration-200"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              scanSessionRef.current += 1;
              setStage('capture');
            }}
            className="min-h-[42px] px-4 rounded-full bg-surface-alt text-xs font-medium text-muted hover:text-ink"
          >
            Batalkan Pindaian
          </button>
        </div>
      ) : null}

      {stage === 'review' && parsedResult ? (
        <form onSubmit={(e) => void handleSaveDirect(e)} className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-alt/80 border border-[var(--taksa-border-subtle)] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Foto struk"
                  className="w-10 h-10 rounded-xl object-cover shrink-0 border border-[var(--taksa-border-subtle)]"
                />
              ) : null}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink truncate">
                  Hasil Baca ({ocrEngineLabel || 'OCR Lokal'})
                </p>
                <p className="text-[11px] text-muted truncate">
                  {parsedResult.confidence === 'high'
                    ? 'Total struk terdeteksi akurat. Periksa sekilas lalu simpan.'
                    : parsedResult.confidence === 'medium'
                      ? 'Perkiraan nominal ditemukan. Pastikan angkanya sesuai.'
                      : 'Nominal tidak terbaca jelas. Ketik nominal total secara manual.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setStage('capture');
                setScanError(null);
              }}
              aria-label="Foto ulang struk"
              className="w-9 h-9 rounded-full bg-surface border border-[var(--taksa-border-subtle)] flex items-center justify-center text-muted hover:text-ink shrink-0"
            >
              <ArrowCounterClockwise size={15} weight="bold" aria-hidden="true" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Jenis transaksi struk"
            className="grid grid-cols-2 gap-1 p-1 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)]"
          >
            {(
              [
                { id: 'expense', label: 'Pengeluaran' },
                { id: 'income', label: 'Pemasukan' },
              ] as const
            ).map((opt) => {
              const active = txType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSwitchType(opt.id)}
                  className={`min-h-[36px] rounded-full text-xs font-semibold transition-colors ${
                    active ? 'bg-ink text-bg' : 'text-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="scan-amount" className="block text-xs text-muted">
              Total Nominal ({currency})
            </label>
            <input
              id="scan-amount"
              type="text"
              inputMode="numeric"
              required
              value={amountText}
              onChange={(e) => {
                setAmountText(formatNumberInput(e.target.value));
                setScanError(null);
              }}
              placeholder="0"
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-lg font-semibold taksa-num text-ink focus:outline-none focus:border-[#8538FD]"
            />
            {parsedResult.candidateAmounts.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-muted">Angka lain di struk:</span>
                {parsedResult.candidateAmounts.map((val) => {
                  const selected = currentAmountValue === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setAmountText(formatNumberInput(String(val)));
                        setScanError(null);
                      }}
                      className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-medium taksa-num border transition-colors ${
                        selected
                          ? 'bg-[#8538FD]/16 border-[#8538FD] text-primary'
                          : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                      }`}
                    >
                      {formatMoney(val, currency)}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="scan-note" className="block text-xs text-muted">
              Nama barang / toko
            </label>
            <input
              id="scan-note"
              type="text"
              value={note}
              onChange={(e) => handleReviewNoteChange(e.target.value)}
              placeholder="Misal: Indomaret atau Kopi susu"
              className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink focus:outline-none focus:border-[#8538FD]"
            />
            {parsedResult.detectedItems.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-muted">Barang terbaca:</span>
                {parsedResult.detectedItems.slice(0, 3).map((item, idx) => (
                  <button
                    key={`${item.name}-${idx}`}
                    type="button"
                    onClick={() => handleReviewNoteChange(item.name)}
                    className="min-h-[28px] px-2.5 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-[11px] text-muted hover:text-ink hover:border-[#8538FD]/50 transition-colors truncate max-w-[170px]"
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="scan-wallet" className="block text-xs text-muted mb-1">
                Dompet {parsedResult.paymentHint ? `(${parsedResult.paymentHint})` : ''}
              </label>
              <TaksaSelect
                id="scan-wallet"
                label="Dompet"
                sheetTitle="Pilih Dompet"
                value={walletId}
                onChange={setWalletId}
                options={wallets.map((w) => ({
                  value: w.id,
                  label: w.name,
                  description: formatMoney(w.currentBalance, currency, { masked }),
                  icon: <WalletAvatar wallet={w} size="sm" />,
                }))}
              />
            </div>

            <div>
              <label htmlFor="scan-cat" className="block text-xs text-muted mb-1">
                Kategori
              </label>
              <TaksaSelect
                id="scan-cat"
                label="Kategori"
                sheetTitle="Pilih Kategori"
                value={categoryId}
                onChange={(val) => {
                  categoryManualRef.current = true;
                  setCategoryId(val);
                }}
                options={activeCategories.map((c) => ({
                  value: c.id,
                  label: c.name,
                  icon: <CategoryIcon name={c.icon} size={16} color={c.color} />,
                }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="scan-date" className="block text-xs text-muted mb-1">
                Tanggal
              </label>
              <input
                id="scan-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-xs text-ink taksa-num"
              />
            </div>
            <div>
              <label htmlFor="scan-time" className="block text-xs text-muted mb-1">
                Jam
              </label>
              <input
                id="scan-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-xs text-ink taksa-num"
              />
            </div>
          </div>

          {parsedResult.rawText ? (
            <div>
              <button
                type="button"
                onClick={() => setShowRawText((v) => !v)}
                className="text-[11.5px] font-medium text-primary hover:underline"
              >
                {showRawText ? 'Sembunyikan teks mentah OCR' : 'Lihat teks mentah hasil OCR'}
              </button>
              {showRawText ? (
                <pre className="mt-1.5 max-h-[120px] overflow-y-auto rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-2.5 text-[11px] text-muted whitespace-pre-wrap font-mono">
                  {parsedResult.rawText}
                </pre>
              ) : null}
            </div>
          ) : null}

          {scanError ? (
            <p role="alert" className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2">
              {scanError}
            </p>
          ) : null}

          <div className="flex flex-col gap-2 pt-1">
            <ActionButton
              type="submit"
              loading={saveAction.busy}
              loadingLabel="Menyimpan transaksi..."
              className="w-full min-h-[48px] text-sm"
            >
              <Check size={16} weight="bold" aria-hidden="true" />
              Simpan Transaksi
            </ActionButton>
            <button
              type="button"
              disabled={saveAction.busy}
              onClick={() => void handleSendToQueue()}
              className="w-full min-h-[44px] rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-semibold text-ink hover:border-[#8538FD]/50 inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <ListChecks size={15} weight="duotone" aria-hidden="true" />
              Masukkan ke Antrean Perlu Dicek
            </button>
          </div>
        </form>
      ) : null}
    </BottomSheet>
  );
}
