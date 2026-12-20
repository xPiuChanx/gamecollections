import { bookTitleScore, searchBooks, searchFilms, type BookHit, type FilmHit } from "./collection-lookup";
import { searchCoversFor, type CoverHit } from "./covers";
import { titleMatchScore } from "./game-cover-matching";

type CoverKind = "book" | "film";

function matchesKind(title: string, kind: CoverKind): boolean {
  const qualifier = title.match(/\(([^)]*)\)\s*$/)?.[1] ?? "";
  return kind === "book"
    ? !/\b(film|movie|television|series|video game)\b/i.test(qualifier)
    : !/\b(book|novel|poem)\b/i.test(qualifier);
}

/** Prefer a matching Wikipedia image before consulting the category's catalogue. */
export async function preferWikipediaCovers(
  title: string, kind: CoverKind, fallback: () => Promise<CoverHit[]>, signal?: AbortSignal,
): Promise<CoverHit[]> {
  const matches = (hits: CoverHit[]) => hits.filter((hit) =>
    matchesKind(hit.title, kind) && (kind === "book" ? bookTitleScore(title, hit.title) : titleMatchScore(title, hit.title)) > 0,
  );
  try {
    const wiki = matches(await searchCoversFor(title, kind, signal));
    if (signal?.aborted) return [];
    if (wiki.length) return wiki;
  } catch (error) {
    if (signal?.aborted) throw error;
  }
  if (signal?.aborted) return [];
  return matches(await fallback());
}

export function bookCoverHits(books: BookHit[]): CoverHit[] {
  return books.flatMap((book) => book.cover ? [{ title: book.title, url: book.cover }] : []);
}

export function filmCoverHits(films: FilmHit[]): CoverHit[] {
  return films.flatMap((film) => film.cover ? [{ title: film.title, url: film.cover }] : []);
}

export function searchBookCovers(title: string, signal?: AbortSignal) {
  return preferWikipediaCovers(title, "book", async () => bookCoverHits(await searchBooks(title, signal)), signal);
}

export function searchFilmCovers(title: string, signal?: AbortSignal) {
  return preferWikipediaCovers(title, "film", async () => filmCoverHits(await searchFilms(title, signal)), signal);
}
