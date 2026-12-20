import { afterEach, describe, expect, it, vi } from "vitest";
import { searchBooks, searchConsoleManufacturer, searchFilms } from "@/lib/collection-lookup";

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

  it("returns film directors and distinguishes films by year", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      const params = new URL(input).searchParams;
      if (params.get("action") === "wbsearchentities") return { ok: true, json: async () => ({
        search: [
          { id: "Q1", label: "Dune", description: "Film von 1984" },
          { id: "Q2", label: "Dune", description: "Film von 2021" },
          { id: "Q3", label: "Dune", description: "Videospiel" },
        ],
      }) };
      if (params.get("props") === "claims") return { ok: true, json: async () => ({ entities: {
        Q1: { claims: { P57: [{ mainsnak: { datavalue: { value: { id: "Q10" } } } }],
          P577: [{ mainsnak: { datavalue: { value: { time: "+1984-01-01T00:00:00Z" } } } }],
          P3383: [{ mainsnak: { datavalue: { value: "Dune poster.jpg" } } }] } },
        Q2: { claims: { P57: [{ mainsnak: { datavalue: { value: { id: "Q20" } } } }],
          P577: [{ mainsnak: { datavalue: { value: { time: "+2021-01-01T00:00:00Z" } } } }] } },
      } }) };
      return { ok: true, json: async () => ({ entities: {
        Q10: { labels: { de: { value: "David Lynch" } } },
        Q20: { labels: { de: { value: "Denis Villeneuve" } } },
      } }) };
    }));
    const films = await searchFilms("Dune");
    expect(films).toHaveLength(2);
    expect(films[0]).toMatchObject({
      year: 1984, directors: ["David Lynch"],
      cover: "https://commons.wikimedia.org/wiki/Special:FilePath/Dune%20poster.jpg?width=330",
    });
    expect(films[1]).toMatchObject({ year: 2021, directors: ["Denis Villeneuve"] });
  });
});
