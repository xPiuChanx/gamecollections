import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { BookOpen, ChevronDown, Clapperboard, Gamepad2, LockKeyhole, Monitor, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { DebouncedTitleSearch } from "@/components/debounced-title-search";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GameCover } from "@/components/game-cover";
import { VirtualCollectionList } from "@/components/virtual-collection-list";
import { sharedCollectionQuery } from "@/lib/collection-sharing";
import { collectionStats } from "@/lib/collection-stats";
import { loanInfo, type LoanType } from "@/lib/collection-loans";
import { COLLECTIONS, collectionOf, filmYear, visibleTags } from "@/lib/collections";
import { countFacet, filterGames, FORMAT_LABELS, sortGames, type CollectionSort, type Game } from "@/lib/games";

const searchSchema = z.object({
  category: z.string().optional(), q: z.string().optional(), platform: z.string().optional(),
  format: z.string().optional(), service: z.string().optional(), tag: z.string().optional(),
});

export const Route = createFileRoute("/freigabe/$token")({
  validateSearch: searchSchema,
  loader: ({ context, params }) => context.queryClient.fetchQuery(sharedCollectionQuery(params.token)),
  head: () => ({ meta: [
    { title: "Freigegebene Sammlung – Spielregal" },
    { name: "description", content: "Eine freigegebene Sammlung ansehen. Ausschließlich Lesezugang, ohne Anmeldung." },
    { property: "og:title", content: "Freigegebene Sammlung – Spielregal" },
    { property: "og:description", content: "Sammlung ansehen – ohne Anmeldung und mit reinem Lesezugang." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow, noarchive" },
    { name: "referrer", content: "no-referrer" },
  ] }),
  component: SharedCollectionPage,
  pendingComponent: () => <main className="mx-auto max-w-7xl p-6" role="status">Freigegebene Sammlung wird geladen …</main>,
  errorComponent: SharedCollectionError,
  notFoundComponent: () => <Unavailable />,
});

function Unavailable() {
  return <main className="mx-auto max-w-lg px-4 py-16 text-center">
    <LockKeyhole className="mx-auto mb-4 size-8 text-muted-foreground" />
    <h1 className="text-2xl font-bold">Diese Freigabe ist nicht verfügbar</h1>
    <p className="mt-3 text-muted-foreground">Der Link ist ungültig, wurde erneuert oder die Freigabe wurde deaktiviert. Bitte frage die Besitzerin nach einem aktuellen Link.</p>
  </main>;
}

function SharedCollectionError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return <main className="mx-auto max-w-lg p-8 text-center">
    <h1 className="text-2xl font-bold">Die Sammlung konnte nicht geladen werden</h1>
    <Button className="mt-4" onClick={() => { void router.invalidate(); reset(); }}>Erneut versuchen</Button>
  </main>;
}

