/** Normalize the PlayStation platform names used by the collection and the store. */
export function playstationPlatform(value: string): string | null {
  const text = value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const match = text.match(/\b(?:play\s*station|ps)\s*(vita|[1-5]|p|vr2?)?\b/);
  if (!match) return null;
  return match[1] ? `ps${match[1]}` : "playstation";
}
