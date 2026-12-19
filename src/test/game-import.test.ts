import { describe, expect, it } from "vitest";

import { planImport } from "@/lib/game-import";
import type { Game } from "@/lib/games";

describe("importing an Excel list", () => {
  it("reads name, disc/digital, store and console from columns 1 to 4", () => {
    const plan = planImport(
      [
        ["Hades", "digital", "Steam", "PC"],
        ["Zelda", "Disc", null, "Switch"],
      ],
      [],
    );
    expect(plan.skipped).toEqual([]);
    expect(plan.games).toEqual([
      { title: "Hades", platform: "PC", status: "backlog", format: "digital", service: "Steam", tags: [], cover_url: null },
      { title: "Zelda", platform: "Nintendo Switch", status: "backlog", format: "retail", service: null, tags: [], cover_url: null },
    ]);
  });

  it("ignores the store for a disc game", () => {
    const plan = planImport([["Halo", "disc", "Xbox Store", "Xbox One"]], []);
    expect(plan.games[0]?.service).toBeNull();
  });

  it("skips a heading row", () => {
    const plan = planImport(
      [
        ["Spielname", "Format", "Store", "Konsole"],
        ["Hades", "Digital", "Steam", "PC"],
      ],
      [],
    );
    expect(plan.games.map((g) => g.title)).toEqual(["Hades"]);
    expect(plan.skipped).toEqual([]);
  });

  it("skips games already in the collection, repeated rows and incomplete rows", () => {
    const existing = [{ title: "hades", platform: "PC" }] as Game[];
    const plan = planImport(
      [
        ["Hades", "digital", "Steam", "PC"],
        ["Hades", "disc", "", "PS5"],
        ["Hades", "disc", "", "PlayStation 5"],
        ["Ohne Konsole", "disc", "", ""],
        ["Komisch", "geliehen", "", "PC"],
      ],
      existing,
    );
    expect(plan.games.map((g) => `${g.title}/${g.platform}`)).toEqual(["Hades/PlayStation 5"]);
    expect(plan.skipped.map((s) => s.row)).toEqual([1, 3, 4, 5]);
  });
});
