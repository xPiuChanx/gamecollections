import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanProductTitle, normalizeBarcode, productPlatform } from "@/lib/barcodes";
import { findBarcodeProducts } from "@/lib/barcode.server";

afterEach(() => vi.unstubAllGlobals());

describe("barcode scanning", () => {
  it("validates EAN and UPC and converts ISBN-10", () => {
    expect(normalizeBarcode("978-0-14-032872-1")).toBe("9780140328721");
    expect(normalizeBarcode("0-14-032872-6")).toBe("9780140328721");
    expect(normalizeBarcode("036000291452")).toBe("036000291452");
    expect(normalizeBarcode("9780140328722")).toBeNull();
    expect(normalizeBarcode("abc")).toBeNull();
  });

  it("extracts a platform without keeping its suffix in the title", () => {
    expect(productPlatform("Skyrim - PS5")).toBe("PlayStation 5");
    expect(cleanProductTitle("Skyrim - PS5")).toBe("Skyrim");
    expect(productPlatform("Mario (Nintendo Switch)")).toBe("Nintendo Switch");
    expect(cleanProductTitle("Mario (Nintendo Switch)")).toBe("Mario");
  });

  it("looks up books by ISBN and retains author and cover", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ docs: [{ title: "Fantastic Mr. Fox", author_name: ["Roald Dahl"], cover_i: 123 }] }),
    });
    vi.stubGlobal("fetch", fetch);
    expect(await findBarcodeProducts("9780140328721", "books")).toEqual([{
      title: "Fantastic Mr. Fox", detail: "Roald Dahl",
      cover: "https://covers.openlibrary.org/b/id/123-M.jpg?default=false",
    }]);
    expect(String(fetch.mock.calls[0]?.[0])).toContain("isbn=9780140328721");
  });

  it("maps product results for games and rejects non-ISBN book codes", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ items: [{ title: "Skyrim - PS5", images: ["https://example.com/cover.jpg"] }] }),
    });
    vi.stubGlobal("fetch", fetch);
    expect(await findBarcodeProducts("036000291452", "books")).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    expect(await findBarcodeProducts("036000291452", "games")).toEqual([{
      title: "Skyrim", detail: "PlayStation 5", cover: "https://example.com/cover.jpg",
    }]);
  });
});
