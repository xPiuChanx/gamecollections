import { afterEach, describe, expect, it, vi } from "vitest";
import { lookupSteamCovers, rankSteamItems } from "@/lib/steam.server";

afterEach(() => vi.unstubAllGlobals());

describe("Steam cover lookup", () => {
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
