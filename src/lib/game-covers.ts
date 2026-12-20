import { searchIgdbCovers } from "./igdb.functions";
import { searchCovers, type CoverHit } from "./covers";
import type { IgdbStatus } from "./igdb.server";

export async function searchGameCovers(
  title: string, platform: string, signal?: AbortSignal,
): Promise<{ hits: CoverHit[]; status: IgdbStatus }> {
  let status: IgdbStatus = "unavailable";
  try {
    const result = await searchIgdbCovers({ data: { title: title.trim(), platform: platform.trim() } });
    if (signal?.aborted) throw new Error("Aborted");
    status = result.status;
    if (result.hits.length) return { hits: result.hits, status };
  } catch (error) {
    if (signal?.aborted) throw error;
  }
  const hits = await searchCovers(title, signal);
  return { hits, status };
}
