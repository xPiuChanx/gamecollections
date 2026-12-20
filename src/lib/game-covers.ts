import { searchCovers, type CoverHit } from "./covers";
import { titleMatchScore } from "./game-cover-matching";
import { playstationPlatform } from "./playstation-covers";
import { searchPlayStationCovers } from "./playstation.functions";
import { searchSteamCovers } from "./steam.functions";

/** Search Wikipedia, Steam, then the PlayStation Store for PlayStation games. */
export async function searchGameCovers(title: string, platform = "", signal?: AbortSignal): Promise<CoverHit[]> {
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
    if (signal?.aborted) return [];
    if (hits.length) return hits;
  } catch (error) {
    if (signal?.aborted) throw error;
  }
  if (signal?.aborted || !playstationPlatform(platform)) return [];
  try {
    const hits = await searchPlayStationCovers({ data: { title, platform } });
    return signal?.aborted ? [] : hits;
  } catch (error) {
    if (signal?.aborted) throw error;
    return [];
  }
}
