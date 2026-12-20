import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("IGDB lookup", () => {
  it("reports missing configuration without contacting IGDB", async () => {
    vi.stubEnv("IGDB_CLIENT_ID", "");
    vi.stubEnv("IGDB_CLIENT_SECRET", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { lookupIgdbCovers } = await import("@/lib/igdb.server");
    expect(await lookupIgdbCovers("Skyrim", "PC")).toEqual({ status: "unconfigured", hits: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the application token and returns matching covers", async () => {
    vi.stubEnv("IGDB_CLIENT_ID", "test-id");
    vi.stubEnv("IGDB_CLIENT_SECRET", "test-secret");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ access_token: "test-token", expires_in: 3600 }))
      .mockResolvedValueOnce(Response.json([
        { name: "Skyrim", cover: { image_id: "skyrim" }, platforms: [{ name: "PC" }] },
      ]));
    vi.stubGlobal("fetch", fetchMock);
    const { lookupIgdbCovers } = await import("@/lib/igdb.server");
    const result = await lookupIgdbCovers("Skyrim", "PC");
    expect(result.status).toBe("ok");
    expect(result.hits[0]?.url).toContain("/skyrim.jpg");
    expect(fetchMock.mock.calls[1]?.[1].headers.Authorization).toBe("Bearer test-token");
  });

  it("reports provider failures", async () => {
    vi.stubEnv("IGDB_CLIENT_ID", "test-id");
    vi.stubEnv("IGDB_CLIENT_SECRET", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const { lookupIgdbCovers } = await import("@/lib/igdb.server");
    expect(await lookupIgdbCovers("Skyrim", "PC")).toEqual({ status: "unavailable", hits: [] });
  });
});
