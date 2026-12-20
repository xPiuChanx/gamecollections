import { afterEach, describe, expect, it, vi } from "vitest";
import { playstationPlatform } from "@/lib/playstation-covers";
import { lookupPlayStationCovers, rankPlayStationCovers } from "@/lib/playstation.server";

afterEach(() => vi.unstubAllGlobals());

describe("PlayStation Store covers", () => {
  it("recognizes platform names", () => {
    expect(playstationPlatform("PlayStation 5")).toBe("ps5");
    expect(playstationPlatform("PS4™")).toBe("ps4");
    expect(playstationPlatform("PS Vita")).toBe("psvita");
    expect(playstationPlatform("Xbox Series X")).toBeNull();
  });

  it("selects the matching game and platform, excluding add-ons", () => {
    const hits = rankPlayStationCovers("Astro Bot", "PlayStation 5", [
      { name: "Astro Bot", top_category: "add_on", playable_platform: ["PS5"], images: [{ type: 10, url: "https://example.com/dlc" }] },
      { name: "Astro Bot", top_category: "downloadable_game", playable_platform: ["PS4"], images: [{ type: 10, url: "https://example.com/ps4" }] },
      { name: "Astro Bot™", top_category: "downloadable_game", playable_platform: ["PS5"], images: [{ type: 10, url: "https://example.com/ps5" }] },
    ]);
    expect(hits).toEqual([{ title: "Astro Bot", url: "https://example.com/ps5" }]);
  });

  it("handles store failures without interrupting the search", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await lookupPlayStationCovers("Astro Bot", "PS5")).toEqual([]);
  });
});
