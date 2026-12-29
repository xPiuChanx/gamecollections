import { bookEans, bookIsbns, collectionOf } from "./collections";
import { bookTitleScore } from "./collection-lookup";
import { lookupBarcode } from "./barcode.functions";
import { searchFilmCovers } from "./collection-covers";
import { imageLoads, searchVerifiedBookCover } from "./verified-book-cover";
import { searchCoversFor } from "./covers";
import { searchGameCovers } from "./game-covers";
import type { GameInput } from "./games";
import { coverCandidates } from "./steam-cover-urls";
import { resolveSteamImportCovers } from "./steam.functions";

export interface CoverProgress {
  done: number;
  total: number;
  found: number;
}

/** Resolve the Steam artwork before saving imported rows. */
export async function prepareSteamImportCovers(rows: readonly GameInput[]): Promise<GameInput[]> {
  const result = rows.map((row) => ({ ...row }));
  const pending = result.flatMap((row, index) => row.service === "Steam" && row.cover_url &&
    /^https:\/\/cdn\.cloudflare\.steamstatic\.com\/steam\/apps\/\d+\/library_600x900\.jpg$/.test(row.cover_url) &&
    coverCandidates(row.cover_url).length > 1 ? [index] : []);
  for (let start = 0; start < pending.length; start += 20) {
    const batch = pending.slice(start, start + 20);
    try {
      const covers = await resolveSteamImportCovers({ data: batch.map((index) => result[index]!.cover_url!) });
      batch.forEach((index, offset) => { result[index]!.cover_url = covers[offset] ?? null; });
    } catch {
      // The display can still try alternative artwork if the lookup is unavailable.
    }
  }
  return result;
}

/** Prefer the edition's barcode when looking for a book cover. */
export async function findBookCoverByIdentifiers(game: GameInput, signal?: AbortSignal): Promise<string | null> {
  const isbns = bookIsbns(game.tags);
  const codes = [...isbns, ...bookEans(game.tags)];
  for (const code of codes.slice(0, 4)) {
    if (signal?.aborted) return null;
    try {
      const hits = await lookupBarcode({ data: { code, collection: "books" } });
      if (signal?.aborted) return null;
      const hit = hits.find((entry) => entry.cover && (isbns.includes(code) || bookTitleScore(game.title, entry.title) > 0));
      if (hit?.cover) return hit.cover;
    } catch { /* Continue with the next identifier or title search. */ }
  }
  return null;
}

/** Search while leaving the imported title itself unchanged. */
export async function findImportCover(game: GameInput, signal?: AbortSignal): Promise<string | null> {
  const title = game.title.replace(/^[^\p{L}\p{N}]+/u, "").trim();
  if (!title) return null;
  const category = collectionOf(game.tags);
  if (category === "books") {
    const cover = await findBookCoverByIdentifiers(game, signal);
    if (cover && cover !== game.cover_url && await imageLoads(cover, signal)) return cover;
    if (signal?.aborted) return null;
    return searchVerifiedBookCover(title, game.platform, signal, game.cover_url);
  }
  if (category === "films") {
    return (await searchFilmCovers(title, signal))[0]?.url ?? null;
  }
  const hits = category === "consoles"
    ? await searchCoversFor(title, "video game console", signal)
    : await searchGameCovers(title, game.platform, signal);
  return hits[0]?.url ?? null;
}

/** Keep supplied covers and continue importing even when an online lookup fails. */
export async function addImportCovers(
  rows: readonly GameInput[],
  onProgress: (progress: CoverProgress) => void,
  findCover: (game: GameInput, signal?: AbortSignal) => Promise<string | null> = findImportCover,
  preferBookIdentifiers = false,
  retryExisting = false,
): Promise<{ rows: GameInput[]; found: number; missing: number }> {
  const result = rows.map((row) => ({ ...row }));
  const pending = result.flatMap((row, index) => retryExisting || !row.cover_url || (preferBookIdentifiers &&
    collectionOf(row.tags) === "books" && (bookIsbns(row.tags).length || bookEans(row.tags).length)) ? [index] : []);
  let next = 0;
  let done = 0;
  let found = 0;
  const total = pending.length;
  onProgress({ done, total, found });

  async function worker() {
    while (next < total) {
      const index = pending[next++]!;
      const row = result[index]!;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), collectionOf(row.tags) === "books" ? 45000 : 15000);
      try {
        const cover = row.cover_url && preferBookIdentifiers
          ? await findBookCoverByIdentifiers(row, controller.signal)
          : await findCover(row, controller.signal);
        if (cover && cover !== row.cover_url) {
          row.cover_url = cover;
          found++;
        }
      } catch {
        // A failed lookup must not discard the spreadsheet row.
      } finally {
        clearTimeout(timeout);
        done++;
        onProgress({ done, total, found });
      }
      if (next < total) await new Promise<void>((resolve) => setTimeout(resolve, 250));
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, total) }, () => worker()));
  return { rows: result, found, missing: result.filter((row) => !row.cover_url).length };
}
