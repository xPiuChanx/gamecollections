import { visibleTags, type CollectionType } from "./collections";
import { countFacet, filterGames, filterValues, type Facet, type Game, type GameFilters } from "./games";

type FacetKey = "platform" | "status" | "format" | "service" | "tag";

/** Count each option after applying every other active filter. */
export function collectionFacets(games: Game[], filters: GameFilters, category: CollectionType) {
  const effective = category === "consoles" ? { ...filters, format: undefined, status: undefined } : filters;
  function facet(key: FacetKey, pick: (game: Game) => string | string[] | null): Facet[] {
    const matching = filterGames(games, { ...effective, [key]: undefined });
    const counts = countFacet(matching, pick);
    const present = new Set(counts.map((entry) => entry.value));
    for (const value of filterValues(effective[key])) {
      if (!present.has(value)) {
        counts.push({ value, count: 0 });
        present.add(value);
      }
    }
    return counts;
  }
  return {
    platform: facet("platform", (game) => game.platform),
    status: facet("status", (game) => game.status),
    format: facet("format", (game) => game.format),
    service: facet("service", (game) => game.service),
    tag: facet("tag", (game) => visibleTags(game.tags)),
  };
}
