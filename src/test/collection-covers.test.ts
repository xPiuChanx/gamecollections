import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/covers", () => ({ searchCoversFor: vi.fn() }));
vi.mock("@/lib/collection-lookup", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/collection-lookup")>(), searchBooks: vi.fn(), searchFilms: vi.fn(),
}));

import { searchCoversFor } from "@/lib/covers";
import { searchBooks, searchFilms } from "@/lib/collection-lookup";
import { searchBookCovers, searchFilmCovers } from "@/lib/collection-covers";

beforeEach(() => vi.resetAllMocks());

describe("book and film cover sources", () => {
  it("prefers a matching Wikipedia book cover", async () => {
    const wiki = [{ title: "Dune (novel)", url: "https://example.com/wiki.jpg" }];
    vi.mocked(searchCoversFor).mockResolvedValue(wiki);
    expect(await searchBookCovers("Dune")).toEqual(wiki);
    expect(searchBooks).not.toHaveBeenCalled();
  });

  it("uses Open Library when Wikipedia only has a film", async () => {
    vi.mocked(searchCoversFor).mockResolvedValue([{ title: "Dune (1984 film)", url: "https://example.com/film.jpg" }]);
    vi.mocked(searchBooks).mockResolvedValue([{
      key: "/works/OL1W", title: "Dune", authors: ["Frank Herbert"], cover: "https://example.com/book.jpg",
    }]);
    expect(await searchBookCovers("Dune")).toEqual([{ title: "Dune", url: "https://example.com/book.jpg" }]);
  });

  it("uses Wikidata for films when Wikipedia fails", async () => {
    vi.mocked(searchCoversFor).mockRejectedValue(new Error("offline"));
    vi.mocked(searchFilms).mockResolvedValue([{
      key: "Q1", title: "Dune", directors: ["Denis Villeneuve"], cover: "https://example.com/poster.jpg",
    }]);
    expect(await searchFilmCovers("Dune")).toEqual([{ title: "Dune", url: "https://example.com/poster.jpg" }]);
  });

  it("does not return an unrelated catalogue cover", async () => {
    vi.mocked(searchCoversFor).mockResolvedValue([]);
    vi.mocked(searchBooks).mockResolvedValue([{
      key: "/works/OL2W", title: "Unrelated", authors: [], cover: "https://example.com/other.jpg",
    }]);
    expect(await searchBookCovers("Dune")).toEqual([]);
  });
});
