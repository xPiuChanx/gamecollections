export interface CoverHit {
  title: string;
  url: string;
}

/** Accept a direct web address for a manually supplied cover. */
export function parseCoverUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname
      ? url.href
      : null;
  } catch {
    return null;
  }
}

const ENDPOINT = "https://en.wikipedia.org/w/api.php";

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Moves pages whose title equals the game title to the front, keeping the search order otherwise. */
export function rankCoverHits(title: string, hits: CoverHit[]): CoverHit[] {
  const wanted = normalize(title);
  const exact = hits.filter((hit) => normalize(hit.title) === wanted);
  const rest = hits.filter((hit) => normalize(hit.title) !== wanted);
  return [...exact, ...rest];
}

interface WikiPage {
  index?: number;
  title?: string;
  thumbnail?: { source?: string };
}

/** Looks up box art for a game title on Wikipedia; best match first. */
export async function searchCovers(title: string, signal?: AbortSignal): Promise<CoverHit[]> {
  return searchCoversFor(title, "video game", signal);
}

export async function searchCoversFor(title: string, kind: string, signal?: AbortSignal): Promise<CoverHit[]> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    generator: "search",
    gsrsearch: `${title} ${kind}`,
    gsrlimit: "8",
    prop: "pageimages",
    piprop: "thumbnail",
    pithumbsize: "330",
    pilicense: "any",
  });
  const response = await fetch(`${ENDPOINT}?${params.toString()}`, signal ? { signal } : {});
  if (!response.ok) throw new Error(`Cover search failed: ${response.status}`);
  const body = (await response.json()) as { query?: { pages?: Record<string, WikiPage> } };
  const pages = Object.values(body.query?.pages ?? {}).sort(
    (a, b) => (a.index ?? 0) - (b.index ?? 0),
  );
  const hits: CoverHit[] = [];
  for (const page of pages) {
    const url = page.thumbnail?.source;
    // Logos and diagrams are SVGs; box art never is.
    if (!page.title || !url?.startsWith("https://") || url.includes(".svg")) continue;
    hits.push({ title: page.title, url });
  }
  return rankCoverHits(title, hits).slice(0, 5);
}
