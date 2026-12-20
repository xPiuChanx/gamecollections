import { createBarcodeReader } from "./barcode-reader";
import { decodeEnhancedCanvas } from "./barcode-enhancement";

/** Read the camera photo locally, first in full and then in a central crop. */
export async function readBarcodePhoto(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Bild konnte nicht geöffnet werden"));
      image.src = url;
    });
    if (!image.naturalWidth || !image.naturalHeight) return null;
    const reader = await createBarcodeReader();
    const original = document.createElement("canvas");
    const enhanced = document.createElement("canvas");
    const context = original.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    for (const fraction of [1, 0.75]) {
      const sourceWidth = image.naturalWidth * fraction;
      const sourceHeight = image.naturalHeight * fraction;
      const scale = Math.min(1, 2560 / Math.max(sourceWidth, sourceHeight));
      original.width = Math.max(2, Math.round(sourceWidth * scale));
      original.height = Math.max(2, Math.round(sourceHeight * scale));
      context.drawImage(image, (image.naturalWidth - sourceWidth) / 2, (image.naturalHeight - sourceHeight) / 2,
        sourceWidth, sourceHeight, 0, 0, original.width, original.height);
      const code = decodeEnhancedCanvas(original, enhanced, reader);
      if (code) return code;
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
