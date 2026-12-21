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
  preprocessReceiptCanvas,
  type ParsedReceiptResult,
} from '../../data/receiptParser';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { useTaksa } from '../../hooks/useTaksaStore';
import { formatMoney, formatNumberInput, parseNumberInput } from '../../utils/format';
import {
  loadImageFileToElement,
  recognizeReceiptCanvas,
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
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayIsoLocal());
  const [time, setTime] = useState(currentTimeLocal());
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState('');

  const saveAction = useAsyncAction();
  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const expenseCategories = useMemo(
    () => categories.filter((c) => !c.isArchived && c.type === 'expense'),
    [categories],
  );
  const latestDefaultsRef = useRef({ walletId: '', categoryId: '' });
  latestDefaultsRef.current = {
    walletId: wallets[0]?.id ?? '',
    categoryId: expenseCategories[0]?.id ?? '',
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
      setCameraError('Kamera langsung tidak tersedia di browser ini. Gunakan tombol Foto / Galeri di bawah.');
      return;
    }
    stopCameraStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1600 },
          height: { ideal: 1200 },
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
        'Izin kamera tidak aktif atau kamera tidak ditemukan. Gunakan tombol Kamera HP atau Galeri di bawah.',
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
      return;
    }
    setWalletId(latestDefaultsRef.current.walletId);
    setCategoryId(latestDefaultsRef.current.categoryId);
    // Do not auto-fail noisily on desktop without camera; let user start live camera or pick photo directly
  }, [receiptScanOpen, stopCameraStream]);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  const runOcrOnCanvas = useCallback(
    async (canvas: HTMLCanvasElement, snapshotDataUrl: string) => {
      const sessionId = ++scanSessionRef.current;
      stopCameraStream();
      setPreviewUrl(snapshotDataUrl);
      setStage('scanning');
      setScanError(null);
      setProgress({ status: 'Menyiapkan gambar struk...', percent: 8 });

      try {
        const ocr = await recognizeReceiptCanvas(canvas, (p) => {
          if (scanSessionRef.current === sessionId) {
            setProgress(p);
          }
        });
        if (scanSessionRef.current !== sessionId) return;

        const parsed = parseReceiptOcrText(ocr.text, {
          bookId: activeBook?.id ?? '',
          wallets,
          categories,
          transactions,
          defaultDate: todayIsoLocal(),
          defaultTime: currentTimeLocal(),
          source: 'paste',
          sourceLabel: 'Scan Struk',
        });

        setOcrEngineLabel(ocr.engine === 'mlkit-android' ? 'ML Kit Perangkat' : 'Tesseract Lokal');
        setParsedResult(parsed);
        setAmountText(parsed.amount > 0 ? formatNumberInput(String(parsed.amount)) : '');
        setNote(parsed.note);
        setDate(parsed.date);
        setTime(parsed.time);
        setWalletId(parsed.walletId || wallets[0]?.id || '');
        setCategoryId(parsed.categoryId || expenseCategories[0]?.id || '');
        setStage('review');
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
    [activeBook?.id, categories, expenseCategories, stopCameraStream, transactions, wallets],
  );

  const handleCaptureFromVideo = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      setCameraError('Kamera belum siap menangkap gambar. Coba lagi sebentar.');
      return;
    }
    const processed = preprocessReceiptCanvas(video);
    const previewCanvas = document.createElement('canvas');
    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    previewCanvas.width = Math.round(video.videoWidth * scale);
    previewCanvas.height = Math.round(video.videoHeight * scale);
    previewCanvas.getContext('2d')?.drawImage(video, 0, 0, previewCanvas.width, previewCanvas.height);
    await runOcrOnCanvas(processed, previewCanvas.toDataURL('image/jpeg', 0.8));
  };

  const handleFilePicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const img = await loadImageFileToElement(file);
      const processed = preprocessReceiptCanvas(img);
      const previewCanvas = document.createElement('canvas');
      const scale = Math.min(1, 640 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      previewCanvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      previewCanvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      previewCanvas.getContext('2d')?.drawImage(img, 0, 0, previewCanvas.width, previewCanvas.height);
      await runOcrOnCanvas(processed, previewCanvas.toDataURL('image/jpeg', 0.8));
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Gagal memuat foto struk.');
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
    const saved = await saveAction.run(async () => {
      await saveTransaction({
        type: 'expense',
        amount,
        walletId,
        toWalletId: null,
        categoryId: categoryId || null,
        date,
        time,
        note: note.trim() || 'Struk Belanja',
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
    const line = `${note.trim() || 'Struk Belanja'} ${amount > 0 ? `Rp${amount}` : ''}`.trim();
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

  return (
    <BottomSheet
      open={receiptScanOpen}
      onClose={handleClose}
      busy={saveAction.busy}
      title="Scan Struk Otomatis"
      subtitle="OCR lokal di perangkat, foto struk tidak dikirim ke server"
    >
      {/* Hidden native camera & gallery file inputs */}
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
          {cameraActive ? (
            <div className="relative overflow-hidden rounded-[22px] bg-black aspect-[3/4] max-h-[340px] border border-[var(--taksa-border-subtle)]">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover"
              />
              {/* Subtle corner receipt alignment frame */}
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
              <div className="flex flex-col gap-1 max-w-[280px]">
                <p className="text-sm font-semibold text-ink">Pindai Struk Belanja atau QRIS</p>
                <p className="text-xs text-muted leading-relaxed">
                  Arahkan kamera ke area total belanja di tempat terang. Nama toko, total, dan tanggal dibaca otomatis di perangkat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void startLiveCamera()}
                className="taksa-cta-pill min-h-[46px] px-5 rounded-full text-xs font-semibold inline-flex items-center gap-2 active:scale-95 transition-transform"
              >
                <Camera size={16} weight="bold" aria-hidden="true" />
                Nyalakan Kamera Langsung
              </button>
            </div>
          )}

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
                    ? 'Total struk terdeteksi. Periksa sekilas lalu simpan.'
                    : parsedResult.confidence === 'medium'
                      ? 'Perkiraan nominal ditemukan. Pastikan angkanya sesuai.'
                      : 'Nominal tidak terbaca jelas. Silakan ketik nominal manual.'}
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

          <div>
            <label htmlFor="scan-amount" className="block text-xs text-muted mb-1">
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
          </div>

          <div>
            <label htmlFor="scan-note" className="block text-xs text-muted mb-1">
              Merchant / Catatan
            </label>
            <input
              id="scan-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: Indomaret"
              className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink focus:outline-none focus:border-[#8538FD]"
            />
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
                onChange={setCategoryId}
                options={expenseCategories.map((c) => ({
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
