import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, from, getUser, update, upsert, eq } = vi.hoisted(() => ({
  rpc: vi.fn(), from: vi.fn(), getUser: vi.fn(), update: vi.fn(), upsert: vi.fn(), eq: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, from, auth: { getUser } } }));
import { changeCollectionShare, createShareToken, sharedCollectionQuery } from "@/lib/collection-sharing";

const token = "a".repeat(64);
const row = (id: string) => ({ id, title: "Skyrim", platform: "PC", status: "backlog", format: "digital", service: "Steam", tags: [], cover_url: null, created_at: "2026-01-01" });
beforeEach(() => {
  vi.resetAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: "owner" } }, error: null });
  from.mockReturnValue({ update, upsert });
  update.mockReturnValue({ eq }); eq.mockResolvedValue({ error: null }); upsert.mockResolvedValue({ error: null });
});
async function read(link = token) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  try { return await client.fetchQuery(sharedCollectionQuery(link)); } finally { client.clear(); }
}
function page(data: unknown, error: unknown = null) { return { abortSignal: () => Promise.resolve({ data, error }) }; }

describe("read-only collection sharing", () => {
  it("generates a different unguessable link when renewed", async () => {
    const first = createShareToken(); const next = createShareToken();
    expect(first).toMatch(/^[0-9a-f]{64}$/); expect(next).not.toBe(first);
    await changeCollectionShare("renew");
    expect(upsert).toHaveBeenCalledWith({ user_id: "owner", enabled: true, token: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(update).not.toHaveBeenCalled();
  });
  it("disables only the owner's link without generating a new one", async () => {
    await changeCollectionShare("disable");
    expect(update).toHaveBeenCalledWith({ enabled: false }); expect(eq).toHaveBeenCalledWith("user_id", "owner"); expect(upsert).not.toHaveBeenCalled();
  });
  it("does not allow visitors to manage sharing", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(changeCollectionShare("renew")).rejects.toThrow("Bitte melde dich an."); expect(from).not.toHaveBeenCalled();
  });
  it("reads every page only via the link-checked read-only function", async () => {
    rpc.mockReturnValueOnce(page({ available: true, total: 3, items: [row("1"), row("2")] }))
      .mockReturnValueOnce(page({ available: true, total: 3, items: [row("3")] }));
    expect((await read()).items.map((item) => item.id)).toEqual(["1", "2", "3"]);
    expect(rpc).toHaveBeenNthCalledWith(2, "read_shared_collection", { p_token: token, p_offset: 2, p_limit: 1000 });
    expect(from).not.toHaveBeenCalled(); expect(upsert).not.toHaveBeenCalled(); expect(update).not.toHaveBeenCalled();
  });
  it("shows no rows for a disabled or replaced link", async () => {
    rpc.mockReturnValue(page({ available: false, total: 0, items: [] }));
    expect(await read()).toEqual({ available: false, items: [] });
  });
  it("discards earlier pages if the link is revoked while loading", async () => {
    rpc.mockReturnValueOnce(page({ available: true, total: 2, items: [row("1")] }))
      .mockReturnValueOnce(page({ available: false, total: 0, items: [] }));
    expect(await read()).toEqual({ available: false, items: [] });
  });
  it("rejects malformed links without querying private data", async () => {
    expect(await read("invalid")).toEqual({ available: false, items: [] }); expect(rpc).not.toHaveBeenCalled(); expect(from).not.toHaveBeenCalled();
  });
  it("never falls back to private collection reads after a network error", async () => {
    rpc.mockReturnValue(page(null, new Error("offline")));
    await expect(read()).rejects.toThrow("offline"); expect(from).not.toHaveBeenCalled();
  });
});