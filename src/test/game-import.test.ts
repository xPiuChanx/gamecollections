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

describe("matching titles by their words", () => {
  const skyrim = { title: "SKYRIM", platform: "PlayStation 5", format: "retail" as const };

  it("treats a longer title containing the owned title as the same game", () => {
    const { entries } = parseImportRows([row("The Elder Scrolls V - Skyrim")]);
    const plan = planImport(entries, [skyrim]);
    expect(plan.add).toHaveLength(0);
    expect(plan.skipped[0]).toMatchObject({ reason: "similar", match: "SKYRIM" });
  });

  it("also matches when the owned title is the longer one", () => {
    const { entries } = parseImportRows([row("Skyrim")]);
    const owned = { ...skyrim, title: "The Elder Scrolls V: Skyrim" };
    expect(planImport(entries, [owned]).add).toHaveLength(0);
  });

  it("still counts copies: listed twice, owned once, one is added", () => {
    const { entries } = parseImportRows([
      row("The Elder Scrolls V - Skyrim"),
      row("The Elder Scrolls V - Skyrim"),
    ]);
    const plan = planImport(entries, [skyrim]);
    expect(plan.add).toHaveLength(1);
    expect(plan.skipped).toHaveLength(1);
  });

  it("lets the equal title claim the owned copy before a similar one", () => {
    const { entries } = parseImportRows([row("Hades II"), row("Hades")]);
    const plan = planImport(entries, [{ ...skyrim, title: "Hades" }]);
    expect(plan.add.map((e) => e.input.title)).toEqual(["Hades II"]);
    expect(plan.skipped[0]?.reason).toBe("duplicate");
  });

  it("does not match titles that only share some words", () => {
    const { entries } = parseImportRows([row("FIFA 23"), row("Skyrim", "Disc", "", "Switch")]);
    const plan = planImport(entries, [skyrim, { ...skyrim, title: "FIFA 22" }]);
    expect(plan.add).toHaveLength(2);
  });
});
