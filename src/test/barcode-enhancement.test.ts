import { describe, expect, it, vi } from "vitest";
import { BinaryBitmap, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from "@zxing/library";
import { enhanceBarcodePixels, scanVideoFrame } from "@/lib/barcode-enhancement";

describe("barcode image enhancement", () => {
  it("can decode a low-contrast, slightly blurred EAN image after enhancement", () => {
    const left = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
    const even = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
    const code = "9780140328721";
    const bits = "101" + [...code.slice(1, 7)].map((digit, i) =>
      (["L", "G", "G", "L", "G", "L"][i] === "L" ? left : even)[Number(digit)]).join("") +
      "01010" + [...code.slice(7)].map((digit) => left[Number(digit)]!.replace(/[01]/g, (b) => b === "0" ? "1" : "0")).join("") + "101";
    const width = (bits.length + 24) * 6, height = 60;
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let dx = -1; dx <= 1; dx++) sum += bits[Math.floor((x + dx) / 6) - 12] === "1" ? 75 : 175;
      const p = (y * width + x) * 4;
      pixels[p] = pixels[p + 1] = pixels[p + 2] = sum / 3;
      pixels[p + 3] = 255;
    }
    enhanceBarcodePixels(pixels, width, height);
    const luminance = Uint8ClampedArray.from({ length: width * height }, (_, i) => pixels[i * 4]!);
    const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(luminance, width, height)));
    const reader = new MultiFormatReader();
    reader.setHints(new Map());
    expect(reader.decodeWithState(bitmap).getText()).toBe(code);
  });

  it("increases contrast and produces opaque grayscale pixels", () => {
    const pixels = new Uint8ClampedArray([
      80, 80, 80, 255, 100, 100, 100, 255, 150, 150, 150, 255,
      80, 80, 80, 255, 100, 100, 100, 255, 150, 150, 150, 255,
      80, 80, 80, 255, 100, 100, 100, 255, 150, 150, 150, 255,
    ]);
    enhanceBarcodePixels(pixels, 3, 3);
    expect(pixels[0]).toBe(0);
    expect(pixels[8]).toBe(255);
    expect(pixels[3]).toBe(255);
    expect(pixels[4]).toBe(pixels[5]);
  });

  it("tries the enhanced frame when the original cannot be read", () => {
    const data = new Uint8ClampedArray(16).fill(100);
    const raw = { drawImage: vi.fn(), getImageData: vi.fn(() => ({ data })) };
    const processed = { putImageData: vi.fn() };
    const original = { width: 0, height: 0, getContext: () => raw } as unknown as HTMLCanvasElement;
    const enhanced = { width: 0, height: 0, getContext: () => processed } as unknown as HTMLCanvasElement;
    const video = { readyState: 2, videoWidth: 2, videoHeight: 2 } as HTMLVideoElement;
    const reader = { decodeFromCanvas: vi.fn().mockImplementationOnce(() => { throw new Error(); })
      .mockReturnValueOnce({ getText: () => "9780140328721" }) };
    const result = scanVideoFrame(video, reader as never, original, enhanced, 3);
    expect(result).toBe("9780140328721");
    expect(processed.putImageData).toHaveBeenCalledOnce();
    expect(reader.decodeFromCanvas).toHaveBeenCalledTimes(2);
  });
});
