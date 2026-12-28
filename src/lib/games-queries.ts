import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Game, GameFormat, GameStatus } from "./games";

const PAGE = 1000;

/** The signed-in user's whole collection; row-level rules limit it to their own games. */
export const gamesQueryOptions = queryOptions({
  queryKey: ["games"],
  staleTime: 60_000,
  queryFn: async ({ signal }): Promise<Game[]> => {
    const games: Game[] = [];
    let total: number | null = null;
    for (;;) {
      const { data, error, count } = await supabase
        .from("games")
        .select(
          "id, title, platform, status, format, service, tags, cover_url, created_at",
          games.length === 0 ? { count: "exact" } : {},
        )
        .order("created_at", { ascending: false })
        .order("id")
        .range(games.length, games.length + PAGE - 1)
        .abortSignal(signal);
      if (error) throw error;
      if (total === null && count !== null) total = count;
      for (const row of data) {
        games.push({
          ...row,
          status: row.status as GameStatus,
          format: row.format as GameFormat,
        });
      }
      // Respect lower server caps, but avoid an extra empty request when the count is known.
      if (data.length === 0 || (total !== null && games.length >= total)) return games;
    }
  },
});
