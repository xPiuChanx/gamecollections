import { describe, expect, it } from "vitest";
import { parseSteamCsv, readCsvRecords } from "@/lib/steam-csv";
import { planImport } from "@/lib/game-import";

describe("Steam CSV import", () => {
  it("maps common export columns regardless of order", () => {
    const sheet = parseSteamCsv('\uFEFFApp ID,Name,Playtime (hours)\r\n570,Dota 2,12.5\r\n');
    expect(sheet.entries[0]).toMatchObject({ row: 2, missingPlatform: false, input: {
      title: "Dota 2", platform: "PC", format: "digital", service: "Steam", status: "backlog",
      cover_url: "https://cdn.cloudflare.steamstatic.com/steam/apps/570/library_600x900.jpg",
    }});
  });

  it("handles semicolons, escaped quotes and multiline cells", () => {
    expect(readCsvRecords('Name;App ID\n"A; B ""Edition""";12\n"Two\nLines";13'))
      .toEqual([["Name", "App ID"], ['A; B "Edition"', "12"], ["Two\nLines", "13"]]);
  });

  it("reports missing titles and rejects missing headings or unfinished quotes", () => {
    expect(parseSteamCsv("Name,App ID\n,123\nHades,\n").unreadable).toEqual([2]);
    expect(() => parseSteamCsv("Hours,App ID\n2,123")).toThrow();
    expect(() => readCsvRecords('Name\n"Hades')).toThrow();
  });

  it("uses the existing duplicate preview", () => {
    const sheet = parseSteamCsv("Name,App ID\nHades,1145360");
    const plan = planImport(sheet.entries, [{ title: "Hades", platform: "PC", format: "digital" }]);
    expect(plan.add).toHaveLength(0);
    expect(plan.skipped[0]?.reason).toBe("duplicate");
  });
});
