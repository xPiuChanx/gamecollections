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
    label: collectionStatusLabel(status.value, category),
    count: entries.filter((entry) => collectionStatus(entry.status, category) === status.value).length,
  }));
  const makers = category === "consoles"
    ? new Set(entries.map((entry) => entry.platform.trim().toLocaleLowerCase("de"))
      .filter((name) => name && name !== "unbekannt")).size : null;
  return {
    category,
    label: COLLECTIONS.find((entry) => entry.value === category)!.label,
    ownershipLabel: OWNERSHIP_LABELS[category],
    total: entries.length,
    played: category === "games" ? entries.filter((entry) => entry.status !== "backlog").length : null,
    statuses,
    makers,
  };
}
