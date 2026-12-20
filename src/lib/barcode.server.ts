import { cleanProductTitle, normalizeBarcode, productPlatform, type BarcodeHit, type ScannableCollection } from "./barcodes";
import { searchConsoleManufacturer, searchFilms } from "./collection-lookup";
import { bookTitleKey } from "./collection-lookup";

interface Product {
  title?: string;
  images?: string[];
}

export async function findBarcodeProducts(code: string, collection: ScannableCollection): Promise<BarcodeHit[]> {
  const normalized = normalizeBarcode(code);
  if (!normalized) throw new Error("Ungültiger Barcode");

  if (collection === "books" && /^(978|979)[0-9]{10}$/.test(normalized)) {
    const coverUrl = `https://covers.openlibrary.org/b/isbn/${normalized}-L.jpg?default=false`;
    let editionCover = false;
    try {
      const response = await fetch(coverUrl, { method: "HEAD", signal: AbortSignal.timeout(6000) });
      editionCover = response.ok && (response.headers.get("content-type") ?? "").startsWith("image/");
    } catch { /* Continue with the catalogues. */ }
    let hits: BarcodeHit[] = [];
    try {
      const params = new URLSearchParams({ isbn: normalized, fields: "title,author_name,cover_i", limit: "5" });
      const response = await fetch(`https://openlibrary.org/search.json?${params}`, { signal: AbortSignal.timeout(8000) });
      if (response.ok) {
        const body = await response.json() as { docs?: { title?: string; author_name?: string[]; cover_i?: number }[] };
        hits = (body.docs ?? []).flatMap((doc): BarcodeHit[] => doc.title ? [{
          title: doc.title, isbn: normalized,
          ...(doc.author_name?.length ? { detail: doc.author_name.join(", ") } : {}),
          ...(editionCover ? { cover: coverUrl } : doc.cover_i ? { cover: `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg?default=false` } : {}),
        }] : []);
      }
    } catch { /* Try the German catalogue if Open Library is unavailable. */ }
    if (editionCover && hits.length) return hits;
    try {
      const { searchDnb } = await import("./dnb.server");
      const books = await searchDnb(normalized, normalized);
      if (books.length) return books.map((book) => ({ title: book.title, isbn: normalized,
        ...(book.authors.length ? { detail: book.authors.join(", ") } : {}), ...(book.cover ? { cover: book.cover } : {}) }));
    } catch { /* Keep any Open Library result. */ }
    return hits;
  }

  const response = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${normalized}`, {
    headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Produktsuche derzeit nicht verfügbar");
  const body = await response.json() as { items?: Product[]; code?: string };
  if (body.code === "EXCEED_LIMIT" || body.code === "TOO_FAST") throw new Error("Suchlimit erreicht");
  const hits = (body.items ?? []).flatMap((item): BarcodeHit[] => {
    if (!item.title) return [];
    const title = cleanProductTitle(item.title);
    const detail = collection === "games" ? productPlatform(item.title) : "";
    const cover = item.images?.find((url) => url.startsWith("https://"));
    return title ? [{ title, ...(detail ? { detail } : {}), ...(cover ? { cover } : {}) }] : [];
  }).slice(0, 5);
  if (collection === "consoles") {
    return Promise.all(hits.map(async (hit) => {
      try {
        const detail = await searchConsoleManufacturer(hit.title, AbortSignal.timeout(6000));
        return detail ? { ...hit, detail } : hit;
      } catch { return hit; }
    }));
  }
  if (collection === "films") {
    return Promise.all(hits.map(async (hit) => {
      try {
        const films = await searchFilms(hit.title, AbortSignal.timeout(6000));
        const film = films.find((entry) => bookTitleKey(entry.title) === bookTitleKey(hit.title));
        return film ? { ...hit, ...(film.directors.length ? { detail: film.directors.join(", ") } : {}),
          ...(film.year ? { year: String(film.year) } : {}), ...(!hit.cover && film.cover ? { cover: film.cover } : {}) } : hit;
      } catch { return hit; }
    }));
  }
  return hits;
}
