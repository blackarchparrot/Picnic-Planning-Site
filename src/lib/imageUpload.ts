const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024; // 15 MB raw phone photo limit before client resize
const MAX_DIMENSION = 1000;
const TARGET_QUALITY = 0.82;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected image file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Selected file is not a readable image.'));
    img.src = src;
  });
}

/**
 * Compresses and resizes a selected photo in the browser so uploads are fast
 * on mobile connections and lightweight for server storage (no Firebase Storage).
 * GIFs are kept intact when already compact so simple animations remain preserved.
 */
export async function prepareImageForUpload(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Please choose a JPG, PNG, WebP, or GIF image.');
  }
  if (file.size > MAX_ORIGINAL_BYTES) {
    throw new Error('Image is too large. Please pick a photo under 15 MB.');
  }

  // Keep small GIFs untouched so animation frames stay intact
  if (file.type === 'image/gif' && file.size <= 2 * 1024 * 1024) {
    return readFileAsDataUrl(file);
  }

  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(dataUrl);

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width <= 0 || height <= 0) {
    throw new Error('Could not read image dimensions.');
  }

  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return dataUrl;
  }

  ctx.drawImage(img, 0, 0, width, height);

  // Prefer WebP when supported for crisp small photos, fallback to JPEG
  const webp = canvas.toDataURL('image/webp', TARGET_QUALITY);
  if (webp.startsWith('data:image/webp') && webp.length < 3_500_000) {
    return webp;
  }

  // Fill white behind transparent PNGs when converting to JPEG
  if (file.type === 'image/png') {
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  }
  const jpeg = canvas.toDataURL('image/jpeg', TARGET_QUALITY);
  if (jpeg.length >= 3_500_000) {
    return canvas.toDataURL('image/jpeg', 0.65);
  }
  return jpeg;
}
