const MAX_INPUT_BYTES = 5 * 1024 * 1024;
const OUTPUT_SIZE = 128;

/**
 * Resizes a user-selected image file locally on an HTML canvas into a compact
 * square PNG data URL (128x128) for 100% offline storage in IndexedDB.
 */
export async function resizeImageToLogoDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih berkas gambar yang valid (PNG, JPG, WebP, atau SVG).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Ukuran gambar terlalu besar (maksimal 5 MB).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
      el.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Peramban tidak mendukung pengolahan gambar lokal.');
    }

    const srcW = Math.max(1, img.naturalWidth || img.width);
    const srcH = Math.max(1, img.naturalHeight || img.height);
    const scale = Math.min(OUTPUT_SIZE / srcW, OUTPUT_SIZE / srcH);
    const drawW = Math.round(srcW * scale);
    const drawH = Math.round(srcH * scale);
    const dx = Math.round((OUTPUT_SIZE - drawW) / 2);
    const dy = Math.round((OUTPUT_SIZE - drawH) / 2);

    ctx.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    ctx.drawImage(img, dx, dy, drawW, drawH);

    const webp = canvas.toDataURL('image/webp', 0.88);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
