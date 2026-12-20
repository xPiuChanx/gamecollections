import type { BookHit } from "./collection-lookup";

function xmlText(value: string): string {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, entity: string) => {
    const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
    if (entity.startsWith("#x")) return String.fromCodePoint(parseInt(entity.slice(2), 16));
    if (entity.startsWith("#")) return String.fromCodePoint(Number(entity.slice(1)));
    return named[entity.toLowerCase()] ?? whole;
  }).trim();
}

/** Read the Dublin Core records returned by the DNB catalogue. */
export function parseDnbRecords(xml: string): (BookHit & { isbn?: string })[] {
  const records = [...xml.matchAll(/<(?:[\w-]+:)?recordData\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?recordData>/gi)];
  return records.flatMap((record, index) => {
    const body = record[1] ?? "";
    const field = (name: string) => [...body.matchAll(new RegExp(`<dc:${name}\\b[^>]*>([\\s\\S]*?)<\\/dc:${name}>`, "gi"))]
      .map((match) => xmlText(match[1] ?? ""));
    const title = field("title")[0]?.split(/\s+\/\s+/)[0]?.trim();
    if (!title) return [];
    const identifiers = field("identifier").join(" ");
    const isbn = identifiers.match(/(?:97[89][\s-]?(?:\d[\s-]?){9}\d)/)?.[0]?.replace(/[\s-]/g, "");
    const key = identifiers.match(/https?:\/\/d-nb\.info\/\w+/)?.[0] ?? `dnb:${isbn ?? index}`;
    return [{ key, title, authors: field("creator"), ...(isbn ? { isbn } : {}) }];
  });
}

export async function searchDnb(title: string, isbn?: string): Promise<BookHit[]> {
  async function search(term: string) {
    const query = term.replace(/["\\]/g, " ").replace(/\s+/g, " ").trim();
    const params = new URLSearchParams({ version: "1.1", operation: "searchRetrieve", query: isbn ? `isbn=${isbn}` : `tit="${query}"`,
      recordSchema: "oai_dc", maximumRecords: "10" });
    const response = await fetch(`https://services.dnb.de/sru/dnb?${params}`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("DNB-Suche fehlgeschlagen");
    return parseDnbRecords(await response.text());
  }
  let records = await search(title);
  const mainTitle = title.split(/\s*[:–—]\s*|\s+-\s+/)[0]?.trim();
  if (!isbn && !records.length && mainTitle && mainTitle !== title) records = await search(mainTitle);
  return Promise.all(records.map(async ({ isbn, ...book }) => {
    if (!isbn) return book;
    const cover = `https://portal.dnb.de/opac/mvb/cover?isbn=${isbn}`;
    try {
      const image = await fetch(cover, { method: "HEAD", signal: AbortSignal.timeout(3500) });
      if (image.ok && image.headers.get("content-type")?.startsWith("image/")) return { ...book, cover };
    } catch { /* Leave unavailable covers out of the results. */ }
    return book;
  }));
}
