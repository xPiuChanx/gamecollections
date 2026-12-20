import {
  PLATFORM_SUGGESTIONS,
  normalizeGameInput,
  type Game,
  type GameFormat,
  type GameInput,
} from "./games";

/** Platform used when a spreadsheet row names no console and the user imports it anyway. */
export const UNKNOWN_PLATFORM = "Unbekannt";

export interface ImportEntry {
  /** Row number as Excel shows it, starting at 1. */
  row: number;
  input: GameInput;
  missingPlatform: boolean;
}

export type SkipReason = "duplicate" | "no-platform";

export interface SkippedEntry {
  entry: ImportEntry;
  reason: SkipReason;
}

export interface ParsedSheet {
  entries: ImportEntry[];
  /** Rows that have content but no game name. */
  unreadable: number[];
}

export interface ImportPlan {
  add: ImportEntry[];
  skipped: SkippedEntry[];
}

const RETAIL_WORDS = new Set(["disc", "disk", "retail", "physisch", "physical", "cd", "modul"]);
const DIGITAL_WORDS = new Set(["digital", "download"]);
const TITLE_HEADERS = new Set(["spiel", "spiele", "spielname", "titel", "title", "name", "game"]);

function text(cell: unknown): string {
  if (cell === null || cell === undefined) return "";
  return String(cell).replace(/\s+/g, " ").trim();
}

function exactFormat(value: string): GameFormat | null {
  const word = value.toLowerCase();
  if (RETAIL_WORDS.has(word)) return "retail";
  if (DIGITAL_WORDS.has(word)) return "digital";
  return null;
}

function compact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

const PLATFORM_ALIASES: Record<string, string> = {
  ps1: "PlayStation 1",
  psx: "PlayStation 1",
  psone: "PlayStation 1",
  playstation: "PlayStation 1",
  ps2: "PlayStation 2",
  ps3: "PlayStation 3",
  ps4: "PlayStation 4",
  ps5: "PlayStation 5",
  playstationportable: "PSP",
  vita: "PS Vita",
  playstationvita: "PS Vita",
  x360: "Xbox 360",
  xone: "Xbox One",
  xboxseries: "Xbox Series X|S",
  xboxseriesx: "Xbox Series X|S",
  xboxseriess: "Xbox Series X|S",
  seriesx: "Xbox Series X|S",
  seriess: "Xbox Series X|S",
  xsx: "Xbox Series X|S",
  nintendoentertainmentsystem: "NES",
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
  segagenesis: "Sega Mega Drive",
  saturn: "Sega Saturn",
  dreamcast: "Sega Dreamcast",
  windows: "PC",
};

const KNOWN_PLATFORMS = new Map<string, string>([
  ...Object.entries(PLATFORM_ALIASES),
  ...PLATFORM_SUGGESTIONS.map((name): [string, string] => [compact(name), name]),
]);

/** Turns short forms such as "PS5" or "Switch" into the name the collection uses. */
export function canonicalPlatform(value: string): string {
  const name = text(value);
  return KNOWN_PLATFORMS.get(compact(name)) ?? name;
}

/**
 * Reads spreadsheet rows: column 1 game name, column 2 disc or digital,
 * column 3 the digital store, column 4 the console.
 */
export function parseImportRows(rows: readonly (readonly unknown[])[]): ParsedSheet {
  const entries: ImportEntry[] = [];
  const unreadable: number[] = [];
  rows.forEach((cells, index) => {
    const title = text(cells[0]);
    const formatText = text(cells[1]);
    const store = text(cells[2]);
    const platform = canonicalPlatform(text(cells[3]));
    if (!title && !formatText && !store && !platform) return;
    if (index === 0) {
      const headerFormat = formatText !== "" && exactFormat(formatText) === null;
      if (headerFormat || TITLE_HEADERS.has(title.toLowerCase())) return;
    }
    if (!title) {
      unreadable.push(index + 1);
      return;
    }
    const format: GameFormat =
      exactFormat(formatText) ??
      (/dig|download/i.test(formatText) || (!formatText && store) ? "digital" : "retail");
    entries.push({
      row: index + 1,
      missingPlatform: !platform,
      input: normalizeGameInput({
        title,
        platform: platform || UNKNOWN_PLATFORM,
        status: "backlog",
        format,
        service: store,
        tags: [],
        cover_url: null,
      }),
    });
  });
  return { entries, unreadable };
}

function gameKey(game: Pick<GameInput, "title" | "platform" | "format">): string {
  const title = game.title.toLowerCase().replace(/[™®©]/g, "").replace(/\s+/g, " ").trim();
  return `${title}|${canonicalPlatform(game.platform).toLowerCase()}|${game.format}`;
}

/**
 * Decides which rows to add so the collection holds each game as often as the
 * spreadsheet does: a game listed 3 times that is already there twice is added once.
 * A game counts as the same when title, console and disc/digital match.
 */
export function planImport(
  entries: readonly ImportEntry[],
  library: readonly Pick<Game, "title" | "platform" | "format">[],
): ImportPlan {
  const owned = new Map<string, number>();
  for (const game of library) {
    const key = gameKey(game);
    owned.set(key, (owned.get(key) ?? 0) + 1);
  }
  const add: ImportEntry[] = [];
  const skipped: SkippedEntry[] = [];
  for (const entry of entries) {
    if (entry.missingPlatform) {
      skipped.push({ entry, reason: "no-platform" });
      continue;
    }
    const key = gameKey(entry.input);
    const left = owned.get(key) ?? 0;
    if (left > 0) {
      owned.set(key, left - 1);
      skipped.push({ entry, reason: "duplicate" });
    } else {
      add.push(entry);
    }
  }
  return { add, skipped };
}
