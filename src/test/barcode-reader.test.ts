import { afterEach, describe, expect, it, vi } from "vitest";
import { readBarcodePhoto } from "@/lib/barcode-reader";

const mocks = vi.hoisted(() => ({ decode: vi.fn() }));
vi.mock("@zxing/browser", () => ({
  BarcodeFormat: { EAN_13: 1, EAN_8: 2, UPC_A: 3 },
  BrowserMultiFormatReader: class { decodeFromImageUrl = mocks.decode; },
}));

afterEach(() => vi.unstubAllGlobals());

describe("photo barcode reading", () => {
  it("reads a valid code locally and releases the image URL", async () => {
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", Object.assign(class extends URL {}, {
      createObjectURL: () => "blob:photo", revokeObjectURL,
    }));
    mocks.decode.mockResolvedValue({ getText: () => "9780140328721" });
    expect(await readBarcodePhoto(new File(["image"], "barcode.jpg"))).toBe("9780140328721");
    expect(mocks.decode).toHaveBeenCalledWith("blob:photo");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:photo");
  });
});
