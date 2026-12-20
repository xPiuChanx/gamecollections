import { bookEans, bookIsbns, withBookEans, withBookIsbns, withCollection } from "./collections";
import { splitBookCodes } from "./book-identifiers";
import { normalizeGameInput, parseTags, type Game, type GameInput, type GameStatus } from "./games";

interface JsonObject {
  library?: unknown;
  books?: unknown;
  tags?: unknown;
  id?: unknown;
  name?: unknown;
  title?: unknown;
  authors?: unknown;
  identifiers?: unknown;
  isbn?: unknown;
  isbn10?: unknown;
  isbn13?: unknown;
  isbns?: unknown;
  ean?: unknown;
  ean13?: unknown;
  eans?: unknown;
  barcode?: unknown;
  barcodes?: unknown;
  code?: unknown;
  number?: unknown;
  kind?: unknown;
  value?: unknown;
  status?: unknown;
  tagAssignments?: unknown;
  format?: unknown;
  coverUrl?: unknown;
  cover_url?: unknown;
  cover?: unknown;
  imageUrl?: unknown;
  image?: unknown;
  url?: unknown;
  src?: unknown;
}

function object(value: unknown): JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Use the cover supplied by READO when it is a directly usable image URL. */
export function readoCoverUrl(value: unknown): string | null {
  const book = object(value);
  const candidates = [book.coverUrl, book.cover_url, book.imageUrl, book.cover, book.image];
  for (const candidate of candidates) {
    const nested = object(candidate);
    for (const raw of [candidate, nested.url, nested.src]) {
      const url = text(raw);
      try {
        const parsed = new URL(url);
        if (parsed.protocol === "https:" && parsed.hostname) return parsed.href;
      } catch { /* Try the next READO image field. */ }
    }
  }
  return null;
}

function normalized(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase("de").replace(/\s+/g, " ").trim();
}

function isbnKey(value: string): string {
  const isbn = value.replace(/[\s-]/g, "").toUpperCase();
  if (/^\d{13}$/.test(isbn)) return isbn;
  if (!/^\d{9}[\dX]$/.test(isbn)) return "";
  const base = "978" + isbn.slice(0, 9);
  const sum = [...base].reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return base + ((10 - sum % 10) % 10);
}

export interface ReadoBook {
  row: number;
  input: GameInput;
  isbns: string[];
}

export interface ReadoImport {
  books: ReadoBook[];
  missingTitles: number;
  duplicates: number;
  coverUpdates: { id: string; title: string; cover_url: string }[];
  identifierUpdates: { id: string; input: GameInput; searchCover: boolean }[];
}

function readoCodes(book: JsonObject) {
  const values: unknown[] = [];
  function collect(value: unknown) {
    if (Array.isArray(value)) { value.forEach(collect); return; }
    if (value !== null && typeof value === "object") {
      const id = object(value);
      [id.value, id.code, id.number, id.isbn, id.isbn10, id.isbn13, id.ean, id.ean13].forEach(collect);
      return;
    }
    values.push(value);
  }
  [book.identifiers, book.isbn, book.isbn10, book.isbn13, book.isbns, book.ean,
    book.ean13, book.eans, book.barcode, book.barcodes].forEach(collect);
  return splitBookCodes(values);
}

/** Read only the library and the fields needed for the collection. */
export function parseReadoLibrary(value: unknown, existing: readonly Game[]): ReadoImport {
  const library = object(object(value).library);
  if (!Array.isArray(library.books)) throw new Error("Keine READO-Bibliothek in dieser JSON-Datei gefunden.");
  const tags = new Map<string, string>();
  if (Array.isArray(library.tags)) for (const raw of library.tags) {
    const tag = object(raw);
    if (text(tag.id) && text(tag.name)) tags.set(text(tag.id), text(tag.name));
  }
  const codeSeen = new Set(existing.flatMap((book) => [...bookIsbns(book.tags).map(isbnKey), ...bookEans(book.tags)]).filter(Boolean));
  const titleSeen = new Set(existing.map((book) => normalized(book.title) + "|" + normalized(book.platform)));
  const coverUpdates: ReadoImport["coverUpdates"] = [];
  const identifierUpdates: ReadoImport["identifierUpdates"] = [];
  const updatedIds = new Set<string>();
  const existingByCode = new Map<string, Game[]>();
  const existingByTitle = new Map<string, Game[]>();
  for (const book of existing) {
    const key = normalized(book.title) + "|" + normalized(book.platform);
    existingByTitle.set(key, [...(existingByTitle.get(key) ?? []), book]);
    for (const code of new Set([...bookIsbns(book.tags).map(isbnKey), ...bookEans(book.tags)].filter(Boolean))) {
      existingByCode.set(code, [...(existingByCode.get(code) ?? []), book]);
    }
  }
  const books: ReadoBook[] = [];
  let missingTitles = 0;
  let duplicates = 0;
  library.books.forEach((raw, index) => {
    const book = object(raw);
    const title = text(book.title);
    if (!title) { missingTitles++; return; }
    const authors = Array.isArray(book.authors) ? book.authors.map(text).filter(Boolean).join(", ") : text(book.authors);
    const { isbns, eans } = readoCodes(book);
    const codes = [...isbns, ...eans];
    const titleKey = normalized(title) + "|" + normalized(authors || "Unbekannt");
    const coverUrl = readoCoverUrl(raw);
    if (codes.some((code) => codeSeen.has(code)) || titleSeen.has(titleKey)) {
      duplicates++;
      {
        const byCode = [...new Set(codes.flatMap((code) => existingByCode.get(code) ?? []))];
        const matches = byCode.length ? byCode : existingByTitle.get(titleKey) ?? [];
        const match = matches.length === 1 ? matches[0] : undefined;
        if (match && !updatedIds.has(match.id) && (codes.length || (coverUrl && match.cover_url !== coverUrl))) {
          if (coverUrl && match.cover_url !== coverUrl) coverUpdates.push({ id: match.id, title: match.title, cover_url: coverUrl });
          if (codes.length) {
            const input = withBookEans(withBookIsbns(match, [...bookIsbns(match.tags), ...isbns]), [...bookEans(match.tags), ...eans]);
            identifierUpdates.push({ id: match.id, input, searchCover: true });
          }
          updatedIds.add(match.id);
        }
      }
      return;
    }
    codes.forEach((code) => codeSeen.add(code));
    titleSeen.add(titleKey);
    const status: GameStatus = book.status === "completed" ? "finished"
      : book.status === "reading" ? "playing" : book.status === "abandoned" ? "dropped" : "backlog";
    const assigned = Object.keys(object(book.tagAssignments)).flatMap((id) => tags.get(id) ? [tags.get(id)!] : []);
    const categories = parseTags([...assigned, ...(book.status === "wishlist" ? ["Wunschliste"] : [])].join(","));
    const format = /^(ebook|e-book|digital|audiobook)$/i.test(text(book.format)) ? "digital" : "retail";
    const input = withBookEans(withBookIsbns(withCollection(normalizeGameInput({
      title, platform: authors || "Unbekannt", status, format, service: null,
      tags: categories, cover_url: coverUrl,
    }), "books"), isbns), eans);
    books.push({ row: index + 1, input, isbns });
  });
  return { books, missingTitles, duplicates, coverUpdates, identifierUpdates };
}
