import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Game, GameFormat, GameStatus } from "./games";

const PAGE = 1000;

/** The signed-in user's whole collection; row-level rules limit it to their own games. */
export const gamesQueryOptions = queryOptions({
  queryKey: ["games"],
  queryFn: async (): Promise<Game[]> => {
    const games: Game[] = [];
    for (;;) {
      const { data, error } = await supabase
        .from("games")
        .select("id, title, platform, status, format, service, tags, cover_url, created_at")
        .order("created_at", { ascending: false })
        .order("id")
        .range(games.length, games.length + PAGE - 1);
      if (error) throw error;
      for (const row of data) {
        games.push({
          ...row,
          status: row.status as GameStatus,
          format: row.format as GameFormat,
        });
      }
      // A short page can come from a lower server cap, so only an empty page ends the read.
      if (data.length === 0) return games;
    }
  },
});
