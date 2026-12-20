import type { CoverHit } from "./covers";
import { titleMatchScore } from "./game-cover-matching";
import { playstationPlatform } from "./playstation-covers";

interface StoreLink {
  name?: string;
  top_category?: string;
  playable_platform?: string[];
  images?: { type?: number; url?: string }[];
}

export function rankPlayStationCovers(title: string, platform: string, links: StoreLink[]): CoverHit[] {
  const wanted = playstationPlatform(platform);
  if (!wanted) return [];
  return links.flatMap((link) => {
    if (!link.name || (link.top_category && link.top_category !== "downloadable_game")) return [];
    const score = titleMatchScore(title, link.name.replace(/[™®]/g, ""));
    if (!score) return [];
    const platforms = (link.playable_platform ?? []).map(playstationPlatform).filter(Boolean);
    if (wanted !== "playstation" && !platforms.includes(wanted)) return [];
    if (!platforms.length) return [];
    // Modern listings commonly provide the square cover as type 10.
    const images = (link.images ?? []).filter((entry) => entry.url?.startsWith("https://"));
    const image = images.find((entry) => entry.type === 10) ?? images.find((entry) => entry.type === 1);
    if (!image?.url) return [];
    return [{ title: link.name.replace(/[™®]/g, ""), url: image.url, score }];
  }).sort((a, b) => b.score - a.score).slice(0, 5)
    .map(({ title: name, url }) => ({ title: name, url }));
}

export async function lookupPlayStationCovers(title: string, platform: string): Promise<CoverHit[]> {
  if (!playstationPlatform(platform)) return [];
  try {
    const query = encodeURIComponent(title);
    const response = await fetch(
      `https://store.playstation.com/store/api/chihiro/00_09_000/tumbler/DE/de/999/${query}?size=20&mode=game`,
      { signal: AbortSignal.timeout(6000) },
    );
    if (!response.ok) return [];
    const body = await response.json() as { links?: StoreLink[] };
    return Array.isArray(body.links) ? rankPlayStationCovers(title, platform, body.links) : [];
  } catch {
    return [];
  }
}
