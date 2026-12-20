export interface BookHit {
  key: string;
  title: string;
  authors: string[];
  year?: number;
  cover?: string;
}

export interface FilmHit {
  key: string;
  title: string;
  directors: string[];
  year?: number;
  description?: string;
  cover?: string;
}

/** Only use an unambiguous title and, when available, the stored director. */
export function matchingFilmYear(title: string, director: string, hits: FilmHit[]): string {
  const exact = hits.filter((hit) => normalized(hit.title) === normalized(title) && hit.year);
  const byDirector = director && director !== "Unbekannt" ? exact.filter((hit) =>
    hit.directors.some((name) => normalized(name) === normalized(director))) : exact;
  return byDirector.length === 1 ? String(byDirector[0]!.year) : "";
}

function normalized(value: string): string {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Compare German titles with common ae/oe/ue spellings and punctuation. */
export function bookTitleKey(value: string): string {
  return value.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    .replace(/ß/g, "ss").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function bookTitleScore(title: string, candidate: string): number {
  const wanted = bookTitleKey(title);
  const found = bookTitleKey(candidate);
  if (!wanted || !found) return 0;
  if (wanted === found) return 1000;
  const wantedWords = wanted.split(" ");
  const foundWords = found.split(" ");
  const subtitle = title.split(/\s*[:–—]\s*|\s+-\s+/).slice(1).join(" ");
  if (bookTitleKey(subtitle) === found && foundWords.length >= 3) return 350;
  if (!wantedWords.every((word) => foundWords.includes(word))) return 0;
  return Math.max(1, 500 - (foundWords.length - wantedWords.length));
}

interface GoogleVolume {
  id?: string;
  volumeInfo?: { title?: string; subtitle?: string; authors?: string[]; publishedDate?: string;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string } };
}

export async function searchGoogleBooks(title: string, signal?: AbortSignal): Promise<BookHit[]> {
  const params = new URLSearchParams({ q: title, maxResults: "20", langRestrict: "de", printType: "books" });
  const response = await fetch(`https://www.googleapis.com/books/v1/volumes?${params}`, signal ? { signal } : {});
  if (!response.ok) throw new Error("Google-Books-Suche fehlgeschlagen");
  const data = await response.json() as { items?: GoogleVolume[] };
  return (data.items ?? []).flatMap((volume): BookHit[] => {
    const info = volume.volumeInfo;
    if (!volume.id || !info?.title) return [];
    const image = info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail;
    const cover = image?.replace(/^http:\/\//i, "https://").replace(/&edge=curl/g, "");
    const year = info.publishedDate?.match(/^\d{4}/)?.[0];
    return [{ key: `google:${volume.id}`, title: [info.title, info.subtitle].filter(Boolean).join(": "),
      authors: info.authors ?? [], ...(year ? { year: Number(year) } : {}), ...(cover?.startsWith("https://") ? { cover } : {}) }];
  });
}

interface BookDocument {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
}

async function searchOpenLibraryBooks(title: string, signal?: AbortSignal): Promise<BookHit[]> {
  const params = new URLSearchParams({
    title, fields: "key,title,author_name,first_publish_year,cover_i", limit: "10",
  });
  const response = await fetch(`https://openlibrary.org/search.json?${params}`, signal ? { signal } : {});
  if (!response.ok) throw new Error("Buchsuche fehlgeschlagen");
  const data = await response.json() as { docs?: BookDocument[] };
  const hits = (data.docs ?? []).filter((doc) => doc.key && doc.title).map((doc): BookHit => ({
    key: doc.key,
    title: doc.title,
    authors: doc.author_name ?? [],
    ...(doc.first_publish_year ? { year: doc.first_publish_year } : {}),
    ...(doc.cover_i ? { cover: `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg?default=false` } : {}),
  }));
  const wanted = normalized(title);
  return [...hits.filter((hit) => normalized(hit.title) === wanted),
    ...hits.filter((hit) => normalized(hit.title) !== wanted)];
}

export async function searchBooks(title: string, signal?: AbortSignal): Promise<BookHit[]> {
  const results = await Promise.allSettled([searchOpenLibraryBooks(title, signal), searchGoogleBooks(title, signal)]);
  if (signal?.aborted) return [];
  const hits = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  const mainTitle = title.split(/\s*[:–—]\s*|\s+-\s+/)[0]?.trim();
  if (mainTitle && mainTitle !== title && !hits.some((hit) => bookTitleScore(title, hit.title) > 0 && hit.cover)) {
    const subtitle = title.slice(mainTitle.length).replace(/^[\s:–—-]+/, "").trim();
    try { hits.push(...await searchGoogleBooks(subtitle || mainTitle, signal)); } catch { /* Other results remain usable. */ }
  }
  if (!signal?.aborted && !hits.some((hit) => bookTitleScore(title, hit.title) > 0 && hit.cover)) {
    try { hits.push(...await searchDnbBooks({ data: title })); } catch { /* Other catalogues remain usable. */ }
  }
  if (signal?.aborted) return [];
  if (!hits.length && results.every((result) => result.status === "rejected")) throw new Error("Buchsuche fehlgeschlagen");
  return hits.sort((a, b) => bookTitleScore(title, b.title) - bookTitleScore(title, a.title) ||
    Number(Boolean(b.cover)) - Number(Boolean(a.cover)));
}

const CONSOLE_MANUFACTURERS: [RegExp, string][] = [
  [/^(playstation|ps\s*[1-5]|psone|psp|ps\s*vita)\b/i, "Sony"],
  [/^(xbox|x\s*360)\b/i, "Microsoft"],
  [/^(nintendo|switch|game\s*boy|gamecube|super\s*nintendo|snes|nes|n64|wii|nds|3ds)\b/i, "Nintendo"],
  [/^(sega|dreamcast|mega\s*drive|master\s*system|saturn|genesis)\b/i, "Sega"],
  [/^steam\s*deck\b/i, "Valve"],
  [/^atari\b/i, "Atari"],
];

interface Entity {
  labels?: Record<string, { value: string }>;
  claims?: Record<string, { mainsnak?: { datavalue?: { value?: { id?: string; time?: string } } } }[]>;
}

async function wikidata(params: Record<string, string>, signal?: AbortSignal) {
  const query = new URLSearchParams({ ...params, format: "json", origin: "*" });
  const response = await fetch(`https://www.wikidata.org/w/api.php?${query}`, signal ? { signal } : {});
  if (!response.ok) throw new Error("Wikidata-Suche fehlgeschlagen");
  return await response.json() as {
    search?: { id: string; label?: string; description?: string }[];
    entities?: Record<string, Entity>;
  };
}

export async function searchFilms(title: string, signal?: AbortSignal): Promise<FilmHit[]> {
  const search = await wikidata({
    action: "wbsearchentities", search: title, language: "de", uselang: "de", limit: "10", type: "item",
  }, signal);
  const results = [...(search.search ?? [])];
  if (results.length < 5) {
    const english = await wikidata({
      action: "wbsearchentities", search: title, language: "en", uselang: "de", limit: "10", type: "item",
    }, signal);
    for (const hit of english.search ?? []) {
      if (!results.some((existing) => existing.id === hit.id)) results.push(hit);
    }
  }
  if (!results.length) return [];
  const details = await wikidata({
    action: "wbgetentities", ids: results.map((hit) => hit.id).join("|"), props: "claims",
  }, signal);
  const films = results.flatMap((hit): FilmHit[] => {
    const claims = details.entities?.[hit.id]?.claims;
    const isFilm = /film|movie|motion picture/i.test(hit.description ?? "") ||
      (claims?.["P31"] ?? []).some((claim) => claim.mainsnak?.datavalue?.value?.id === "Q11424");
    if (!isFilm) return [];
    const directorIds = (claims?.["P57"] ?? []).flatMap((claim) => {
      const id = claim.mainsnak?.datavalue?.value?.id;
      return id ? [id] : [];
    });
    if (!hit.label) return [];
    const time = claims?.["P577"]?.[0]?.mainsnak?.datavalue?.value?.time;
    const year = time?.match(/^\+(\d{4})/)?.[1];
    const poster: unknown = claims?.["P3383"]?.[0]?.mainsnak?.datavalue?.value;
    if (!directorIds.length && typeof poster !== "string") return [];
    return [{
      key: hit.id, title: hit.label, directors: directorIds,
      ...(year ? { year: Number(year) } : {}),
      ...(hit.description ? { description: hit.description } : {}),
      ...(typeof poster === "string" ? {
        cover: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(poster)}?width=330`,
      } : {}),
    }];
  });
  if (!films.length) return [];
  const ids = [...new Set(films.flatMap((film) => film.directors))];
  const labels = ids.length ? await wikidata({
    action: "wbgetentities", ids: ids.join("|"), props: "labels", languages: "de|en",
  }, signal) : { entities: {} as Record<string, Entity> };
  const wanted = normalized(title);
  return films.map((film) => ({
    ...film,
    directors: film.directors.map((id) =>
      labels.entities?.[id]?.labels?.["de"]?.value ?? labels.entities?.[id]?.labels?.["en"]?.value ?? "",
    ).filter(Boolean),
  })).sort((a, b) => Number(normalized(b.title) === wanted) - Number(normalized(a.title) === wanted));
}

export async function searchConsoleManufacturer(title: string, signal?: AbortSignal): Promise<string> {
  const known = CONSOLE_MANUFACTURERS.find(([pattern]) => pattern.test(title.trim()));
  if (known) return known[1];
  const search = await wikidata({
    action: "wbsearchentities", search: title, language: "de", uselang: "de", limit: "5", type: "item",
  }, signal);
  const ids = (search.search ?? []).filter((hit) => normalized(hit.label ?? "") === normalized(title))
    .map((hit) => hit.id);
  if (!ids.length) return "";
  const entities = await wikidata({
    action: "wbgetentities", ids: ids.join("|"), props: "claims",
  }, signal);
  const makers = [...new Set(Object.values(entities.entities ?? {}).flatMap((entity) =>
    (entity.claims?.["P176"] ?? []).flatMap((claim) => {
      const id = claim.mainsnak?.datavalue?.value?.id;
      return id ? [id] : [];
    })))];
  if (!makers.length) return "";
  const labels = await wikidata({
    action: "wbgetentities", ids: makers.join("|"), props: "labels", languages: "de|en",
  }, signal);
  return [...new Set(makers.flatMap((id) => {
    const label = labels.entities?.[id]?.labels;
    const name = label?.["de"]?.value ?? label?.["en"]?.value;
    return name ? [name] : [];
  }))].join(", ");
}
import { searchDnbBooks } from "./dnb.functions";

