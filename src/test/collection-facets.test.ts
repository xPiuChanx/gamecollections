import { describe, expect, it } from "vitest";
import { collectionFacets } from "../lib/collection-facets";
import { withCollection } from "../lib/collections";
import type { Game, GameStatus } from "../lib/games";

function book(author: string, status: GameStatus): Game {
  return {
    ...withCollection({ title: "Test", platform: author, status, format: "retail",
      service: null, tags: [], cover_url: null }, "books"),
    id: author + status, created_at: "",
  };
}

describe("collection facets", () => {
  it("counts authors within the selected status and statuses within the selected author", () => {
    const books = [book("Arno Strobel", "backlog"), book("Arno Strobel", "backlog"),
      book("Arno Strobel", "finished"), book("Andere", "backlog")];
    const facets = collectionFacets(books, { status: "backlog", platform: "Arno Strobel" }, "books");
    expect(facets.platform).toContainEqual({ value: "Arno Strobel", count: 2 });
    expect(facets.status).toContainEqual({ value: "finished", count: 1 });
  });

  it("keeps selected options available when another filter leaves no matches", () => {
    const facets = collectionFacets([book("A", "finished")], { status: "backlog", platform: "A" }, "books");
    expect(facets.platform).toContainEqual({ value: "A", count: 0 });
    expect(facets.status).toContainEqual({ value: "backlog", count: 0 });
  });
});
