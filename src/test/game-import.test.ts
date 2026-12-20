import { describe, expect, it } from "vitest";

import { canonicalPlatform, parseImportRows, planImport } from "@/lib/game-import";

const row = (title: string, format = "Disc", store = "", platform = "PS5") => [
  title,
  format,
  store,
  platform,
];

describe("reading the spreadsheet columns", () => {
  it("maps name, disc/digital, store and console", () => {
    const { entries } = parseImportRows([
      ["Spielname", "Disc/Digital", "Store", "Konsole"],
      row("Hades", "Digital", "Steam", "PC"),
      row("Zelda", "Disc", "", "Switch"),
    ]);
    expect(entries.map((e) => e.input)).toMatchObject([
      { title: "Hades", format: "digital", service: "Steam", platform: "PC", status: "backlog" },
      { title: "Zelda", format: "retail", service: null, platform: "Nintendo Switch" },
    ]);
  });

  it("keeps the first row when it is a game, not a heading", () => {
    expect(parseImportRows([row("Hades")]).entries).toHaveLength(1);
  });

  it("ignores a store on a disc game", () => {
    const { entries } = parseImportRows([row("Halo", "disc", "Xbox Store", "Xbox One")]);
    expect(entries[0]?.input.service).toBeNull();
  });

  it("skips empty rows and reports rows without a name", () => {
    const parsed = parseImportRows([
      row("Hades"),
      [null, null, null, null],
      ["", "Disc", "", "PS5"],
    ]);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.unreadable).toEqual([3]);
  });

  it("understands short console names", () => {
    expect(canonicalPlatform("ps5")).toBe("PlayStation 5");
    expect(canonicalPlatform("Xbox Series X")).toBe("Xbox Series X|S");
    expect(canonicalPlatform("Atari 2600")).toBe("Atari 2600");
  });
});

describe("matching the spreadsheet against the collection", () => {
  const owned = { title: "Hades", platform: "PlayStation 5", format: "retail" as const };

  it("imports a game listed twice as two games", () => {
    const { entries } = parseImportRows([row("Hades"), row("Hades")]);
    expect(planImport(entries, []).add).toHaveLength(2);
  });

  it("imports nothing when the game is listed twice and owned twice", () => {
    const { entries } = parseImportRows([row("Hades"), row("Hades")]);
    const plan = planImport(entries, [owned, owned]);
    expect(plan.add).toHaveLength(0);
    expect(plan.skipped.map((s) => s.reason)).toEqual(["duplicate", "duplicate"]);
  });

  it("imports one more when listed three times and owned twice", () => {
    const { entries } = parseImportRows([row("Hades"), row("hades "), row("Hades")]);
    const plan = planImport(entries, [owned, owned]);
    expect(plan.add).toHaveLength(1);
    expect(plan.skipped).toHaveLength(2);
  });

  it("treats another console or format as a different game", () => {
    const { entries } = parseImportRows([
      row("Hades", "Disc", "", "Switch"),
      row("Hades", "Digital", "PlayStation Store", "PS5"),
    ]);
    expect(planImport(entries, [owned]).add).toHaveLength(2);
  });

  it("holds back a row without a console", () => {
    const { entries } = parseImportRows([row("Hades", "Disc", "", "")]);
    const plan = planImport(entries, []);
    expect(plan.add).toHaveLength(0);
    expect(plan.skipped[0]?.reason).toBe("no-platform");
  });
});
