import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BarcodeScanner } from "@/components/barcode-scanner";

const mocks = vi.hoisted(() => ({
  decode: vi.fn(),
  open: vi.fn(),
  lookup: vi.fn(),
  stop: vi.fn(),
}));

vi.mock("@zxing/browser", () => ({
  BarcodeFormat: { EAN_13: 1, EAN_8: 2, UPC_A: 3 },
  BrowserMultiFormatReader: class {
    decodeFromStream = mocks.decode;
  },
}));
vi.mock("@/lib/barcode.functions", () => ({ lookupBarcode: mocks.lookup }));
vi.mock("@/lib/scanner-camera", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/scanner-camera")>(),
  openScannerCamera: mocks.open,
}));

describe("barcode scanner", () => {
  it("searches automatically when a valid code is read", async () => {
    mocks.decode.mockResolvedValue({ stop: mocks.stop });
    mocks.open.mockResolvedValue({ getVideoTracks: () => [], getTracks: () => [] });
    mocks.lookup.mockResolvedValue([{ title: "Testbuch" }]);
    render(<BarcodeScanner collection="books" onApply={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Barcode scannen" }));
    await waitFor(() => expect(mocks.decode).toHaveBeenCalled());
    const scan = mocks.decode.mock.calls[0]![2] as (
      result: { getText: () => string }, error: null, controls: { stop: () => void }
    ) => void;
    scan({ getText: () => "123" }, null, { stop: mocks.stop });
    expect(mocks.lookup).not.toHaveBeenCalled();
    scan({ getText: () => "9780140328721" }, null, { stop: mocks.stop });
    await waitFor(() => expect(mocks.lookup).toHaveBeenCalledWith({
      data: { code: "9780140328721", collection: "books" },
    }));
    expect(await screen.findByRole("button", { name: "Testbuch" })).toBeTruthy();
  });
});
