import { COLLECTIONS, collectionOf, collectionStatus, collectionStatusLabel, collectionStatuses, type CollectionType } from "./collections";
import type { Game } from "./games";

const OWNERSHIP_LABELS: Record<CollectionType, string> = {
  games: "Spiele im Besitz",
  consoles: "Konsolen im Besitz",
  books: "Bücher im Besitz",
  films: "Filme im Besitz",
};

export function collectionStats(items: readonly Game[], category: CollectionType) {
  const entries = items.filter((item) => collectionOf(item.tags) === category);
  const statuses = category === "consoles" ? [] : collectionStatuses(category).map((status) => ({
    value: status.value,
    label: collectionStatusLabel(status.value, category),
    count: entries.filter((entry) => collectionStatus(entry.status, category) === status.value).length,
  }));
  const makerNames = category === "consoles"
    ? [...new Set(entries.map((entry) => entry.platform).filter((name) =>
      name.trim() && name.trim().toLocaleLowerCase("de") !== "unbekannt"))] : [];
  const makers = category === "consoles"
    ? new Set(makerNames.map((name) => name.trim().toLocaleLowerCase("de"))).size : null;
  return {
    category,
    label: COLLECTIONS.find((entry) => entry.value === category)!.label,
    ownershipLabel: OWNERSHIP_LABELS[category],
    total: entries.length,
    played: category === "games" ? entries.filter((entry) => entry.status !== "backlog").length : null,
    statuses,
    makers,
    makerNames,
  };
}
