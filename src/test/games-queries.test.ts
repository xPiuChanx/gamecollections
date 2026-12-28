import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { from, pages, ranges, selections } = vi.hoisted(() => ({
  from: vi.fn(),
  pages: [] as { data: unknown[]; error: unknown; count: number | null }[],
  ranges: [] as number[][],
  selections: [] as unknown[],
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
import { gamesQueryOptions } from "@/lib/games-queries";

beforeEach(() => {
  pages.length = 0;
  ranges.length = 0;
  selections.length = 0;
  from.mockReset();
  from.mockImplementation(() => {
    const builder = {
      select: (_fields: string, options: unknown) => { selections.push(options); return builder; },
      order: () => builder,
      range: (start: number, end: number) => { ranges.push([start, end]); return builder; },
      abortSignal: () => Promise.resolve(pages.shift()),
    };
    return builder;
  });
});
const row = (id: string) => ({ id, title: id, platform: "PC", status: "backlog", format: "digital", tags: [], service: null, cover_url: null, created_at: "2026-01-01" });

describe("loading the whole collection efficiently", () => {
  it("reads through a lower server cap without requesting an extra empty page", async () => {
    pages.push(
      { data: [row("1"), row("2")], error: null, count: 3 },
      { data: [row("3")], error: null, count: null },
    );
    const client = new QueryClient();
    const data = await client.fetchQuery(gamesQueryOptions);
    expect(data.map((game) => game.id)).toEqual(["1", "2", "3"]);
    expect(ranges).toEqual([[0, 999], [2, 1001]]);
    expect(selections).toEqual([{ count: "exact" }, {}]);
    client.clear();
  });
  it("reuses freshly loaded data instead of reading the collection twice", async () => {
    pages.push({ data: [row("1")], error: null, count: 1 });
    const client = new QueryClient();
    await client.ensureQueryData(gamesQueryOptions);
    await client.fetchQuery(gamesQueryOptions);
    expect(from).toHaveBeenCalledTimes(1);
    client.clear();
  });
  it("reloads after a change invalidates the collection", async () => {
    pages.push(
      { data: [row("1")], error: null, count: 1 },
      { data: [row("1"), row("2")], error: null, count: 2 },
    );
    const client = new QueryClient();
    await client.fetchQuery(gamesQueryOptions);
    await client.invalidateQueries({ queryKey: ["games"] });
    expect(await client.fetchQuery(gamesQueryOptions)).toHaveLength(2);
    expect(from).toHaveBeenCalledTimes(2);
    client.clear();
  });
});
