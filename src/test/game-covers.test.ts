import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/covers", () => ({ searchCovers: vi.fn() }));
vi.mock("@/lib/steam.functions", () => ({ searchSteamCovers: vi.fn() }));
vi.mock("@/lib/playstation.functions", () => ({ searchPlayStationCovers: vi.fn() }));

import { searchCovers } from "@/lib/covers";
import { searchSteamCovers } from "@/lib/steam.functions";
import { searchPlayStationCovers } from "@/lib/playstation.functions";
import { searchGameCovers } from "@/lib/game-covers";
import { titleMatchScore } from "@/lib/game-cover-matching";

beforeEach(() => vi.resetAllMocks());

describe("game cover sources", () => {
  it("uses a matching Wikipedia cover first", async () => {
    const wiki = [{ title: "The Elder Scrolls V: Skyrim", url: "https://example.com/wiki.jpg" }];
    vi.mocked(searchCovers).mockResolvedValue(wiki);
    expect(await searchGameCovers("Skyrim")).toEqual(wiki);
    expect(searchSteamCovers).not.toHaveBeenCalled();
  });

  it("falls back to Steam when Wikipedia has no matching title", async () => {
    const steam = [{ title: "Skyrim Special Edition", url: "https://example.com/steam.jpg" }];
    vi.mocked(searchCovers).mockResolvedValue([{ title: "Unrelated game", url: "https://example.com/no.jpg" }]);
    vi.mocked(searchSteamCovers).mockResolvedValue(steam);
    expect(await searchGameCovers("Skyrim")).toEqual(steam);
    expect(searchSteamCovers).toHaveBeenCalledWith({ data: "Skyrim" });
  });

  it("falls back after a Wikipedia error", async () => {
    vi.mocked(searchCovers).mockRejectedValue(new Error("offline"));
    vi.mocked(searchSteamCovers).mockResolvedValue([]);
    expect(await searchGameCovers("Skyrim")).toEqual([]);
    expect(searchSteamCovers).toHaveBeenCalledOnce();
  });

  it("uses PlayStation third for a matching platform", async () => {
    const ps = [{ title: "Astro Bot", url: "https://example.com/ps.jpg" }];
    vi.mocked(searchCovers).mockResolvedValue([]);
    vi.mocked(searchSteamCovers).mockResolvedValue([]);
    vi.mocked(searchPlayStationCovers).mockResolvedValue(ps);
    expect(await searchGameCovers("Astro Bot", "PlayStation 5")).toEqual(ps);
    expect(searchPlayStationCovers).toHaveBeenCalledWith({ data: { title: "Astro Bot", platform: "PlayStation 5" } });
  });

  it("does not query PlayStation for other platforms or before Steam succeeds", async () => {
    vi.mocked(searchCovers).mockResolvedValue([]);
    vi.mocked(searchSteamCovers).mockResolvedValue([{ title: "Game", url: "https://example.com/steam.jpg" }]);
    await searchGameCovers("Game", "PS5");
    vi.mocked(searchSteamCovers).mockResolvedValue([]);
    await searchGameCovers("Game", "PC");
    expect(searchPlayStationCovers).not.toHaveBeenCalled();
  });

  it("does not match fragments inside unrelated words", () => {
    expect(titleMatchScore("Doom", "Doomsday")).toBe(0);
    expect(titleMatchScore("Skyrim", "The Elder Scrolls V: Skyrim")).toBeGreaterThan(0);
  });
});