function SharedCollectionPage() {
  const { token } = Route.useParams();
  const { data, refetch, isFetching } = useSuspenseQuery(sharedCollectionQuery(token));
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortMode, setSortMode] = useState<CollectionSort>("added-newest");
  const category = COLLECTIONS.find((entry) => entry.value === search.category);
  const items = useMemo(() => data.items
    .filter((game) => !category || collectionOf(game.tags) === category.value), [data.items, category]);
  const visible = useMemo(() => sortGames(filterGames(items, search), sortMode), [items, search, sortMode]);
  if (!data.available) return <Unavailable />;

  function setFilter(key: "q" | "platform" | "format" | "service" | "tag", value: string) {
    void navigate({ to: ".", search: (prev) => ({ ...prev, [key]: value || undefined }), replace: true });
  }
  const facets = [
    { key: "platform" as const, label: category?.detail ?? "Plattform / Autor / Regie / Hersteller", values: countFacet(items, (item) => item.platform), text: (value: string) => value },
    { key: "format" as const, label: "Format", values: countFacet(items, (item) => item.format), text: (value: string) => value === "digital" ? "Digital" : category?.value === "games" ? "Retail" : "Physisch" },
    { key: "service" as const, label: "Dienst", values: countFacet(items, (item) => item.service), text: (value: string) => value },
    { key: "tag" as const, label: "Eigene Kategorien", values: countFacet(items, (item) => visibleTags(item.tags)), text: (value: string) => value },
  ];
  return <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
      <div><h1 className="text-2xl font-bold sm:text-3xl">Freigegebene Sammlung</h1>
        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><LockKeyhole className="size-4" /> Nur Lesezugang · Änderungen sind nicht möglich</p></div>
      <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}><RefreshCw /> Aktualisieren</Button>
    </header>
    <nav aria-label="Sammlungen" className="mt-5 flex flex-wrap gap-2 border-b pb-4">
      <Button variant={!category ? "default" : "outline"} onClick={() => void navigate({ to: ".", search: {} })}>Gesamte Sammlung</Button>
      {COLLECTIONS.map((entry) => <Button key={entry.value} variant={category?.value === entry.value ? "default" : "outline"}
        onClick={() => void navigate({ to: ".", search: { category: entry.value } })}>{entry.label}</Button>)}
    </nav>
    {!category ? <SharedCollectionOverview items={items} onOpen={(value) => void navigate({ to: ".", search: { category: value } })} /> : <div className="mt-6 grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside aria-label="Filter" className="grid content-start gap-4">
        <Button type="button" variant="outline" className="justify-between lg:hidden"
          aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)}>
          {filtersOpen ? "Filter ausblenden" : "Filter anzeigen"}
          <ChevronDown className={`transition-transform ${filtersOpen ? "rotate-180" : ""}`} />
        </Button>
        <div className={`gap-4 lg:grid ${filtersOpen ? "grid" : "hidden"}`}>
        {facets.filter((facet) => facet.values.length > 0 && !(category?.value === "consoles" && ["format", "service"].includes(facet.key))).map((facet) => <div key={facet.key} className="grid gap-2">
          <label id={`label-${facet.key}`} className="text-sm text-muted-foreground">{facet.label}</label>
          <Select value={search[facet.key] || "__all__"} onValueChange={(value) => setFilter(facet.key, value === "__all__" ? "" : value)}>
            <SelectTrigger aria-labelledby={`label-${facet.key}`}><SelectValue placeholder="Alle" /></SelectTrigger>
            <SelectContent><SelectItem value="__all__">Alle</SelectItem>
              {facet.values.map((entry) => <SelectItem key={entry.value} value={entry.value}>{facet.text(entry.value)} ({entry.count})</SelectItem>)}
            </SelectContent>
          </Select>
        </div>)}
        <Button variant="outline" onClick={() => void navigate({ to: ".", search: category ? { category: category.value } : {}, replace: true })}>Alle Filter zurücksetzen</Button>
        </div>
      </aside>
      <section aria-label={category?.label ?? "Gesamte Sammlung"} className="min-w-0">
        <DebouncedTitleSearch value={search.q ?? ""} onChange={(value) => setFilter("q", value)}
          placeholder={category?.value === "books" ? "Titel oder Autor suchen" : "Titel suchen"} />
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-sm text-muted-foreground" data-testid="game-count">{visible.length} von {items.length} Einträgen</p>
          <Select value={sortMode} onValueChange={(value) => setSortMode(value as CollectionSort)}>
            <SelectTrigger aria-label="Sortierung" className="w-52"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="title-asc">Titel A–Z</SelectItem>
              <SelectItem value="title-desc">Titel Z–A</SelectItem>
              <SelectItem value="added-newest">Hinzugefügt: neu–alt</SelectItem>
              <SelectItem value="added-oldest">Hinzugefügt: alt–neu</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {visible.length === 0 ? <p className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">{items.length ? "Kein Eintrag passt zu diesen Filtern." : "Diese Sammlung enthält noch keine Einträge."}</p> :
          <VirtualCollectionList items={visible} renderItem={(game) => <SharedItem game={game} />} />}
      </section>
    </div>}
  </main>;
}

