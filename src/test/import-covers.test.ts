import { describe, expect, it, vi } from "vitest";
import { addImportCovers, findBookCoverByIdentifiers } from "@/lib/import-covers";
import { withBookEans, withBookIsbns, withCollection } from "@/lib/collections";
import { lookupBarcode } from "@/lib/barcode.functions";
import type { GameInput } from "@/lib/games";

vi.mock("@/lib/barcode.functions", () => ({ lookupBarcode: vi.fn() }));

const game = (title: string, cover_url: string | null = null): GameInput => ({
  title, cover_url, platform: "PC", status: "backlog", format: "digital", service: null, tags: [],
});

describe("import covers", () => {
  it("uses the ISBN first and rejects unrelated EAN results", async () => {
    const book = withBookEans(withBookIsbns(withCollection(game("Test"), "books"), ["9780306406157"]), ["4006381333931"]);
    vi.mocked(lookupBarcode).mockResolvedValueOnce([]).mockResolvedValueOnce([
      { title: "Unrelated", cover: "https://example.com/wrong.jpg" },
    ]);
    expect(await findBookCoverByIdentifiers(book)).toBeNull();
    expect(vi.mocked(lookupBarcode).mock.calls.map(([arg]) => (arg?.data as { code: string }).code))
      .toEqual(["9780306406157", "4006381333931"]);
  });

  it("prefers an edition cover over a supplied READO image when requested", async () => {
    const book = withBookIsbns(withCollection(game("Test", "https://example.com/reado.jpg"), "books"), ["9780306406157"]);
    vi.mocked(lookupBarcode).mockResolvedValueOnce([{ title: "Test", cover: "https://example.com/edition.jpg" }]);
    const result = await addImportCovers([book], vi.fn(), undefined, true);
    expect(result.rows[0]?.cover_url).toBe("https://example.com/edition.jpg");
  });

  it("preserves supplied covers and imports rows even if a lookup fails", async () => {
    const source = [game("Existing", "https://example.com/existing.jpg"), game("Found"), game("Missing")];
    const lookup = vi.fn(async (row: GameInput) => {
      if (row.title === "Missing") throw new Error("Offline");
      return "https://example.com/found.jpg";
    });
    const progress = vi.fn();
    const result = await addImportCovers(source, progress, lookup);
    expect(result.rows.map((row) => row.cover_url)).toEqual([
      "https://example.com/existing.jpg", "https://example.com/found.jpg", null,
    ]);
    expect(result).toMatchObject({ found: 1, missing: 1 });
    expect(source[1]?.cover_url).toBeNull();
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(progress).toHaveBeenLastCalledWith({ done: 2, total: 2, found: 1 });
  });
});
