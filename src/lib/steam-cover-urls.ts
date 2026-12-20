/** Alternative Steam artwork for a missing portrait image. */
export function coverCandidates(url: string): string[] {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/^\/steam\/apps\/(\d+)\/library_600x900\.jpg$/);
    if (!match || !["cdn.cloudflare.steamstatic.com", "shared.cloudflare.steamstatic.com", "cdn.akamai.steamstatic.com"].includes(parsed.hostname)) return [url];
    const base = `https://cdn.cloudflare.steamstatic.com/steam/apps/${match[1]}`;
    return [url, `${base}/header.jpg`, `${base}/capsule_616x353.jpg`, `${base}/library_hero.jpg`];
  } catch {
    return [url];
  }
}
