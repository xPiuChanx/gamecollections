import { afterEach, describe, expect, it, vi } from "vitest";
import { lookupSteamCovers, rankSteamItems, resolveSteamCover } from "@/lib/steam.server";
import { coverCandidates } from "@/lib/steam-cover-urls";

afterEach(() => vi.unstubAllGlobals());

describe("Steam cover lookup", () => {
  it("falls back to landscape artwork when the portrait is missing", async () => {
    const portrait = "https://cdn.cloudflare.steamstatic.com/steam/apps/123/library_600x900.jpg";
    const header = "https://cdn.cloudflare.steamstatic.com/steam/apps/123/header.jpg";
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { headers: { "content-type": "image/jpeg" } })));
    expect(await resolveSteamCover(portrait)).toBe(header);
    expect(coverCandidates("https://example.com/cover.jpg")).toEqual(["https://example.com/cover.jpg"]);
  });

  it("keeps trying other Steam sizes if the header is missing", async () => {
    const portrait = "https://cdn.cloudflare.steamstatic.com/steam/apps/123/library_600x900.jpg";
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValueOnce(new Response(null, { headers: { "content-type": "image/jpeg" } })));
    expect(await resolveSteamCover(portrait)).toContain("/capsule_616x353.jpg");
  });
  it("prefers exact names and ignores unrelated results", () => {
    const ranked = rankSteamItems("Skyrim", [
      { id: 1, name: "Skyrim Special Edition" },
      { id: 2, name: "Skyrim" },
      { id: 3, name: "Unrelated" },
    ]);
    expect(ranked.map((item) => item.id)).toEqual([2, 1]);
  });

  it("uses the portrait when available and the store thumbnail otherwise", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ items: [
        { id: 1, name: "Skyrim", tiny_image: "https://example.com/wide.jpg" },
        { id: 2, name: "Skyrim Edition", tiny_image: "https://example.com/other.jpg" },
      ] }))
      .mockResolvedValueOnce(new Response(null, { headers: { "content-type": "image/jpeg" } }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    const hits = await lookupSteamCovers("Skyrim");
    expect(hits[0]?.url).toContain("/1/library_600x900.jpg");
    expect(hits[1]?.url).toBe("https://example.com/other.jpg");
  });

  it("returns no covers when Steam is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await lookupSteamCovers("Skyrim")).toEqual([]);
  });
});
