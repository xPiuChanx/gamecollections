import { bookIsbns, withBookIsbns, withCollection } from "./collections";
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
  kind?: unknown;
  value?: unknown;
  status?: unknown;
  tagAssignments?: unknown;
  format?: unknown;
  coverUrl?: unknown;
}

function object(value: unknown): JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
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
  const isbnSeen = new Set(existing.flatMap((book) => bookIsbns(book.tags).map(isbnKey)).filter(Boolean));
  const titleSeen = new Set(existing.map((book) => normalized(book.title) + "|" + normalized(book.platform)));
  const books: ReadoBook[] = [];
  let missingTitles = 0;
  let duplicates = 0;
  library.books.forEach((raw, index) => {
    const book = object(raw);
    const title = text(book.title);
    if (!title) { missingTitles++; return; }
    const authors = Array.isArray(book.authors) ? book.authors.map(text).filter(Boolean).join(", ") : text(book.authors);
    const isbns = Array.isArray(book.identifiers) ? [...new Set(book.identifiers.flatMap((rawId) => {
      const id = object(rawId);
      const isbn = text(id.kind).toLowerCase() === "isbn" ? isbnKey(text(id.value)) : "";
      return isbn ? [isbn] : [];
    }))] : [];
    const titleKey = normalized(title) + "|" + normalized(authors || "Unbekannt");
    if (isbns.some((isbn) => isbnSeen.has(isbn)) || titleSeen.has(titleKey)) {
      duplicates++;
      return;
    }
    isbns.forEach((isbn) => isbnSeen.add(isbn));
    titleSeen.add(titleKey);
    const status: GameStatus = book.status === "completed" ? "finished"
      : book.status === "reading" ? "playing" : book.status === "abandoned" ? "dropped" : "backlog";
    const assigned = Object.keys(object(book.tagAssignments)).flatMap((id) => tags.get(id) ? [tags.get(id)!] : []);
    const categories = parseTags([...assigned, ...(book.status === "wishlist" ? ["Wunschliste"] : [])].join(","));
    const format = /^(ebook|e-book|digital|audiobook)$/i.test(text(book.format)) ? "digital" : "retail";
    const input = withBookIsbns(withCollection(normalizeGameInput({
      title, platform: authors || "Unbekannt", status, format, service: null,
      tags: categories, cover_url: text(book.coverUrl) || null,
    }), "books"), isbns);
    books.push({ row: index + 1, input, isbns });
  });
  return { books, missingTitles, duplicates };
}
