import {
  COLLECTIONS, bookIsbns, collectionOf, collectionStatusLabel, filmYear, visibleTags, withBookIsbns, withCollection, withFilmYear, type CollectionType,
} from "./collections";
import { parseImportRows, UNKNOWN_PLATFORM, canonicalPlatform, type ImportEntry, type ParsedSheet } from "./game-import";
import { normalizeGameInput, parseTags, STATUSES, type Game, type GameInput } from "./games";

type ExcelField = "title" | "platform" | "status" | "format" | "service" | "tags" |
  "cover_url" | "collection" | "year" | "isbn";
type Column = readonly [ExcelField, string];

export function collectionExcelColumns(collection: CollectionType): readonly Column[] {
  const detail = { games: "Plattform", consoles: "Hersteller", books: "Autor", films: "Regie" }[collection];
  return [
    ["title", "Titel"], ["platform", detail],
    ...(collection === "books" ? [["isbn", "ISBN"] as Column] : []),
    ...(collection === "films" ? [["year", "Erscheinungsjahr"] as Column] : []),
    ...(collection === "consoles" ? [] : [
      ["status", "Status"], ["format", "Format"], ["service", collection === "games" ? "Store" : "Bezugsdienst"],
    ] as Column[]),
    ["tags", "Eigene Kategorien"], ["cover_url", "Cover-URL"],
    ...(collection === "consoles" ? [
      ["status", "Status"], ["format", "Format"], ["service", "Bezugsdienst"],
    ] as Column[] : []),
    ["collection", "Sammlung"],
  ];
}

export function collectionExcelRow(game: Game, collection: CollectionType): string[] {
  const values: Record<ExcelField, string> = {
    title: game.title, platform: game.platform, status: collectionStatusLabel(game.status, collection),
    format: game.format === "digital" ? "Digital" : collection === "games" ? "Disc" : "Physisch",
    service: game.service ?? "", tags: visibleTags(game.tags).join(", "), cover_url: game.cover_url ?? "",
    collection: COLLECTIONS.find((entry) => entry.value === collection)!.label,
    year: collection === "films" ? filmYear(game.tags) : "",
    isbn: collection === "books" ? bookIsbns(game.tags).join(", ") : "",
  };
  return collectionExcelColumns(collection).map(([field]) => values[field]);
}

function cellText(value: unknown): string {
  return value == null ? "" : String(value).replace(/\s+/g, " ").trim();
}

function key(value: string): string {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
}

const TITLE_KEYS = new Set(["titel", "title", "name", "spielname", "spiel", "game", "videospiel",
  "buch", "film", "buchtitel", "filmtitel", "konsolenname"]);

function fieldFor(header: string, collection: CollectionType): ExcelField | undefined {
  const name = key(header);
  if (TITLE_KEYS.has(name)) return "title";
  if (["plattform", "platform", "konsole", "autor", "author", "regie", "regisseur", "hersteller", "manufacturer"].includes(name)) return "platform";
  if (["erscheinungsjahr", "jahr", "year", "releaseyear"].includes(name)) return "year";
  if (name === "isbn") return "isbn";
  if (["status", "lesestatus", "filmstatus"].includes(name)) return "status";
  if (["format", "discdigital", "physicaldigital"].includes(name)) return "format";
  if (["store", "dienst", "bezugsdienst", "service"].includes(name)) return "service";
  if (["kategorien", "eigenekategorien", "tags"].includes(name)) return "tags";
  if (["coverurl", "coverlink", "bildadresse", "cover"].includes(name)) return "cover_url";
  if (name === "sammlung") return "collection";
  return undefined;
}

export interface CollectionParsedSheet extends ParsedSheet {
  otherCollections: number[];
}

/** Read the selected category's columns, including older combined backups. */
export function parseCollectionImportRows(rows: readonly (readonly unknown[])[], collection: CollectionType): CollectionParsedSheet {
  const first = (rows[0] ?? []).map(cellText);
  const legacyBackup = key(first[0] ?? "") === "spielname" && key(first[4] ?? "") === "status" &&
    key(first[6] ?? "") === "coverurl";
  if (legacyBackup || (!first.some((cell) => TITLE_KEYS.has(key(cell))) && collection === "games")) {
    const parsed = parseImportRows(rows);
    return {
      ...parsed,
      entries: parsed.entries.filter((entry) => collectionOf(entry.input.tags) === collection)
        .map((entry) => collection === "games" ? entry : { ...entry, missingPlatform: false }),
      otherCollections: parsed.entries.filter((entry) => collectionOf(entry.input.tags) !== collection).map((entry) => entry.row),
    };
  }

  const consoleHeader = collection === "consoles" && key(first[0] ?? "") === "konsole" &&
    first.slice(1).some((cell) => fieldFor(cell, collection) !== undefined);
  const header = consoleHeader || first.some((cell) => TITLE_KEYS.has(key(cell)));
  const columns = header
    ? first.map((name, index) => consoleHeader && index === 0 ? "title" as const : fieldFor(name, collection))
    : collectionExcelColumns(collection).filter(([field]) => field !== "collection").map(([field]) => field);
  const entries: ImportEntry[] = [];
  const unreadable: number[] = [];
  const otherCollections: number[] = [];
  rows.forEach((row, index) => {
    if (header && index === 0) return;
    if (!row.some((value) => cellText(value))) return;
    const values: Partial<Record<ExcelField, string>> = {};
    columns.forEach((field, column) => { if (field) values[field] = cellText(row[column]); });
    const rowCollection = values.collection;
    if (rowCollection && ![collection, COLLECTIONS.find((entry) => entry.value === collection)!.label]
      .some((name) => key(name) === key(rowCollection))) {
      otherCollections.push(index + 1);
      return;
    }
    if (!values.title) { unreadable.push(index + 1); return; }
    const detail = collection === "games" ? canonicalPlatform(values.platform ?? "") : values.platform ?? "";
    const format = /^(digital|download)$/i.test(values.format ?? "") ? "digital" : "retail";
    const status = STATUSES.find((entry) => [
      entry.value, entry.label, collectionStatusLabel(entry.value, collection),
      ...(collection === "books" && entry.value === "playing" ? ["Lese ich"] : []),
    ].some((label) => key(label) === key(values.status ?? "")))?.value ?? (collection === "consoles" ? "finished" : "backlog");
    const base: GameInput = withCollection({
      title: values.title, platform: detail || UNKNOWN_PLATFORM, status, format,
      service: values.service || null, tags: parseTags(values.tags ?? ""), cover_url: values.cover_url || null,
    }, collection);
    const enriched = collection === "films" ? withFilmYear(base, values.year ?? "")
      : collection === "books" ? withBookIsbns(base, (values.isbn ?? "").split(",")) : base;
    const input = normalizeGameInput(enriched);
    entries.push({ row: index + 1, input, missingPlatform: collection === "games" && !detail });
  });
  return { entries, unreadable, otherCollections };
}
