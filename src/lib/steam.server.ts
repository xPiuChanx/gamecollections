import type { CoverHit } from "./covers";
import { titleMatchScore } from "./game-cover-matching";
import { coverCandidates } from "./steam-cover-urls";

/** Prefer the portrait and keep the first available alternative for CSV imports. */
export async function resolveSteamCover(url: string): Promise<string | null> {
  for (const candidate of coverCandidates(url)) {
    try {
      const response = await fetch(candidate, { method: "HEAD", signal: AbortSignal.timeout(4000) });
      if (response.ok && response.headers.get("content-type")?.startsWith("image/")) return candidate;
    } catch { /* Continue with the next artwork size. */ }
  }
  return null;
}

interface SteamItem {
  id?: number;
  name?: string;
  tiny_image?: string;
}

export function rankSteamItems(title: string, items: SteamItem[]): SteamItem[] {
  return items.filter((item) => Number.isSafeInteger(item.id) && (item.id ?? 0) > 0 && item.name)
    .map((item) => ({ item, score: titleMatchScore(title, item.name ?? "") }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5).map(({ item }) => item);
}

export async function lookupSteamCovers(title: string): Promise<CoverHit[]> {
  try {
    const params = new URLSearchParams({ term: title, l: "german", cc: "DE" });
    const response = await fetch(`https://store.steampowered.com/api/storesearch/?${params}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return [];
    const body = await response.json() as { items?: SteamItem[] };
    if (!Array.isArray(body.items)) return [];
    const items = rankSteamItems(title, body.items);
    const hits = await Promise.all(items.map(async (item): Promise<CoverHit | null> => {
      const portrait = `https://cdn.cloudflare.steamstatic.com/steam/apps/${item.id}/library_600x900.jpg`;
      let url = item.tiny_image?.startsWith("https://") ? item.tiny_image : null;
      try {
        const image = await fetch(portrait, { method: "HEAD", signal: AbortSignal.timeout(4000) });
        if (image.ok && image.headers.get("content-type")?.startsWith("image/")) url = portrait;
      } catch { /* The store's thumbnail remains available as a fallback. */ }
      return url && item.name ? { title: item.name, url } : null;
    }));
    return hits.filter((hit): hit is CoverHit => hit !== null);
  } catch {
    return [];
  }
}
