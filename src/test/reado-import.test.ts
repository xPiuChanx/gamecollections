import { describe, expect, it } from "vitest";
import { bookIsbns, collectionOf, visibleTags } from "../lib/collections";
import { parseReadoLibrary, readoCoverUrl } from "../lib/reado-import";
import type { Game } from "../lib/games";

const sample = {
  library: {
    tags: [{ id: "tag1", name: "Fantasy" }],
    books: [
      { title: "Ein Buch", authors: ["Autor"], status: "completed", format: "hardcover",
        identifiers: [{ kind: "isbn", value: "9780306406157" }], tagAssignments: { tag1: 123 },
        coverUrl: "https://example.com/cover.jpg" },
      { title: "Wunschbuch", authors: ["Andere"], status: "wishlist", format: "ebook" },
      { title: "Noch eins", authors: [], status: "reading", format: "softcover" },
      { title: "", status: "stack" },
    ],
  },
};

describe("READO import", () => {
  it("uses the cover URL supplied by READO, including nested image URLs", () => {
    expect(readoCoverUrl({ coverUrl: "https://example.com/book.jpg" })).toBe("https://example.com/book.jpg");
    expect(readoCoverUrl({ cover: { url: "https://example.com/edition.jpg" } })).toBe("https://example.com/edition.jpg");
    expect(readoCoverUrl({ coverUrl: "file:///cover.jpg" })).toBeNull();
  });

  it("offers the READO cover for an existing book matched by ISBN", () => {
    const input = parseReadoLibrary(sample, []).books[0]!.input;
    const existing = [{ ...input, id: "1", created_at: "", cover_url: "https://example.com/old.jpg" }] satisfies Game[];
    const result = parseReadoLibrary(sample, existing);
    expect(result.coverUpdates).toEqual([{ id: "1", title: "Ein Buch", cover_url: "https://example.com/cover.jpg" }]);
    expect(result.books.map((book) => book.input.title)).not.toContain("Ein Buch");
  });

  it("does not replace covers when a title and author match is ambiguous", () => {
    const input = parseReadoLibrary(sample, []).books[0]!.input;
    const existing = ["1", "2"].map((id) => ({ ...input, tags: [], id, created_at: "", cover_url: null }));
    const source = { library: { books: [{ title: "Ein Buch", authors: ["Autor"], coverUrl: "https://example.com/book.jpg" }] } };
    expect(parseReadoLibrary(source, existing).coverUpdates).toEqual([]);
  });
  it("maps library fields and leaves unrelated account data out", () => {
    const result = parseReadoLibrary(sample, []);
    expect(result.missingTitles).toBe(1);
    expect(result.books).toHaveLength(3);
    const first = result.books[0]!.input;
    expect(collectionOf(first.tags)).toBe("books");
    expect(first).toMatchObject({ title: "Ein Buch", platform: "Autor", status: "finished", format: "retail",
      cover_url: "https://example.com/cover.jpg" });
    expect(bookIsbns(first.tags)).toEqual(["9780306406157"]);
    expect(visibleTags(first.tags)).toEqual(["Fantasy"]);
    expect(result.books[1]!.input).toMatchObject({ status: "backlog", format: "digital", tags: expect.arrayContaining(["Wunschliste"]) });
    expect(result.books[2]!.input.status).toBe("playing");
  });

  it("skips existing ISBNs and repeated title and author pairs", () => {
    const existing = [{ ...parseReadoLibrary(sample, []).books[0]!.input,
      id: "1", created_at: "" }] satisfies Game[];
    expect(parseReadoLibrary(sample, existing)).toMatchObject({ duplicates: 1 });
    expect(parseReadoLibrary({ library: { books: [
      { title: "Test", authors: ["A"] }, { title: "Test", authors: ["A"] },
      { title: "Test", authors: ["B"] },
    ] } }, [])).toMatchObject({ duplicates: 1 });
  });

  it("rejects files without a library", () => {
    expect(() => parseReadoLibrary({ profile: {} }, [])).toThrow("Keine READO");
  });
});
