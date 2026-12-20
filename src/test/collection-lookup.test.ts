import { afterEach, describe, expect, it, vi } from "vitest";
import { bookTitleScore, searchBooks, searchConsoleManufacturer, searchFilms } from "@/lib/collection-lookup";
import { parseDnbRecords } from "@/lib/dnb.server";

vi.mock("@/lib/dnb.functions", () => ({ searchDnbBooks: vi.fn().mockResolvedValue([]) }));

afterEach(() => vi.unstubAllGlobals());

describe("collection lookup", () => {
  it("reads DNB titles, authors and ISBNs from catalogue records", () => {
    const xml = `<srw:recordData><oai_dc:dc><dc:title>Mörderfinder : Die Spur der Mädchen / Arno Strobel</dc:title>
      <dc:creator>Strobel, Arno</dc:creator><dc:identifier>978-3-596-70051-6</dc:identifier>
      <dc:identifier>https://d-nb.info/1234567890</dc:identifier></oai_dc:dc></srw:recordData>`;
    expect(parseDnbRecords(xml)[0]).toMatchObject({ title: "Mörderfinder : Die Spur der Mädchen",
      authors: ["Strobel, Arno"], isbn: "9783596700516", key: "https://d-nb.info/1234567890" });
  });
  it("matches German umlauts, transliterations and subtitle punctuation", () => {
    expect(bookTitleScore("Mörderfinder – Die Spur der Mädchen", "Moerderfinder: Die Spur der Maedchen")).toBe(1000);
    expect(bookTitleScore("Disney Villains 3: Die Einsame im Meer", "Disney Villains 3: Die Einsame im Meer")).toBe(1000);
    expect(bookTitleScore("Disney Villains 3", "Disney Villains 2")).toBe(0);
    expect(bookTitleScore("Disney Villains 3: Die Einsame im Meer", "Die Einsame im Meer")).toBeGreaterThan(0);
  });

  it("uses Google Books covers when Open Library misses a German edition", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => ({ ok: true, json: async () => url.includes("googleapis")
      ? { items: [{ id: "v1", volumeInfo: { title: "Disney Villains 3", subtitle: "Die Einsame im Meer",
          authors: ["Serena Valentino"], imageLinks: { thumbnail: "http://example.com/cover.jpg" } } }] }
      : { docs: [] } })));
    expect((await searchBooks("Disney Villains 3: Die Einsame im Meer"))[0]).toMatchObject({
      title: "Disney Villains 3: Die Einsame im Meer", cover: "https://example.com/cover.jpg",
    });
  });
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
