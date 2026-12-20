import { afterEach, describe, expect, it, vi } from "vitest";
import { readBarcodePhoto } from "@/lib/barcode-photo";

const mocks = vi.hoisted(() => ({ decode: vi.fn(), draw: vi.fn(), revoke: vi.fn() }));
vi.mock("@/lib/barcode-reader", () => ({ createBarcodeReader: async () => ({}) }));
vi.mock("@/lib/barcode-enhancement", () => ({ decodeEnhancedCanvas: mocks.decode }));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("barcode photo", () => {
  it("tries the full photo and a crop, then releases the local image", async () => {
    vi.stubGlobal("URL", Object.assign(class extends URL {}, {
      createObjectURL: () => "blob:local", revokeObjectURL: mocks.revoke,
    }));
    vi.stubGlobal("Image", class {
      naturalWidth = 4000;
      naturalHeight = 3000;
      onload?: () => void;
      set src(_url: string) { queueMicrotask(() => this.onload?.()); }
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: mocks.draw } as never);
    mocks.decode.mockReturnValueOnce(null).mockReturnValueOnce("9780140328721");
    const file = new File(["photo"], "barcode.jpg", { type: "image/jpeg" });
    expect(await readBarcodePhoto(file)).toBe("9780140328721");
    expect(mocks.draw).toHaveBeenCalledTimes(2);
    expect(mocks.decode).toHaveBeenCalledTimes(2);
    expect(mocks.revoke).toHaveBeenCalledWith("blob:local");
  });
});
