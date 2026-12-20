import { describe, expect, it } from "vitest";
import { collectionStats } from "@/lib/collection-stats";
import { withCollection, type CollectionType } from "@/lib/collections";
import type { Game, GameStatus } from "@/lib/games";

function entry(category: CollectionType, status: GameStatus, platform = "PC"): Game {
  return {
    ...withCollection({ title: "Test", platform, status, format: "retail", service: null, tags: [], cover_url: null }, category),
    id: category, created_at: "2026-01-01",
  };
}

describe("collection overview", () => {
  it("counts entries and statuses separately for each category", () => {
    const items = [entry("games", "finished"), entry("games", "playing"), entry("books", "playing"),
      entry("films", "playing"), entry("consoles", "finished", "Sony")];
    expect(collectionStats(items, "games")).toMatchObject({
      total: 2, played: 2, statuses: [
        { value: "backlog", label: "Ungespielt", count: 0 }, { value: "playing", label: "Läuft gerade", count: 1 },
        { value: "finished", label: "Durchgespielt", count: 1 }, { value: "dropped", label: "Abgebrochen", count: 0 },
      ],
    });
    expect(collectionStats(items, "books").statuses).toContainEqual({ value: "playing", label: "Am Lesen", count: 1 });
    expect(collectionStats(items, "films").statuses).toContainEqual({ value: "backlog", label: "Ungesehen", count: 1 });
    expect(collectionStats(items, "consoles")).toMatchObject({ total: 1, makers: 1, statuses: [] });
  });

  it("includes empty collections and counts manufacturers only once", () => {
    expect(collectionStats([], "books").total).toBe(0);
    expect(collectionStats([entry("consoles", "finished", "Sony"), entry("consoles", "finished", "sony")], "consoles").makers).toBe(1);
  });
});
