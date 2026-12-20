import { afterEach, describe, expect, it, vi } from "vitest";
import { searchBooks, searchConsoleManufacturer } from "@/lib/collection-lookup";

afterEach(() => vi.unstubAllGlobals());

describe("collection lookup", () => {
  it("finds manufacturers for common console names", async () => {
    expect(await searchConsoleManufacturer("PS5")).toBe("Sony");
    expect(await searchConsoleManufacturer("Nintendo Switch")).toBe("Nintendo");
    expect(await searchConsoleManufacturer("Xbox Series X")).toBe("Microsoft");
  });

  it("ranks matching book titles first and includes authors and cover", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ docs: [
        { key: "/works/OL1W", title: "Dune Encyclopedia", author_name: ["Other"] },
        { key: "/works/OL2W", title: "Dune", author_name: ["Frank Herbert"], first_publish_year: 1965, cover_i: 123 },
      ] }),
    }));
    const hits = await searchBooks("Dune");
    expect(hits[0]).toMatchObject({
      title: "Dune", authors: ["Frank Herbert"], year: 1965,
      cover: "https://covers.openlibrary.org/b/id/123-M.jpg?default=false",
    });
  });
});
