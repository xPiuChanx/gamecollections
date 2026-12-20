import { normalizeBarcode } from "./barcodes";

export async function createBarcodeReader() {
  const { BrowserMultiFormatReader, BarcodeFormat } = await import("@zxing/browser");
  const { DecodeHintType } = await import("@zxing/library");
  const hints = new Map<number, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A]],
    [DecodeHintType.TRY_HARDER, true],
  ]);
  return new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 100 });
}

/** Decode the photo locally. The image is never sent to the lookup service. */
export async function readBarcodePhoto(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const reader = await createBarcodeReader();
    const result = await reader.decodeFromImageUrl(url);
    return normalizeBarcode(result.getText());
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