function SharedCollectionOverview({ items, onOpen }: { items: Game[]; onOpen: (category: string) => void }) {
  const [loanView, setLoanView] = useState<LoanType | null>(null);
  const stats = useMemo(() => COLLECTIONS.map((entry) => collectionStats(items, entry.value)), [items]);
  const loans = useMemo(() => items.reduce((counts, item) => {
    const type = loanInfo(item.tags).type;
    if (type === "geliehen") counts.borrowed++;
    if (type === "verliehen") counts.lent++;
    return counts;
  }, { borrowed: 0, lent: 0 }), [items]);
  const loanItems = loanView ? items.filter((item) => loanInfo(item.tags).type === loanView) : [];
  const icons = { games: Gamepad2, consoles: Monitor, books: BookOpen, films: Clapperboard };
  return <section aria-label="Sammlungen" className="mt-6 grid gap-4">
    <p className="text-sm text-muted-foreground">{items.length} Einträge in der Sammlung</p>
    <div className="flex flex-wrap gap-2 text-sm">
      <button type="button" disabled={!loans.borrowed} aria-pressed={loanView === "geliehen"}
        onClick={() => setLoanView("geliehen")}
        className={`rounded-full border px-3 py-1 transition-colors hover:bg-muted disabled:cursor-default disabled:opacity-60 ${loanView === "geliehen" ? "border-primary bg-primary/10" : ""}`}>
        Ausgeliehen: {loans.borrowed}
      </button>
      <button type="button" disabled={!loans.lent} aria-pressed={loanView === "verliehen"}
        onClick={() => setLoanView("verliehen")}
        className={`rounded-full border px-3 py-1 transition-colors hover:bg-muted disabled:cursor-default disabled:opacity-60 ${loanView === "verliehen" ? "border-primary bg-primary/10" : ""}`}>
        Verliehen: {loans.lent}
      </button>
    </div>
    {loanView ? <section aria-label={loanView === "geliehen" ? "Ausgeliehene Einträge" : "Verliehene Einträge"} className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{loanView === "geliehen" ? "Ausgeliehen" : "Verliehen"}</h2>
        <Button type="button" variant="outline" size="sm" onClick={() => setLoanView(null)}>Zurück zur Übersicht</Button>
      </div>
      <VirtualCollectionList items={loanItems} renderItem={(game) => <SharedItem game={game} />} />
    </section> : <div className="grid gap-4 md:grid-cols-2">
      {stats.map((stat) => {
        const Icon = icons[stat.category];
        return <article key={stat.category} className="grid content-start gap-4 rounded-xl border bg-card p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-xl font-semibold"><Icon className="size-5 text-primary" />{stat.label}</h2>
            <Button variant="outline" size="sm" onClick={() => onOpen(stat.category)}>Öffnen</Button>
          </div>
          <button type="button" onClick={() => onOpen(stat.category)}
            className="flex items-baseline justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">
            <span className="text-sm text-muted-foreground">{stat.ownershipLabel}</span>
            <span className="text-2xl font-bold text-primary">{stat.total}</span>
          </button>
        </article>;
      })}
    </div>}
  </section>;
}

function SharedItem({ game }: { game: Game }) {
  const category = collectionOf(game.tags);
  const year = category === "films" ? filmYear(game.tags) : "";
  return <>
    {game.cover_url ? <GameCover url={game.cover_url} title={game.title} className="h-16 w-12 rounded" /> : <div aria-hidden="true" className="flex h-16 w-12 items-center justify-center rounded bg-muted text-muted-foreground">{game.title.charAt(0).toUpperCase()}</div>}
    <div className="grid min-w-0 gap-1.5">
      <h2 className={`break-words font-semibold ${loanInfo(game.tags).type ? "text-red-400" : ""}`}>{game.title}</h2>
      <p className="text-sm text-muted-foreground">{[game.platform === "Unbekannt" ? "" : game.platform, year].filter(Boolean).join(" · ")}</p>
      <div className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
        {category !== "consoles" && <span className={`rounded-full border px-2 py-1 ${game.format === "retail" ? "border-rose-400/25 bg-rose-500/10 text-rose-300" : ""}`}>
          {game.format === "retail" && category !== "games" ? "Physisch" : FORMAT_LABELS[game.format]}{game.format === "digital" && game.service ? ` · ${game.service}` : ""}
        </span>}
        {visibleTags(game.tags).map((tag) => <span key={tag} className="rounded-full border px-2 py-1">{tag}</span>)}
        {loanInfo(game.tags).type && <span className="rounded-full border px-2 py-1">
          {loanInfo(game.tags).type === "geliehen" ? "Ausgeliehen" : "Verliehen"}{loanInfo(game.tags).person && ` · ${loanInfo(game.tags).person}`}
        </span>}
      </div>
    </div>
  </>;
}
