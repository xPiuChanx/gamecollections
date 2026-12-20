import { searchCovers, type CoverHit } from "./covers";
import { titleMatchScore } from "./game-cover-matching";
import { searchSteamCovers } from "./steam.functions";

/** Prefer Wikipedia, then ask Steam when no matching cover was found. */
export async function searchGameCovers(title: string, signal?: AbortSignal): Promise<CoverHit[]> {
  try {
    const wiki = await searchCovers(title, signal);
    if (signal?.aborted) return [];
    const matches = wiki.filter((hit) => titleMatchScore(title, hit.title) > 0);
    if (matches.length) return matches;
  } catch (error) {
    if (signal?.aborted) throw error;
  }
  if (signal?.aborted) return [];
  try {
    const hits = await searchSteamCovers({ data: title });
    return signal?.aborted ? [] : hits;
  } catch (error) {
    if (signal?.aborted) throw error;
    return [];
  }
}
