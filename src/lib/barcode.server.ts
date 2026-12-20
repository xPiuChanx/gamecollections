import { cleanProductTitle, normalizeBarcode, productPlatform, type BarcodeHit, type ScannableCollection } from "./barcodes";

interface Product {
  title?: string;
  images?: string[];
}

export async function findBarcodeProducts(code: string, collection: ScannableCollection): Promise<BarcodeHit[]> {
  const normalized = normalizeBarcode(code);
  if (!normalized) throw new Error("Ungültiger Barcode");

  if (collection === "books") {
    if (!/^(978|979)[0-9]{10}$/.test(normalized)) return [];
    const params = new URLSearchParams({ isbn: normalized, fields: "title,author_name,cover_i", limit: "5" });
    const response = await fetch(`https://openlibrary.org/search.json?${params}`, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error("Buchsuche derzeit nicht verfügbar");
    const body = await response.json() as { docs?: { title?: string; author_name?: string[]; cover_i?: number }[] };
    return (body.docs ?? []).flatMap((doc): BarcodeHit[] => doc.title ? [{
      title: doc.title,
      ...(doc.author_name?.length ? { detail: doc.author_name.join(", ") } : {}),
      ...(doc.cover_i ? { cover: `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg?default=false` } : {}),
    }] : []);
  }

  const response = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${normalized}`, {
    headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Produktsuche derzeit nicht verfügbar");
  const body = await response.json() as { items?: Product[]; code?: string };
  if (body.code === "EXCEED_LIMIT" || body.code === "TOO_FAST") throw new Error("Suchlimit erreicht");
  return (body.items ?? []).flatMap((item): BarcodeHit[] => {
    if (!item.title) return [];
    const title = cleanProductTitle(item.title);
    const detail = collection === "games" ? productPlatform(item.title) : "";
    const cover = item.images?.find((url) => url.startsWith("https://"));
    return title ? [{ title, ...(detail ? { detail } : {}), ...(cover ? { cover } : {}) }] : [];
  }).slice(0, 5);
}
