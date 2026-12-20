import { normalizeBarcode } from "./barcodes";
import type { createBarcodeReader } from "./barcode-reader";

type CanvasReader = Pick<Awaited<ReturnType<typeof createBarcodeReader>>, "decodeFromCanvas">;

/** Increase local edge contrast in a grayscale image, in place. */
export function enhanceBarcodePixels(pixels: Uint8ClampedArray, width: number, height: number): void {
  if (width < 2 || height < 2 || pixels.length !== width * height * 4) return;
  const count = width * height;
  const gray = new Uint8Array(count);
  const histogram = new Uint32Array(256);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const value = Math.round(pixels[p]! * 0.299 + pixels[p + 1]! * 0.587 + pixels[p + 2]! * 0.114);
    gray[i] = value;
    histogram[value] = histogram[value]! + 1;
  }
  const cutoff = Math.max(1, Math.floor(count * 0.01));
  let low = 0, high = 255, total = 0;
  while (low < 255 && total + histogram[low]! < cutoff) total += histogram[low++]!;
  total = 0;
  while (high > low && total + histogram[high]! < cutoff) total += histogram[high--]!;
  const range = high - low;
  const levels = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    levels[i] = range >= 24 ? Math.round(Math.max(0, Math.min(255, (i - low) * 255 / range))) : i;
  }
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const center = levels[gray[i]!]!;
    let value = center;
    if (i >= width && i < count - width && i % width !== 0 && i % width !== width - 1) {
      const neighbors = levels[gray[i - 1]!]! + levels[gray[i + 1]!]! +
        levels[gray[i - width]!]! + levels[gray[i + width]!]!;
      value = Math.max(0, Math.min(255, center + 0.7 * (4 * center - neighbors)));
    }
    pixels[p] = pixels[p + 1] = pixels[p + 2] = value;
    pixels[p + 3] = 255;
  }
}

/** Try the original canvas, then a sharpened copy. */
export function decodeEnhancedCanvas(
  original: HTMLCanvasElement, enhanced: HTMLCanvasElement, reader: CanvasReader,
): string | null {
  const raw = original.getContext("2d", { willReadFrequently: true });
  const processed = enhanced.getContext("2d", { willReadFrequently: true });
  if (!raw || !processed) return null;
  for (const canvas of [original, enhanced]) {
    if (canvas.width !== original.width) canvas.width = original.width;
    if (canvas.height !== original.height) canvas.height = original.height;
  }
  function decode(canvas: HTMLCanvasElement): string | null {
    try { return normalizeBarcode(reader.decodeFromCanvas(canvas).getText()); } catch { return null; }
  }
  const direct = decode(original);
  if (direct) return direct;
  const image = raw.getImageData(0, 0, original.width, original.height);
  enhanceBarcodePixels(image.data, original.width, original.height);
  processed.putImageData(image, 0, 0);
  return decode(enhanced);
}

/** Try the original frame, then an enhanced copy. No image leaves the device. */
export function scanVideoFrame(
  video: HTMLVideoElement, reader: CanvasReader, original: HTMLCanvasElement,
  enhanced: HTMLCanvasElement, attempt: number,
): string | null {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;
  const full = attempt % 4 === 3;
  const sourceWidth = video.videoWidth * (full ? 1 : 0.94);
  const sourceHeight = video.videoHeight * (full ? 1 : 0.65);
  const scale = Math.min(1, 1600 / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(2, Math.round(sourceWidth * scale));
  const height = Math.max(2, Math.round(sourceHeight * scale));
  for (const canvas of [original, enhanced]) {
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }
  const raw = original.getContext("2d", { willReadFrequently: true });
  if (!raw) return null;
  raw.drawImage(video, (video.videoWidth - sourceWidth) / 2, (video.videoHeight - sourceHeight) / 2,
    sourceWidth, sourceHeight, 0, 0, width, height);
  return decodeEnhancedCanvas(original, enhanced, reader);
}
