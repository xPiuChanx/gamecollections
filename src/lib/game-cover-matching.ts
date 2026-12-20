function normalizeTitle(title: string): string {
  return title.toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Match complete words so a related but different game is less likely to win. */
export function titleMatchScore(title: string, candidate: string): number {
  const wanted = normalizeTitle(title);
  const found = normalizeTitle(candidate);
  if (!wanted || !found) return 0;
  if (wanted === found) return 1000;
  const words = wanted.split(" ").filter((word) => !["the", "a", "an"].includes(word));
  const candidateWords = new Set(found.split(" "));
  if (!words.length || !words.every((word) => candidateWords.has(word))) return 0;
  return Math.max(1, 500 - Math.abs(candidateWords.size - words.length));
}
