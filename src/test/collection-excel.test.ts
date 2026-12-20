import { describe, expect, it } from "vitest";
import { readSheet } from "read-excel-file/node";
import { createGameBackup } from "@/lib/game-backup";
import { parseCollectionImportRows } from "@/lib/collection-excel";
import { collectionOf, filmYear, visibleTags, withCollection, withFilmYear, type CollectionType } from "@/lib/collections";
import { matchingFilmYear } from "@/lib/collection-lookup";
import type { Game } from "@/lib/games";

function item(collection: CollectionType, title: string, platform: string): Game {
  return {
    ...withCollection({
      title, platform, status: "finished", format: "retail", service: null,
      tags: ["Favorit"], cover_url: "https://example.com/cover.jpg",
    }, collection),
    id: collection, created_at: "2026-01-01T00:00:00Z",
  };
}

const items = [
  item("games", "Hades", "PlayStation 5"),
  item("consoles", "Switch", "Nintendo"),
  item("books", "Dune", "Frank Herbert"),
  item("films", "Dune", "Denis Villeneuve"),
];

describe("category Excel files", () => {
  it("preserves film years in backups without displaying them as categories", async () => {
    const film = { ...items[3]!, ...withFilmYear(items[3]!, "2021") };
    const data = await readSheet(Buffer.from(createGameBackup([film], "films")));
    const restored = parseCollectionImportRows(data, "films").entries[0]!.input;
    expect(filmYear(restored.tags)).toBe("2021");
    expect(visibleTags(restored.tags)).toEqual(["Favorit"]);
  });

  it("only fills an unambiguous matching film year", () => {
    const hits = [
      { key: "1", title: "Dune", directors: ["Denis Villeneuve"], year: 2021 },
      { key: "2", title: "Dune", directors: ["David Lynch"], year: 1984 },
    ];
    expect(matchingFilmYear("Dune", "Denis Villeneuve", hits)).toBe("2021");
    expect(matchingFilmYear("Dune", "Unbekannt", hits)).toBe("");
    expect(matchingFilmYear("Dune", "Anderer Regisseur", hits)).toBe("");
  });
  it.each(["games", "consoles", "books", "films"] as const)("exports and restores only %s", async (category) => {
    const data = await readSheet(Buffer.from(createGameBackup(items, category)));
    expect(data[0]).not.toContain("ID");
    expect(data[0]).not.toContain("Erstellt am");
    const parsed = parseCollectionImportRows(data, category);
    expect(parsed.entries).toHaveLength(1);
    const restored = parsed.entries[0]!.input;
    const original = items.find((entry) => collectionOf(entry.tags) === category)!;
    expect(restored).toMatchObject({
      title: original.title, platform: original.platform, status: original.status,
      format: original.format, tags: original.tags, cover_url: original.cover_url,
    });
    expect(collectionOf(restored.tags)).toBe(category);
  });

  it("reads named columns in a different order", () => {
    const parsed = parseCollectionImportRows([
      ["Autor", "Cover-URL", "Titel", "Status", "Format", "Eigene Kategorien"],
      ["Frank Herbert", "https://example.com/dune.jpg", "Dune", "Am Lesen", "Digital", "Sci-Fi"],
    ], "books");
    expect(parsed.entries[0]?.input).toMatchObject({
      title: "Dune", platform: "Frank Herbert", status: "playing", format: "digital", cover_url: "https://example.com/dune.jpg",
    });
  });

  it("preserves console backup fields even for an older digital entry", async () => {
    const console = { ...items[1]!, status: "playing" as const, format: "digital" as const, service: "Store" };
    const data = await readSheet(Buffer.from(createGameBackup([console], "consoles")));
    const restored = parseCollectionImportRows(data, "consoles").entries[0]?.input;
    expect(restored).toMatchObject({ status: "playing", format: "digital", service: "Store" });
  });

  it("recognizes Konsole as the title column for console sheets", () => {
    const parsed = parseCollectionImportRows([["Konsole", "Hersteller"], ["Switch", "Nintendo"]], "consoles");
    expect(parsed.entries[0]?.input).toMatchObject({ title: "Switch", platform: "Nintendo" });
  });

  it("only imports the selected category from a legacy combined backup", () => {
    const parsed = parseCollectionImportRows([
      ["Spielname", "Format", "Store", "Konsole", "Status", "Kategorien", "Cover-URL", "ID", "Erstellt am", "Sammlung"],
      ["Dune", "Physisch", "", "Frank Herbert", "Gelesen", "", "", "", "", "Bücher"],
      ["Hades", "Disc", "", "PS5", "Durchgespielt", "", "", "", "", "Videospiele"],
    ], "books");
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]?.input.title).toBe("Dune");
    expect(parsed.otherCollections).toEqual([3]);
  });

  it("keeps the original headerless game import format", () => {
    const parsed = parseCollectionImportRows([["Hades", "Digital", "Steam", "PS5"]], "games");
    expect(parsed.entries[0]?.input).toMatchObject({ title: "Hades", platform: "PlayStation 5", service: "Steam" });
  });
});
