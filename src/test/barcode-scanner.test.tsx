import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BarcodeScanner } from "@/components/barcode-scanner";

const mocks = vi.hoisted(() => ({ scan: vi.fn(), open: vi.fn(), lookup: vi.fn() }));
vi.mock("@/lib/barcode-reader", () => ({ createBarcodeReader: async () => ({}) }));
vi.mock("@/lib/barcode-enhancement", () => ({ scanVideoFrame: mocks.scan }));
vi.mock("@/lib/scanner-camera", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/scanner-camera")>(),
  openScannerCamera: mocks.open,
}));
vi.mock("@/lib/barcode.functions", () => ({ lookupBarcode: mocks.lookup }));
afterEach(() => { vi.restoreAllMocks(); vi.resetAllMocks(); });

describe("barcode scanner", () => {
  it("lets the overview choose a collection", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    mocks.open.mockResolvedValue({ getTracks: () => [] });
    mocks.scan.mockReturnValue("036000291452");
    mocks.lookup.mockResolvedValue([{ title: "Nintendo Switch" }]);
    const apply = vi.fn();
    render(<BarcodeScanner onApply={apply} />);
    fireEvent.click(screen.getByRole("button", { name: "Barcode scannen" }));
    fireEvent.change(screen.getByLabelText("Sammlung"), { target: { value: "consoles" } });
    fireEvent.click(await screen.findByRole("button", { name: "Nintendo Switch" }));
    expect(apply).toHaveBeenCalledWith({ title: "Nintendo Switch" }, "consoles");
  });
  it("searches automatically when a frame is decoded", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    mocks.open.mockResolvedValue({ getTracks: () => [] });
    mocks.scan.mockReturnValueOnce(null).mockReturnValueOnce("9780140328721");
    mocks.lookup.mockResolvedValue([{ title: "Testbuch" }]);
    render(<BarcodeScanner collection="books" onApply={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Barcode scannen" }));
    await waitFor(() => expect(mocks.lookup).toHaveBeenCalledWith({
      data: { code: "9780140328721", collection: "books" },
    }));
    expect(await screen.findByRole("button", { name: "Testbuch" })).toBeTruthy();
    expect(screen.queryByText("Manuell scharfstellen")).toBeNull();
  });

  it("offers a live retry when the camera is unavailable", async () => {
    mocks.open.mockRejectedValue(new Error("Camera unavailable"));
    render(<BarcodeScanner collection="books" onApply={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Barcode scannen" }));
    expect(await screen.findByRole("button", { name: "Live-Scan starten" })).toBeTruthy();
    expect(screen.queryByLabelText("Barcode fotografieren")).toBeNull();
    expect(screen.queryByLabelText("Barcode oder ISBN")).toBeNull();
  });
});
