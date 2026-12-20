import { describe, expect, it } from "vitest";

import { rankCoverHits } from "@/lib/covers";
import { filterGames, normalizeGameInput, toggleFilterValue, type Game } from "@/lib/games";

const base: Game = {
  id: "1",
  created_at: "2026-01-01T00:00:00Z",
  title: "Hades",
  platform: "PC",
  status: "finished",
  format: "digital",
  service: "Steam",
  tags: ["Koop"],
  cover_url: null,
};

describe("game format rule", () => {
  it("keeps the service for a digital game", () => {
    expect(normalizeGameInput({ ...base, service: " Steam " }).service).toBe("Steam");
  });

  it("drops the service for a retail game", () => {
    expect(normalizeGameInput({ ...base, format: "retail" }).service).toBeNull();
  });
});

describe("cover search ranking", () => {
  it("puts the page whose title matches the game first", () => {
    const hits = rankCoverHits("The Legend of Zelda: Tears of the Kingdom", [
      { title: "The Legend of Zelda: Ocarina of Time (2026 video game)", url: "https://a/1.jpg" },
      { title: "The Legend of Zelda: Tears of the Kingdom", url: "https://a/2.jpg" },
    ]);
    expect(hits[0]?.url).toBe("https://a/2.jpg");
  });

  it("matches a title with a (video game) suffix", () => {
    const hits = rankCoverHits("hades", [
      { title: "Hades II", url: "https://a/1.jpg" },
      { title: "Hades (video game)", url: "https://a/2.jpg" },
    ]);
    expect(hits[0]?.url).toBe("https://a/2.jpg");
  });
});

describe("filtering the collection", () => {
  const games: Game[] = [
    base,
    { ...base, id: "2", title: "Zelda", platform: "Nintendo Switch", format: "retail", service: null, status: "backlog", tags: [] },
    { ...base, id: "3", title: "Halo", platform: "PC", service: "Game Pass", status: "playing", tags: ["Koop", "Favorit"] },
  ];

  it("combines platform, format, service and own category", () => {
    expect(filterGames(games, { platform: "PC" }).map((g) => g.id)).toEqual(["1", "3"]);
    expect(filterGames(games, { format: "retail" }).map((g) => g.id)).toEqual(["2"]);
    expect(filterGames(games, { platform: "PC", service: "Game Pass" }).map((g) => g.id)).toEqual(["3"]);
    expect(filterGames(games, { tag: "Favorit" }).map((g) => g.id)).toEqual(["3"]);
    expect(filterGames(games, { status: "backlog", q: "zel" }).map((g) => g.id)).toEqual(["2"]);
  });

  it("matches any selection within a filter and all filter groups", () => {
    expect(filterGames(games, { platform: ["PC", "Nintendo Switch"], status: ["finished", "playing"] })
      .map((g) => g.id)).toEqual(["1", "3"]);
    expect(filterGames(games, { tag: ["Favorit", "Unbekannt"], service: ["Steam", "Game Pass"] })
      .map((g) => g.id)).toEqual(["3"]);
    expect(filterGames(games, { platform: [], tag: [] })).toHaveLength(3);
  });

  it("toggles selections and accepts existing single-value links", () => {
    expect(toggleFilterValue(undefined, "PC")).toEqual(["PC"]);
    expect(toggleFilterValue("PC", "PlayStation 5")).toEqual(["PC", "PlayStation 5"]);
    expect(toggleFilterValue(["PC", "PlayStation 5"], "PC")).toEqual(["PlayStation 5"]);
    expect(toggleFilterValue(["PC"], "PC")).toEqual([]);
  });
});
