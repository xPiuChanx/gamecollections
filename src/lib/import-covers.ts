import { collectionOf } from "./collections";
import { searchBooks, searchFilms } from "./collection-lookup";
import { searchCoversFor } from "./covers";
import { searchGameCovers } from "./game-covers";
import type { GameInput } from "./games";

export interface CoverProgress {
  done: number;
  total: number;
  found: number;
}

/** Search using the title while leaving the imported title itself unchanged. */
export async function findImportCover(game: GameInput, signal?: AbortSignal): Promise<string | null> {
  const title = game.title.replace(/^[^\p{L}\p{N}]+/u, "").trim();
  if (!title) return null;
  const category = collectionOf(game.tags);
  if (category === "books") {
    try {
      const books = await searchBooks(title, signal);
      if (books[0]?.cover) return books[0].cover;
    } catch (error) {
      if (signal?.aborted) throw error;
    }
    return (await searchCoversFor(title, "book", signal))[0]?.url ?? null;
  }
  if (category === "films") {
    try {
      const films = await searchFilms(title, signal);
      if (films[0]?.cover) return films[0].cover;
    } catch (error) {
      if (signal?.aborted) throw error;
    }
    return (await searchCoversFor(title, "film", signal))[0]?.url ?? null;
  }
  const hits = category === "consoles"
    ? await searchCoversFor(title, "video game console", signal)
    : (await searchGameCovers(title, game.platform, signal)).hits;
  return hits[0]?.url ?? null;
}

/** Keep supplied covers and continue importing even when an online lookup fails. */
export async function addImportCovers(
  rows: readonly GameInput[],
  onProgress: (progress: CoverProgress) => void,
  findCover: (game: GameInput, signal?: AbortSignal) => Promise<string | null> = findImportCover,
): Promise<{ rows: GameInput[]; found: number; missing: number }> {
  const result = rows.map((row) => ({ ...row }));
  const pending = result.flatMap((row, index) => row.cover_url ? [] : [index]);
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
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const cover = await findCover(row, controller.signal);
        if (cover) {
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
  return { rows: result, found, missing: total - found };
}
