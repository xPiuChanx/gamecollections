import { describe, expect, it } from "vitest";

import { filterGames, normalizeGameInput, type Game } from "@/lib/games";

const base: Game = {
  id: "1",
  created_at: "2026-01-01T00:00:00Z",
  title: "Hades",
  platform: "PC",
  genre: "Action",
  status: "finished",
  format: "digital",
  service: "Steam",
  tags: ["Koop"],
};

describe("game format rule", () => {
  it("keeps the service for a digital game", () => {
    expect(normalizeGameInput({ ...base, service: " Steam " }).service).toBe("Steam");
  });

  it("drops the service for a retail game", () => {
    expect(normalizeGameInput({ ...base, format: "retail" }).service).toBeNull();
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
});
