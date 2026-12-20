import {
  COLLECTIONS, collectionOf, collectionStatusLabel, withCollection, type CollectionType,
} from "./collections";
import {
  PLATFORM_SUGGESTIONS,
  STATUSES,
  parseTags,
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

export type SkipReason = "duplicate" | "similar" | "no-platform";

export interface SkippedEntry {
  entry: ImportEntry;
  reason: SkipReason;
  /** Title of the game in the collection that a "similar" row was matched with. */
  match?: string;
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
  // Extra columns are read only for the backup layout, preserving older spreadsheets.
  const isBackup = text(rows[0]?.[0]).toLowerCase() === "spielname" &&
    text(rows[0]?.[4]).toLowerCase() === "status" &&
    text(rows[0]?.[6]).toLowerCase() === "cover-url";
  const hasCollection = isBackup && text(rows[0]?.[9]).toLowerCase() === "sammlung";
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
    const collection: CollectionType = hasCollection
      ? COLLECTIONS.find((entry) => entry.label.toLowerCase() === text(cells[9]).toLowerCase())?.value ?? "games"
      : "games";
    entries.push({
      row: index + 1,
      missingPlatform: !platform,
      input: withCollection(normalizeGameInput({
        title,
        platform: platform || UNKNOWN_PLATFORM,
        status: isBackup
          ? collection === "films" && text(cells[4]).toLowerCase() === "schaue ich" ? "backlog" : STATUSES.find((status) =>
              [
                status.value.toLowerCase(), status.label.toLowerCase(),
                collectionStatusLabel(status.value, collection).toLowerCase(),
                ...(collection === "books" && status.value === "playing" ? ["lese ich"] : []),
              ].includes(text(cells[4]).toLowerCase()),
            )?.value ?? "backlog"
          : "backlog",
        format,
        service: store,
        tags: isBackup ? parseTags(text(cells[5])) : [],
        cover_url: isBackup ? text(cells[6]) || null : null,
      }), collection),
    });
  });
  return { entries, unreadable };
}

const FILLER_WORDS = new Set(["the", "a", "an", "of", "and", "der", "die", "das", "und"]);

/** The distinct words of a title, without punctuation, case, accents or filler words. */
function titleWords(title: string): Set<string> {
  const words = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word && !FILLER_WORDS.has(word));
  return new Set(words);
}

function containsAll(big: Set<string>, small: Set<string>): boolean {
  if (small.size === 0 || small.size > big.size) return false;
  for (const word of small) if (!big.has(word)) return false;
  return true;
}

function sameWords(a: Set<string>, b: Set<string>): boolean {
  return a.size === b.size && containsAll(a, b);
}

/** True when one title's words all appear in the other, e.g. "SKYRIM" and "The Elder Scrolls V - Skyrim". */
export function titlesOverlap(a: string, b: string): boolean {
  const first = titleWords(a);
  const second = titleWords(b);
  return containsAll(first, second) || containsAll(second, first);
}

function shelfKey(game: Pick<GameInput, "platform" | "format"> & { tags?: string[] }): string {
  return `${collectionOf(game.tags ?? [])}|${canonicalPlatform(game.platform).toLowerCase()}|${game.format}`;
}

interface OwnedGame {
  title: string;
  words: Set<string>;
  used: boolean;
}

/**
 * Decides which rows to add so the collection holds each game as often as the
 * spreadsheet does: a game listed 3 times that is already there twice is added once.
 * A game counts as the same when console and disc/digital match and the titles are
 * equal, or one title's words are all part of the other ("similar").
 */
export function planImport(
  entries: readonly ImportEntry[],
  library: readonly (Pick<Game, "title" | "platform" | "format"> & { tags?: string[] })[],
): ImportPlan {
  const shelves = new Map<string, OwnedGame[]>();
  for (const game of library) {
    const key = shelfKey(game);
    const shelf = shelves.get(key) ?? [];
    shelf.push({ title: game.title, words: titleWords(game.title), used: false });
    shelves.set(key, shelf);
  }

  const skipped = new Map<number, SkippedEntry>();
  const open: { entry: ImportEntry; words: Set<string> }[] = [];

  // Equal titles claim their copy first, so "Hades" is not used up by "Hades II".
  for (const entry of entries) {
    if (entry.missingPlatform) {
      skipped.set(entry.row, { entry, reason: "no-platform" });
      continue;
    }
    const words = titleWords(entry.input.title);
    const owned = shelves
      .get(shelfKey(entry.input))
      ?.find((game) => !game.used && sameWords(game.words, words));
    if (owned) {
      owned.used = true;
      skipped.set(entry.row, { entry, reason: "duplicate" });
    } else {
      open.push({ entry, words });
    }
  }

  const add: ImportEntry[] = [];
  for (const { entry, words } of open) {
    const owned = shelves
      .get(shelfKey(entry.input))
      ?.find(
        (game) => !game.used && (containsAll(game.words, words) || containsAll(words, game.words)),
      );
    if (owned) {
      owned.used = true;
      skipped.set(entry.row, { entry, reason: "similar", match: owned.title });
    } else {
      add.push(entry);
    }
  }

  return {
    add,
    skipped: entries.flatMap((entry) => {
      const held = skipped.get(entry.row);
      return held ? [held] : [];
    }),
  };
}
