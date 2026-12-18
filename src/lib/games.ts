export const STATUSES = [
  { value: "backlog", label: "Ungespielt" },
  { value: "playing", label: "Läuft gerade" },
  { value: "finished", label: "Durchgespielt" },
  { value: "dropped", label: "Abgebrochen" },
] as const;

export type GameStatus = (typeof STATUSES)[number]["value"];
export type GameFormat = "digital" | "retail";

export const FORMAT_LABELS: Record<GameFormat, string> = {
  digital: "Digital",
  retail: "Retail",
};

export const PLATFORM_SUGGESTIONS = [
  "PC",
  "PlayStation 1",
  "PlayStation 2",
  "PlayStation 3",
  "PlayStation 4",
  "PlayStation 5",
  "PSP",
  "PS Vita",
  "Xbox",
  "Xbox 360",
  "Xbox One",
  "Xbox Series X|S",
  "NES",
  "SNES",
  "Nintendo 64",
  "GameCube",
  "Wii",
  "Wii U",
  "Nintendo Switch",
  "Nintendo Switch 2",
  "Game Boy",
  "Game Boy Color",
  "Game Boy Advance",
  "Nintendo DS",
  "Nintendo 3DS",
  "Sega Mega Drive",
  "Sega Saturn",
  "Sega Dreamcast",
  "Steam Deck",
];

export const SERVICE_SUGGESTIONS = [
  "Steam",
  "Epic Games Store",
  "GOG",
  "PlayStation Store",
  "Xbox Store",
  "Nintendo eShop",
  "Game Pass",
  "PlayStation Plus",
  "EA App",
  "Ubisoft Connect",
];

export interface GameInput {
  title: string;
  platform: string;
  status: GameStatus;
  format: GameFormat;
  service: string | null;
  tags: string[];
  cover_url: string | null;
}

export interface Game extends GameInput {
  id: string;
  created_at: string;
}

export interface GameFilters {
  q?: string | undefined;
  platform?: string | undefined;
  status?: string | undefined;
  format?: string | undefined;
  service?: string | undefined;
  tag?: string | undefined;
}

export function statusLabel(status: string): string {
  return STATUSES.find((s) => s.value === status)?.label ?? status;
}

export function parseTags(text: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of text.split(",")) {
    const tag = part.trim();
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  return tags;
}

/** Trims text and enforces the rule that only digital games have a service. */
export function normalizeGameInput(input: GameInput): GameInput {
  const service = input.service?.trim() ?? "";
  return {
    title: input.title.trim(),
    platform: input.platform.trim(),
    status: input.status,
    format: input.format,
    service: input.format === "digital" && service ? service : null,
    tags: parseTags(input.tags.join(",")),
    cover_url: input.cover_url?.startsWith("https://") ? input.cover_url : null,
  };
}

export function filterGames(games: Game[], filters: GameFilters): Game[] {
  const q = filters.q?.trim().toLowerCase();
  return games.filter((game) => {
    if (q && !game.title.toLowerCase().includes(q)) return false;
    if (filters.platform && game.platform !== filters.platform) return false;
    if (filters.status && game.status !== filters.status) return false;
    if (filters.format && game.format !== filters.format) return false;
    if (filters.service && game.service !== filters.service) return false;
    if (filters.tag && !game.tags.includes(filters.tag)) return false;
    return true;
  });
}

export interface Facet {
  value: string;
  count: number;
}

/** Counts how many games carry each value, most used first. */
export function countFacet(games: Game[], pick: (game: Game) => string | string[] | null): Facet[] {
  const counts = new Map<string, number>();
  for (const game of games) {
    const picked = pick(game);
    const values = Array.isArray(picked) ? picked : picked ? [picked] : [];
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "de"));
}
