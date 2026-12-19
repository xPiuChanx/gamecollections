import { PLATFORM_SUGGESTIONS, type Game, type GameFormat, type GameInput } from "./games";

export interface SkippedRow {
  /** Row number as shown in Excel, starting at 1. */
  row: number;
  title: string;
  reason: string;
}

export interface ImportPlan {
  games: GameInput[];
  skipped: SkippedRow[];
}

function key(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

const PLATFORM_ALIASES: Record<string, string> = {
  windows: "PC",
  computer: "PC",
  ps1: "PlayStation 1",
  psx: "PlayStation 1",
  psone: "PlayStation 1",
  playstation: "PlayStation 1",
  ps2: "PlayStation 2",
  ps3: "PlayStation 3",
  ps4: "PlayStation 4",
  ps5: "PlayStation 5",
  vita: "PS Vita",
  psvita: "PS Vita",
  playstationvita: "PS Vita",
  playstationportable: "PSP",
  x360: "Xbox 360",
  xone: "Xbox One",
  xboxseries: "Xbox Series X|S",
  xboxseriesx: "Xbox Series X|S",
  xboxseriess: "Xbox Series X|S",
  seriesx: "Xbox Series X|S",
  seriess: "Xbox Series X|S",
  xsx: "Xbox Series X|S",
  supernintendo: "SNES",
  supernes: "SNES",
  n64: "Nintendo 64",
  gc: "GameCube",
  ngc: "GameCube",
  nintendogamecube: "GameCube",
  nintendowii: "Wii",
  nintendowiiu: "Wii U",
  switch: "Nintendo Switch",
  nsw: "Nintendo Switch",
  switch2: "Nintendo Switch 2",
  gb: "Game Boy",
  gbc: "Game Boy Color",
  gba: "Game Boy Advance",
  ds: "Nintendo DS",
  nds: "Nintendo DS",
  "3ds": "Nintendo 3DS",
  megadrive: "Sega Mega Drive",
  genesis: "Sega Mega Drive",
  saturn: "Sega Saturn",
  dreamcast: "Sega Dreamcast",
};

const PLATFORM_BY_KEY = new Map<string, string>([
  ...Object.entries(PLATFORM_ALIASES),
  ...PLATFORM_SUGGESTIONS.map((name): [string, string] => [key(name), name]),
]);

/** Turns common short names ("PS5", "Switch") into the app's platform names; others stay as typed. */
export function normalizePlatform(text: string): string {
  const trimmed = text.trim();
  return PLATFORM_BY_KEY.get(key(trimmed)) ?? trimmed;
}

/** Reads the "disc oder digital" column. An empty cell counts as digital only when a store is given. */
export function parseFormat(text: string, hasStore: boolean): GameFormat | null {
  const value = key(text);
  if (!value) return hasStore ? "digital" : "retail";
  if (value.startsWith("dig") || value.startsWith("download")) return "digital";
  if (/^(disc|disk|retail|physi|modul|cartridge|box)/.test(value)) return "retail";
  return null;
}

function cell(row: readonly unknown[], index: number): string {
  const value = row[index];
  return value === null || value === undefined ? "" : String(value).trim();
}

/**
 * Columns: 1 game name, 2 disc or digital, 3 digital store (only when digital), 4 console.
 * Games already in the collection (same name and console) are skipped.
 */
export function planImport(rows: readonly (readonly unknown[])[], existing: Game[]): ImportPlan {
  const seen = new Set(existing.map((g) => `${key(g.title)}|${key(g.platform)}`));
  const plan: ImportPlan = { games: [], skipped: [] };

  rows.forEach((row, index) => {
    const title = cell(row, 0);
    const store = cell(row, 2);
    const platform = normalizePlatform(cell(row, 3));
    const format = parseFormat(cell(row, 1), store !== "");
    const rowNumber = index + 1;

    if (!title && !cell(row, 1) && !store && !platform) return;
    // A first row whose format cell is neither disc nor digital is the heading row.
    if (index === 0 && format === null) return;

    const skip = (reason: string) => plan.skipped.push({ row: rowNumber, title, reason });
    if (!title) return skip("Spielname fehlt");
    if (!platform) return skip("Konsole fehlt");
    if (!format) return skip(`„${cell(row, 1)}“ ist weder Disc noch Digital`);

    const id = `${key(title)}|${key(platform)}`;
    if (seen.has(id)) return skip("Schon in der Sammlung");
    seen.add(id);

    plan.games.push({
      title: title.slice(0, 200),
      platform: platform.slice(0, 80),
      status: "backlog",
      format,
      service: format === "digital" && store ? store.slice(0, 80) : null,
      tags: [],
      cover_url: null,
    });
  });

  return plan;
}
