import { STATUSES, type GameInput, type GameStatus } from "./games";
import { splitBookCodes } from "./book-identifiers";
import { isLoanMetadata } from "./collection-loans";

export const COLLECTIONS = [
  { value: "games", label: "Videospiele", singular: "Videospiel", detail: "Plattform" },
  { value: "consoles", label: "Konsolen", singular: "Konsole", detail: "Hersteller" },
  { value: "books", label: "Bücher", singular: "Buch", detail: "Autor" },
  { value: "films", label: "Filme", singular: "Film", detail: "Regie" },
] as const;

export type CollectionType = (typeof COLLECTIONS)[number]["value"];
const PREFIX = "__spielregal_collection:";
const YEAR_PREFIX = "__spielregal_film_year:";
const ISBN_PREFIX = "__spielregal_isbn:";
const EAN_PREFIX = "__spielregal_ean:";

// Keep existing games unchanged and store the category in the existing tags column.
export function collectionOf(tags: readonly string[]): CollectionType {
  for (const tag of tags) {
    if (!tag.startsWith(PREFIX)) continue;
    const type = COLLECTIONS.find((item) => item.value === tag.slice(PREFIX.length));
    if (type) return type.value;
  }
  return "games";
}

export function visibleTags(tags: readonly string[]): string[] {
  return tags.filter((tag) => !tag.startsWith(PREFIX) && !tag.startsWith(YEAR_PREFIX) && !tag.startsWith(ISBN_PREFIX) && !tag.startsWith(EAN_PREFIX) && !isLoanMetadata(tag));
}

export function bookEans(tags: readonly string[]): string[] {
  return splitBookCodes(tags.filter((tag) => tag.startsWith(EAN_PREFIX)).map((tag) => tag.slice(EAN_PREFIX.length))).eans;
}

export function withBookEans(input: GameInput, eans: readonly string[]): GameInput {
  const tags = input.tags.filter((tag) => !tag.startsWith(EAN_PREFIX));
  const codes = splitBookCodes(eans);
  return { ...input, tags: [...tags, ...codes.eans.map((ean) => EAN_PREFIX + ean)] };
}

export function bookIsbns(tags: readonly string[]): string[] {
  return tags.filter((tag) => tag.startsWith(ISBN_PREFIX)).map((tag) => tag.slice(ISBN_PREFIX.length))
    .filter((isbn) => /^(?:\d{13}|\d{9}[\dX])$/.test(isbn));
}

export function withBookIsbns(input: GameInput, isbns: readonly string[]): GameInput {
  const tags = input.tags.filter((tag) => !tag.startsWith(ISBN_PREFIX));
  const clean = [...new Set(isbns.map((isbn) => isbn.replace(/[\s-]/g, "").toUpperCase())
    .filter((isbn) => /^(?:\d{13}|\d{9}[\dX])$/.test(isbn)))];
  return { ...input, tags: [...tags, ...clean.map((isbn) => ISBN_PREFIX + isbn)] };
}

export function filmYear(tags: readonly string[]): string {
  return tags.find((tag) => tag.startsWith(YEAR_PREFIX) && /^[0-9]{4}$/.test(tag.slice(YEAR_PREFIX.length)))?.slice(YEAR_PREFIX.length) ?? "";
}

export function withFilmYear(input: GameInput, year: string): GameInput {
  const tags = input.tags.filter((tag) => !tag.startsWith(YEAR_PREFIX));
  return { ...input, tags: /^[0-9]{4}$/.test(year.trim()) ? [...tags, YEAR_PREFIX + year.trim()] : tags };
}

export function withCollection(input: GameInput, collection: CollectionType): GameInput {
  const tags = visibleTags(input.tags);
  const result = { ...input, tags: collection === "games" ? tags : [...tags, PREFIX + collection] };
  if (collection === "books") return withBookEans(withBookIsbns(result, bookIsbns(input.tags)), bookEans(input.tags));
  return collection === "films" ? withFilmYear(result, filmYear(input.tags)) : result;
}

export function collectionStatus(status: GameStatus, collection: CollectionType): GameStatus {
  return collection === "films" && status === "playing" ? "backlog" : status;
}

export function collectionStatuses(collection: CollectionType) {
  return STATUSES.filter((status) => collection !== "films" || status.value !== "playing");
}

export function collectionStatusLabel(status: GameStatus, collection: CollectionType): string {
  if (collection === "books") {
    return { backlog: "Ungelesen", playing: "Am Lesen", finished: "Gelesen", dropped: "Abgebrochen" }[status] ?? status;
  }
  if (collection === "films") {
    return { backlog: "Ungesehen", playing: "Ungesehen", finished: "Gesehen", dropped: "Abgebrochen" }[status] ?? status;
  }
  if (collection === "consoles") {
    return { backlog: "Geplant", playing: "In Gebrauch", finished: "In Sammlung", dropped: "Abgegeben" }[status] ?? status;
  }
  return { backlog: "Ungespielt", playing: "Läuft gerade", finished: "Durchgespielt", dropped: "Abgebrochen" }[status] ?? status;
}
