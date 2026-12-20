export interface IgdbPlatform {
  name?: string;
  abbreviation?: string;
}

export interface IgdbGame {
  name?: string;
  cover?: { image_id?: string };
  platforms?: IgdbPlatform[];
  alternative_names?: { name?: string }[];
}

function words(value: string): string {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function platformKey(value: string): string {
  return words(value).replace(/\bplaystation\s*(\d)\b/g, "ps$1")
    .replace(/\bplay station\s*(\d)\b/g, "ps$1")
    .replace(/\bnintendo gamecube\b/g, "gamecube")
    .replace(/\bnintendo switch\b/g, "switch")
    .replace(/\bsuper nintendo entertainment system\b/g, "snes")
    .replace(/\bnintendo entertainment system\b/g, "nes")
    .replace(/\bnintendo 64\b/g, "n64")
    .replace(/\bmicrosoft xbox\b/g, "xbox")
    .replace(/\bwindows\b/g, "pc");
}

/** Rank title and platform together so editions on the requested console come first. */
export function rankIgdbGames(title: string, platform: string, games: readonly IgdbGame[]) {
  const wanted = words(title);
  const wantedPlatform = platformKey(platform);
  const titleWords = wanted.split(" ").filter((word) => !["the", "a", "an", "of", "and"].includes(word));
  return games.flatMap((game) => {
    if (!game.name || !game.cover?.image_id) return [];
    const names = [game.name, ...(game.alternative_names ?? []).flatMap((name) => name.name ? [name.name] : [])];
    const exact = names.some((name) => words(name) === wanted);
    const partial = titleWords.length > 0 && names.some((name) => {
      const candidate = new Set(words(name).split(" "));
      return titleWords.every((word) => candidate.has(word));
    });
    if (!exact && !partial) return [];
    const matchesPlatform = Boolean(wantedPlatform) && (game.platforms ?? []).some((p) =>
      [p.name, p.abbreviation].some((name) => name && platformKey(name) === wantedPlatform),
    );
    return [{
      title: game.name,
      url: `https://images.igdb.com/igdb/image/upload/t_cover_big/${encodeURIComponent(game.cover.image_id)}.jpg`,
      score: (exact ? 100 : 0) + (matchesPlatform ? 30 : 0),
    }];
  }).sort((a, b) => b.score - a.score).slice(0, 5)
    .map(({ title: name, url }) => ({ title: name, url }));
}
