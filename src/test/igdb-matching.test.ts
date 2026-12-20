import { describe, expect, it } from "vitest";
import { rankIgdbGames } from "@/lib/igdb-matching";

describe("IGDB cover matching", () => {
  it("prefers an exact title and matching platform", () => {
    const hits = rankIgdbGames("Skyrim", "PlayStation 4", [
      { name: "The Elder Scrolls V: Skyrim", cover: { image_id: "other" } },
      { name: "Skyrim", cover: { image_id: "pc" }, platforms: [{ name: "PC" }] },
      { name: "Skyrim", cover: { image_id: "ps4" }, platforms: [{ abbreviation: "PS4" }] },
    ]);
    expect(hits[0]?.url).toContain("/ps4.jpg");
  });

  it("accepts alternate names and ignores unrelated games without covers", () => {
    const hits = rankIgdbGames("Skyrim", "PC", [
      { name: "The Elder Scrolls V", alternative_names: [{ name: "Skyrim" }], cover: { image_id: "skyrim" } },
      { name: "Skyrim Special Edition" },
      { name: "Another Game", cover: { image_id: "other" } },
    ]);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.url).toContain("/skyrim.jpg");
  });

  it("recognizes Nintendo platform names", () => {
    const hits = rankIgdbGames("Mario", "SNES", [
      { name: "Mario", cover: { image_id: "first" } },
      { name: "Mario", cover: { image_id: "snes" }, platforms: [{ name: "Super Nintendo Entertainment System" }] },
    ]);
    expect(hits[0]?.url).toContain("/snes.jpg");
  });
});
