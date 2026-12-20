import { describe, expect, it } from "vitest";
import { bookIsbns, collectionOf, visibleTags } from "../lib/collections";
import { parseReadoLibrary } from "../lib/reado-import";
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
