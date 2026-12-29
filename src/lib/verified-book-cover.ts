import { bookTitleKey, bookTitleScore, searchBooks, type BookHit } from "./collection-lookup";
import { searchDnbBooks } from "./dnb.functions";
import { searchCoversFor } from "./covers";

/** Match names even when a catalogue writes the surname first. */
export function bookAuthorMatches(author: string, names: string[]): boolean {
  const wanted = bookTitleKey(author).split(" ").filter((word) => word.length > 1);
  if (!wanted.length || author === "Unbekannt") return true;
  return names.some((name) => {
    const words = new Set(bookTitleKey(name).split(" "));
    return wanted.every((word) => words.has(word)) ||
      (words.size >= 2 && [...words].every((word) => wanted.includes(word)));
  });
}

/** Check the same image loading path used by the cover display. */
export function imageLoads(url: string, signal?: AbortSignal): Promise<boolean> {
  if (typeof Image === "undefined" || signal?.aborted || !url.startsWith("https://")) return Promise.resolve(false);
  return new Promise((resolve) => {
    const image = new Image();
    let finished = false;
    const finish = (ok: boolean) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      image.onload = null;
      image.onerror = null;
      resolve(ok);
    };
    const abort = () => finish(false);
    const timer = setTimeout(abort, 5000);
    image.referrerPolicy = "no-referrer";
    image.onload = () => finish(image.naturalWidth > 1 && image.naturalHeight > 1);
    image.onerror = abort;
    signal?.addEventListener("abort", abort, { once: true });
    image.src = url;
  });
}

export async function searchVerifiedBookCover(
  title: string, author: string, signal?: AbortSignal, exclude?: string | null,
): Promise<string | null> {
  const seen = new Set<string>(exclude ? [exclude] : []);
  async function tryBooks(books: BookHit[]) {
    const ranked = books.filter((book) => book.cover && bookTitleScore(title, book.title) >= 350 &&
      bookAuthorMatches(author, book.authors))
      .sort((a, b) => bookTitleScore(title, b.title) - bookTitleScore(title, a.title));
    for (const book of ranked.slice(0, 6)) {
      if (signal?.aborted) return null;
      const url = book.cover!;
      if (seen.has(url)) continue;
      seen.add(url);
      if (await imageLoads(url, signal)) return url;
    }
    return null;
  }
  const subtitle = title.split(/\s*[:–—]\s*|\s+-\s+/).slice(1).join(" ").trim();
  const queries = [...new Set([title, ...(subtitle.length >= 4 ? [subtitle] : [])])];
  for (const query of queries) {
    if (signal?.aborted) return null;
    try {
      const found = await tryBooks(await searchBooks(query, signal));
      if (found) return found;
    } catch { /* Try the German catalogue next. */ }
  }
  for (const query of queries) {
    if (signal?.aborted) return null;
    try {
      const found = await tryBooks(await searchDnbBooks({ data: query }));
      if (found) return found;
    } catch { /* Try Wikipedia as a last resort. */ }
  }
  if (signal?.aborted) return null;
  try {
    const hits = await searchCoversFor(title, "book", signal);
    for (const hit of hits) {
      if (signal?.aborted) break;
      if (bookTitleScore(title, hit.title) >= 350 && !seen.has(hit.url) && await imageLoads(hit.url, signal)) return hit.url;
    }
  } catch { /* No usable cover was found. */ }
  return null;
}
