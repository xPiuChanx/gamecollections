import { describe, expect, it, vi } from "vitest";
import { addImportCovers } from "@/lib/import-covers";
import type { GameInput } from "@/lib/games";

const game = (title: string, cover_url: string | null = null): GameInput => ({
  title, cover_url, platform: "PC", status: "backlog", format: "digital", service: null, tags: [],
});

describe("import covers", () => {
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
