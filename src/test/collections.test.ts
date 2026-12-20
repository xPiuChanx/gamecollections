import { describe, expect, it } from "vitest";
import { collectionOf, collectionStatusLabel, visibleTags, withCollection } from "@/lib/collections";
import { parseImportRows, planImport } from "@/lib/game-import";
import type { GameInput } from "@/lib/games";

const item: GameInput = {
  title: "Dune", platform: "Frank Herbert", format: "retail", status: "finished",
  service: null, tags: ["Science-Fiction"], cover_url: null,
};

describe("collections", () => {
  it("keeps existing games in videogames and hides category markers", () => {
    expect(collectionOf(item.tags)).toBe("games");
    const book = withCollection(item, "books");
    expect(collectionOf(book.tags)).toBe("books");
    expect(visibleTags(book.tags)).toEqual(item.tags);
    expect(collectionStatusLabel(book.status, "books")).toBe("Gelesen");
  });

  it("does not match a book against a game with the same title", () => {
    const { entries } = parseImportRows([
      ["Spielname", "Format", "Store", "Konsole", "Status", "Kategorien", "Cover-URL", "ID", "Erstellt am", "Sammlung"],
      ["Dune", "Disc", "", "Frank Herbert", "Gelesen", "Science-Fiction", "", "", "", "Bücher"],
    ]);
    expect(collectionOf(entries[0]!.input.tags)).toBe("books");
    expect(entries[0]!.input.status).toBe("finished");
    expect(planImport(entries, [item]).add).toHaveLength(1);
    expect(planImport(entries, [withCollection(item, "books")]).add).toHaveLength(0);
  });
});
