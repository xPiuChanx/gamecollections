import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export function createShareToken(): string {
  return (crypto.randomUUID() + crypto.randomUUID()).replaceAll("-", "");
}

export const shareSettingsQuery = queryOptions({
  queryKey: ["collection-sharing"],
  staleTime: 0,
  queryFn: async () => {
    const { data, error } = await supabase.from("collection_shares").select("token, enabled").maybeSingle();
    if (error) throw error;
    return data;
  },
});

export async function changeCollectionShare(action: "renew" | "disable") {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("Bitte melde dich an.");
  const result = action === "disable"
    ? await supabase.from("collection_shares").update({ enabled: false }).eq("user_id", user.id)
    : await supabase.from("collection_shares").upsert({ user_id: user.id, token: createShareToken(), enabled: true });
  if (result.error) throw result.error;
}

const sharedPageSchema = z.object({
  available: z.boolean(),
  total: z.number(),
  items: z.array(z.object({
    id: z.string(), title: z.string(), platform: z.string(),
    status: z.enum(["backlog", "playing", "finished", "dropped"]),
    format: z.enum(["digital", "retail"]), service: z.string().nullable(),
    tags: z.array(z.string()), cover_url: z.string().nullable(), created_at: z.string(),
  })),
});

/** Separate cache and RPC: never falls back to the signed-in owner's private query. */
export function sharedCollectionQuery(token: string) {
  return queryOptions({
    queryKey: ["shared-collection", token],
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: "always" as const,
    queryFn: async ({ signal }) => {
      const items: z.infer<typeof sharedPageSchema>["items"] = [];
      if (!/^[0-9a-f]{64}$/.test(token)) return { available: false, items };
      for (;;) {
        const { data, error } = await supabase.rpc("read_shared_collection", {
          p_token: token, p_offset: items.length, p_limit: 1000,
        }).abortSignal(signal);
        if (error) throw error;
        const page = sharedPageSchema.parse(data);
        // Revoked during pagination: discard all previously read rows.
        if (!page.available) return { available: false, items: [] as typeof items };
        items.push(...page.items);
        if (items.length >= page.total) return { available: true, items };
        if (!page.items.length) throw new Error("Die Sammlung hat sich geändert. Bitte lade sie erneut.");
      }
    },
  });
}