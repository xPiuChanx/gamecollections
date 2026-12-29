import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  Link,
  createFileRoute,
  useNavigate,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import {
  BookOpen,
  Check,
  ChevronDown,
  Clapperboard,
  Gamepad2,
  Monitor,
  Download,
  FileSpreadsheet,
  ImageDown,
  Library,
  LogOut,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { GameDialog } from "@/components/game-dialog";
import { CollectionShareDialog } from "@/components/collection-share-dialog";
import { DebouncedTitleSearch } from "@/components/debounced-title-search";
import { VirtualCollectionList } from "@/components/virtual-collection-list";
import { BarcodeScanner } from "@/components/barcode-scanner";
import type { BarcodeHit, ScannableCollection } from "@/lib/barcodes";
import { GameCover } from "@/components/game-cover";
import { CollectionItemDialog } from "@/components/collection-item-dialog";
import { ImportDialog } from "@/components/import-dialog";
import { ReadoImportDialog } from "@/components/reado-import-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { addImportCovers } from "@/lib/import-covers";
import {
  COLLECTIONS, collectionOf, filmYear, visibleTags, withFilmYear,
  type CollectionType,
} from "@/lib/collections";
import { downloadGameBackup } from "@/lib/game-backup";
import { matchingFilmYear, searchFilms } from "@/lib/collection-lookup";
import { collectionStats } from "@/lib/collection-stats";
import { collectionFacets } from "@/lib/collection-facets";
import { loanInfo, type LoanType } from "@/lib/collection-loans";
import { gamesQueryOptions } from "@/lib/games-queries";
import {
  FORMAT_LABELS,
  sortGames,
  PLATFORM_SUGGESTIONS,
  SERVICE_SUGGESTIONS,
  filterGames,
  filterValues,
  normalizeGameInput,
  toggleFilterValue,
  type Facet,
  type Game,
  type GameInput,
  type CollectionSort,
} from "@/lib/games";
import { cn } from "@/lib/utils";

const facetSearch = z.union([z.string(), z.array(z.string())]).optional();
const searchSchema = z.object({
  q: z.string().optional(),
  platform: facetSearch,
  format: facetSearch,
  service: facetSearch,
  tag: facetSearch,
  view: z.string().optional(),
  category: z.enum(["games", "consoles", "books", "films"]).optional(),
});

type FilterKey = "platform" | "format" | "service" | "tag";

export const Route = createFileRoute("/_authenticated/sammlung")({
  validateSearch: searchSchema,
  loader: ({ context }) => context.queryClient.ensureQueryData(gamesQueryOptions),
  head: () => ({
    meta: [
      { title: "Meine Sammlung" },
      { name: "description", content: "Deine Sammlung mit Spielen, Konsolen, Büchern und Filmen." },
      { property: "og:title", content: "Meine Sammlung" },
      {
        property: "og:description",
        content: "Deine Sammlung mit Spielen, Konsolen, Büchern und Filmen.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CollectionPage,
  errorComponent: CollectionError,
  notFoundComponent: () => (
    <main className="p-10 text-center">
      <p>Diese Seite gibt es nicht.</p>
      <Link to="/sammlung" className="text-primary underline">
        Zur Sammlung
      </Link>
    </main>
  ),
});

function CollectionError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <main className="mx-auto max-w-md p-10 text-center">
      <h1 className="text-xl font-semibold">Die Sammlung konnte nicht geladen werden</h1>
      <Button
        className="mt-6"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Noch einmal versuchen
      </Button>
    </main>
  );
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function CollectionPage() {
  const { data: allGames } = useSuspenseQuery(gamesQueryOptions);
  const search = Route.useSearch();
  const overview = !search.category;
  const category: CollectionType = search.category ?? "games";
  const definition = COLLECTIONS.find((entry) => entry.value === category)!;
  const games = useMemo(() => allGames.filter((game) => collectionOf(game.tags) === category), [allGames, category]);
  const navigate = Route.useNavigate();
  const goTo = useNavigate();
  const queryClient = useQueryClient();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [readoOpen, setReadoOpen] = useState(false);
  const [editing, setEditing] = useState<Game | null>(null);
  const dialogCategory = editing ? collectionOf(editing.tags) : category;
  const [sortMode, setSortMode] = useState<CollectionSort>("added-newest");
  const [scanned, setScanned] = useState<BarcodeHit | null>(null);
  const [deleting, setDeleting] = useState<Game | null>(null);
  const [failedBookCovers, setFailedBookCovers] = useState<Record<string, string>>({});
  const [filtersOpen, setFiltersOpen] = useState(false);

  const facets = useMemo(() => collectionFacets(games, search, category), [games, search, category]);

  const visible = useMemo(() => sortGames(filterGames(games,
    category === "consoles" ? { ...search, format: undefined } : search), sortMode), [games, search, category, sortMode]);
  const { view, category: _category, ...activeFilters } = search;
  const hasFilters = Object.values(activeFilters).some(Boolean);
  const missingCovers = games.filter((g) => !g.cover_url ||
    (category === "books" && failedBookCovers[g.id] === g.cover_url));
  function reportFailedCover(game: Game) {
    if (category !== "books" || !game.cover_url) return;
    const url = game.cover_url;
    setFailedBookCovers((previous) => previous[game.id] === url ? previous : { ...previous, [game.id]: url });
  }
  const missingYears = category === "films" ? games.filter((g) => !filmYear(g.tags)) : [];

  function setFilter(key: "q", value: string | undefined) {
    void navigate({
      to: ".",
      search: (prev) => ({ ...prev, [key]: value || undefined }),
      replace: true,
    });
  }

  function toggle(key: FilterKey, value: string) {
    void navigate({
      to: ".",
      search: (prev) => {
        const selected = toggleFilterValue(prev[key], value);
        return { ...prev, [key]: selected.length ? selected : undefined };
      },
      replace: true,
    });
  }

  function clearFacet(key: FilterKey) {
    void navigate({ to: ".", search: (prev) => ({ ...prev, [key]: undefined }), replace: true });
  }

  function clearAllFilters() {
    void navigate({ to: ".", search: { category, ...(view ? { view } : {}) }, replace: true });
  }

  const save = useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: GameInput }) => {
      const row = normalizeGameInput(input);
      const { error } = id
        ? await supabase.from("games").update(row).eq("id", id)
        : await supabase.from("games").insert(row);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: gamesQueryOptions.queryKey });
      setDialogOpen(false);
      toast.success("Gespeichert");
    },
    onError: () => toast.error("Das Spiel konnte nicht gespeichert werden."),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("games").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: gamesQueryOptions.queryKey });
      setDeleting(null);
      toast.success("Gelöscht");
    },
    onError: () => toast.error("Das Spiel konnte nicht gelöscht werden."),
  });

  const removeAllInCategory = useMutation({
    mutationFn: async () => {
      const ids = games.map((game) => game.id);
      if (ids.length === 0) return 0;
      let deleted = 0;
      for (let index = 0; index < ids.length; index += 50) {
        const batch = ids.slice(index, index + 50);
        const { data, error } = await supabase.from("games").delete().in("id", batch).select("id");
        if (error) throw error;
        deleted += data?.length ?? 0;
        if ((data?.length ?? 0) !== batch.length) {
          throw new Error(`Es wurden ${deleted} von ${ids.length} Einträgen gelöscht. Bitte erneut versuchen.`);
        }
      }
      return deleted;
    },
    onSuccess: (count) => {
      setDeleteAllOpen(false);
      toast.success(`${count} Einträge gelöscht`);
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: gamesQueryOptions.queryKey });
    },
    onError: (error) => {
      console.error(`Alle ${definition.label} konnten nicht gelöscht werden`, error);
      toast.error(error.message || `Die ${definition.label} konnten nicht gelöscht werden.`);
    },
  });

  const fillCovers = useMutation({
    mutationFn: async (targets: Game[]) => {
      const { rows, found } = await addImportCovers(targets, () => {}, undefined, false, true);
      for (const [index, game] of targets.entries()) {
        const url = rows[index]?.cover_url;
        if (!url || url === game.cover_url) continue;
        const { error } = await supabase.from("games").update({ cover_url: url }).eq("id", game.id);
        if (error) throw error;
      }
      return found;
    },
    onSuccess: (found) => toast.success(`${found} Cover gefunden`),
    onError: () => toast.error("Die Cover-Suche hat nicht geklappt."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: gamesQueryOptions.queryKey }),
  });

  const fillFilmYears = useMutation({
    mutationFn: async (targets: Game[]) => {
      let found = 0;
      let failed = 0;
      for (const film of targets) {
        try {
          const year = matchingFilmYear(film.title, film.platform, await searchFilms(film.title));
          if (!year) continue;
          const { error } = await supabase.from("games").update({ tags: withFilmYear(film, year).tags }).eq("id", film.id);
          if (error) throw error;
          found++;
        } catch { failed++; }
      }
      return { found, failed };
    },
    onSuccess: ({ found, failed }) => {
      toast.success(`${found} Filmjahre ergänzt`);
      if (failed) toast.error(`${failed} Suchen konnten nicht abgeschlossen werden.`);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: gamesQueryOptions.queryKey }),
  });

  function openEdit(game: Game) {
    setScanned(null);
    setEditing(game);
    setDialogOpen(true);
  }

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await goTo({ to: "/auth", replace: true });
  }

  function openNew() {
    setScanned(null);
    setEditing(null);
    setDialogOpen(true);
  }

  async function applyScan(hit: BarcodeHit, target: ScannableCollection) {
    if (overview || target !== category) {
      await navigate({ to: ".", search: { category: target, ...(view ? { view } : {}) } });
    }
    setEditing(null);
    setScanned(hit);
    setDialogOpen(true);
  }

  function changeCategory(value: CollectionType | "overview") {
    void navigate({
      to: ".",
      search: { ...(value === "overview" ? {} : { category: value }), ...(view ? { view } : {}) },
    });
  }

  const editDialog = dialogCategory === "games" ? <GameDialog
    open={dialogOpen}
    onOpenChange={setDialogOpen}
    game={editing}
    scanned={scanned}
    saving={save.isPending}
    onSave={(input) => save.mutate({ id: editing?.id ?? null, input })}
    platforms={unique([...facets.platform.map((f) => f.value), ...PLATFORM_SUGGESTIONS])}
    services={unique([...facets.service.map((f) => f.value), ...SERVICE_SUGGESTIONS])}
    tags={facets.tag.map((f) => f.value)}
  /> : <CollectionItemDialog
    open={dialogOpen}
    onOpenChange={setDialogOpen}
    collection={dialogCategory}
    item={editing}
    scanned={scanned}
    saving={save.isPending}
    onSave={(input) => save.mutate({ id: editing?.id ?? null, input })}
  />;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b pb-5">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">Meine Sammlung</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <CollectionShareDialog />
          <BarcodeScanner collection={overview ? undefined : category} onApply={(hit, target) => void applyScan(hit, target)} />
          {!overview && <Button onClick={openNew}>
            <Plus />
            <span className="hidden sm:inline">{definition.singular} hinzufügen</span>
            <span className="sm:hidden">Neu</span>
          </Button>}
          <Button variant="ghost" size="icon" onClick={() => void signOut()} aria-label="Abmelden">
            <LogOut />
          </Button>
        </div>
      </header>

      <nav aria-label="Sammlungen" className="mt-5 flex flex-wrap gap-2 border-b pb-4">
        <Button type="button" variant={overview ? "default" : "outline"}
          aria-current={overview ? "page" : undefined} onClick={() => changeCategory("overview")}>
          <Library /> Gesamte Sammlung
        </Button>
        {COLLECTIONS.map((entry) => {
          const Icon = { games: Gamepad2, consoles: Monitor, books: BookOpen, films: Clapperboard }[entry.value];
          return (
            <Button
              key={entry.value}
              type="button"
              variant={!overview && category === entry.value ? "default" : "outline"}
              aria-current={!overview && category === entry.value ? "page" : undefined}
              onClick={() => changeCategory(entry.value)}
            >
              <Icon />
              {entry.label}
            </Button>
          );
        })}
      </nav>

      {overview ? <CollectionOverview items={allGames} onEdit={openEdit} /> : <>
      <div className="mt-6 grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside aria-label="Filter" className="grid content-start gap-4">
          <Button type="button" variant="outline" className="justify-between lg:hidden"
            aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)}>
            {filtersOpen ? "Filter ausblenden" : "Filter anzeigen"}
            <ChevronDown className={cn("transition-transform", filtersOpen && "rotate-180")} />
          </Button>
          <div className={cn("gap-6 lg:grid", filtersOpen ? "grid" : "hidden")}>
          <div className="grid gap-2">
            <Button type="button" variant="outline" className="justify-start" disabled={!hasFilters}
              onClick={clearAllFilters}>
              Alle Filter zurücksetzen
            </Button>
          </div>
          <FacetGroup
            title={definition.detail}
            facets={facets.platform}
            active={search.platform}
            onToggle={(v) => toggle("platform", v)}
            onClear={() => clearFacet("platform")}
          />
          {category !== "consoles" && <FacetGroup
            title="Format"
            facets={facets.format}
            active={search.format}
            label={(v) => (v === "retail" ? (category === "games" ? FORMAT_LABELS.retail : "Physisch") : FORMAT_LABELS.digital)}
            onToggle={(v) => toggle("format", v)}
            onClear={() => clearFacet("format")}
          />}
          <FacetGroup
            title="Dienst"
            facets={facets.service}
            active={search.service}
            onToggle={(v) => toggle("service", v)}
            onClear={() => clearFacet("service")}
          />
          <FacetGroup
            title="Eigene Kategorien"
            facets={facets.tag}
            active={search.tag}
            onToggle={(v) => toggle("tag", v)}
            onClear={() => clearFacet("tag")}
          />
          <section aria-label="Import/Export" className="grid gap-2 border-t pt-4">
            <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Import/Export</h2>
            <Button variant="outline" className="justify-start" onClick={() => downloadGameBackup(allGames, category)}
              disabled={games.length === 0}>
              <Download /> Backup herunterladen
            </Button>
            <Button variant="outline" className="justify-start" onClick={() => setImportOpen(true)}>
              <FileSpreadsheet /> Importieren
            </Button>
            {category === "books" && <Button variant="outline" className="justify-start" onClick={() => setReadoOpen(true)}>
              <FileSpreadsheet /> Aus READO importieren
            </Button>}
            <Button variant="destructive" className="justify-start" disabled={games.length === 0}
              onClick={() => setDeleteAllOpen(true)}>
              <Trash2 /> Alle Einträge löschen
            </Button>
          </section>
          </div>
        </aside>

        <section aria-label={definition.label} className="min-w-0">
          <DebouncedTitleSearch value={search.q ?? ""} onChange={(value) => setFilter("q", value)}
            placeholder={category === "books" ? "Titel oder Autor suchen" : "Titel suchen"} />
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-sm text-muted-foreground" data-testid="game-count">
              {visible.length} von {games.length} Einträgen
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={sortMode} onValueChange={(value) => setSortMode(value as CollectionSort)}>
                <SelectTrigger aria-label="Sortierung" className="w-52"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="title-asc">Titel A–Z</SelectItem>
                  <SelectItem value="title-desc">Titel Z–A</SelectItem>
                  <SelectItem value="added-newest">Hinzugefügt: neu–alt</SelectItem>
                  <SelectItem value="added-oldest">Hinzugefügt: alt–neu</SelectItem>
                </SelectContent>
              </Select>
              {missingCovers.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={fillCovers.isPending}
                  onClick={() => fillCovers.mutate(missingCovers)}
                >
                  <ImageDown />
                  {fillCovers.isPending ? "Sucht Cover …" : "Fehlende Cover suchen"}
                </Button>
              )}
              {missingYears.length > 0 && <Button variant="outline" size="sm" disabled={fillFilmYears.isPending}
                onClick={() => fillFilmYears.mutate(missingYears)}>
                {fillFilmYears.isPending ? "Sucht Filmjahre …" : "Fehlende Filmjahre suchen"}
              </Button>}

            </div>
          </div>

          {games.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center">
              <h2 className="text-xl font-semibold">{definition.label} sind noch leer</h2>
              <p className="mt-2 text-muted-foreground">
                Füge deinen ersten Eintrag hinzu, um diese Sammlung zu füllen.
              </p>
              <Button className="mt-6" onClick={openNew}>
                <Plus />
                {definition.singular} hinzufügen
              </Button>
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
              Kein Eintrag passt zu diesen Filtern.
            </div>
          ) : (
            <VirtualCollectionList
              items={visible}
              renderItem={(game) => (
                <>
                    <Cover game={game} className="h-16 w-12 rounded" onFailure={() => reportFailedCover(game)} />
                  <div className="grid min-w-0 gap-1.5">
                    <ItemTitle game={game} />
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                      <GameBadges game={game} />
                    </div>
                  </div>
                  <GameActions game={game} onEdit={openEdit} onDelete={setDeleting} />
                </>
              )}
            />
          )}
        </section>
      </div>

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} games={games} collection={category} />
      {category === "books" && <ReadoImportDialog open={readoOpen} onOpenChange={setReadoOpen} books={games} />}

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>„{deleting?.title}“ löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Das Spiel wird aus deiner Sammlung entfernt.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (deleting) remove.mutate(deleting.id);
              }}
            >
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={deleteAllOpen} onOpenChange={(open) => !open && setDeleteAllOpen(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Alle {definition.label} löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Damit werden alle {games.length} Einträge in „{definition.label}“ dauerhaft aus deiner Sammlung entfernt. Diese Aktion lässt sich nicht rückgängig machen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeAllInCategory.isPending}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={removeAllInCategory.isPending}
              onClick={(event) => {
                event.preventDefault();
                removeAllInCategory.mutate();
              }}>
              {removeAllInCategory.isPending ? "Löscht …" : "Alle löschen"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </>}
      {editDialog}
    </div>
  );
}

function CollectionOverview({ items, onEdit }: { items: Game[]; onEdit: (game: Game) => void }) {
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
  return (
    <section aria-label="Gesamte Sammlung" className="mt-6 grid gap-4">
      <p className="text-sm text-muted-foreground">{items.length} Einträge in deiner Sammlung</p>
      <div className="flex flex-wrap gap-2 text-sm">
        <button type="button" disabled={!loans.borrowed} aria-pressed={loanView === "geliehen"}
          onClick={() => setLoanView("geliehen")}
          className={cn("rounded-full border px-3 py-1 transition-colors hover:bg-muted disabled:cursor-default disabled:opacity-60", loanView === "geliehen" && "border-primary bg-primary/10")}>
          Ausgeliehen: {loans.borrowed}
        </button>
        <button type="button" disabled={!loans.lent} aria-pressed={loanView === "verliehen"}
          onClick={() => setLoanView("verliehen")}
          className={cn("rounded-full border px-3 py-1 transition-colors hover:bg-muted disabled:cursor-default disabled:opacity-60", loanView === "verliehen" && "border-primary bg-primary/10")}>
          Verliehen: {loans.lent}
        </button>
      </div>
      {loanView ? <section aria-label={loanView === "geliehen" ? "Ausgeliehene Einträge" : "Verliehene Einträge"} className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{loanView === "geliehen" ? "Ausgeliehen" : "Verliehen"}</h2>
          <Button type="button" variant="outline" size="sm" onClick={() => setLoanView(null)}>Zurück zur Übersicht</Button>
        </div>
        <VirtualCollectionList items={loanItems} renderItem={(game) => <>
          <Cover game={game} className="h-12 w-9 rounded" />
          <div className="grid min-w-0 gap-1"><ItemTitle game={game} /><GameBadges game={game} /></div>
          <Button variant="ghost" size="icon" aria-label={`${game.title} bearbeiten`} onClick={() => onEdit(game)}>
            <Pencil />
          </Button>
        </>} />
      </section> : <div className="grid gap-4 md:grid-cols-2">
        {stats.map((stat) => {
          const Icon = icons[stat.category];
          return (
            <article key={stat.category} className="grid content-start gap-4 rounded-xl border bg-card p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-xl font-semibold"><Icon className="size-5 text-primary" /> {stat.label}</h2>
                <Button asChild variant="outline" size="sm">
                  <Link to="/sammlung" search={{ category: stat.category }} aria-label={`${stat.label} öffnen`}>Öffnen</Link>
                </Button>
              </div>
              <Link to="/sammlung" search={{ category: stat.category }}
                className="flex items-baseline justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2 hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">
                <span className="text-sm text-muted-foreground">{stat.ownershipLabel}</span>
                <span className="text-2xl font-bold text-primary">{stat.total}</span>
              </Link>
              {stat.makers !== null && <Link to="/sammlung"
                search={{ category: stat.category, platform: stat.makerNames.length ? stat.makerNames : undefined }}
                className="flex justify-between gap-3 rounded-md px-2 py-1 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">
                <span className="text-muted-foreground">Hersteller</span>
                <span className="font-medium tabular-nums">{stat.makers}</span>
              </Link>}
            </article>
          );
        })}
      </div>}
    </section>
  );
}

function FacetGroup({
  title,
  facets,
  active,
  label,
  onToggle,
  onClear,
}: {
  title: string;
  facets: Facet[];
  active: string | string[] | undefined;
  label?: (value: string) => string;
  onToggle: (value: string) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState("");
  if (facets.length === 0) return null;
  const selected = filterValues(active);
  const displayLabel = (value: string) => label ? label(value) : value;
  const term = query.trim().toLocaleLowerCase("de");
  const matches = facets.filter((facet) => displayLabel(facet.value).toLocaleLowerCase("de").includes(term));
  const summary = selected.length === 0 ? "Alle" : selected.length === 1
    ? displayLabel(selected[0]!) : `${selected.length} ausgewählt`;
  return (
    <div>
      <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{title}</h2>
      <Popover onOpenChange={(open) => { if (!open) setQuery(""); }}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" aria-label={`${title}: ${summary}`}
            className="mt-2 w-full justify-between gap-2 font-normal">
            <span className="truncate">{summary}</span>
            <ChevronDown className="shrink-0 opacity-70" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-2">
          <div className="relative mb-2">
            <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label={`${title} durchsuchen`} placeholder="Suchen …" value={query}
              onChange={(event) => setQuery(event.target.value)} className="h-9 pl-8" />
          </div>
          <div role="group" aria-label={title} className="grid max-h-64 gap-0.5 overflow-y-auto">
            {matches.length === 0 && <p className="px-2 py-2 text-sm text-muted-foreground">Keine Treffer</p>}
            {matches.map((facet) => {
              const checked = selected.includes(facet.value);
              return (
                <button key={facet.value} type="button" role="checkbox" aria-checked={checked}
                  onClick={() => onToggle(facet.value)}
                  className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                  <span className={cn("flex size-4 shrink-0 items-center justify-center rounded border",
                    checked ? "border-primary bg-primary text-primary-foreground" : "border-input")}>
                    {checked && <Check className="size-3" />}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{displayLabel(facet.value)}</span>
                  <span className="font-mono text-xs text-muted-foreground">{facet.count}</span>
                </button>
              );
            })}
          </div>
          {selected.length > 0 && (
            <div className="mt-2 border-t pt-2">
              <button type="button" className="w-full rounded-sm px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-accent"
                onClick={onClear}>
                Auswahl löschen
              </button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

function Cover({ game, className, onFailure }: { game: Game; className: string; onFailure?: () => void }) {
  if (!game.cover_url) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          "flex shrink-0 items-center justify-center bg-muted font-mono text-2xl text-muted-foreground",
          className,
        )}
      >
        {game.title.charAt(0).toUpperCase()}
      </div>
    );
  }
  return <GameCover url={game.cover_url} title={game.title} className={className} {...(onFailure ? { onFailure } : {})} />;
}

function ItemTitle({ game }: { game: Game }) {
  const year = collectionOf(game.tags) === "films" ? filmYear(game.tags) : "";
  const detail = game.platform === "Unbekannt" ? "" : game.platform;
  const metadata = [detail, year].filter(Boolean).join(", ");
  return (
    <h2 className={cn("font-semibold leading-snug break-words", loanInfo(game.tags).type && "text-red-400")}>
      {game.title}{metadata && <span className="ml-1.5 text-sm font-normal text-muted-foreground">({metadata})</span>}
    </h2>
  );
}

function GameBadges({ game }: { game: Game }) {
  const category = collectionOf(game.tags);
  return (
    <>
      {category !== "consoles" && <span className={cn("rounded-full px-2.5 py-1",
        game.format === "digital" ? "bg-sky-500/15 text-sky-300"
          : "bg-rose-500/10 text-rose-300")}>
        {category !== "games" && game.format === "retail" ? "Physisch" : FORMAT_LABELS[game.format]}
        {game.format === "digital" && game.service && <span className="ml-1 font-normal text-muted-foreground">({game.service})</span>}
      </span>}
      {visibleTags(game.tags).map((tag) => (
        <span key={tag} className="rounded-full border px-2.5 py-1">
          {tag}
        </span>
      ))}
      {loanInfo(game.tags).type && <span className="rounded-full border px-2.5 py-1">
        {loanInfo(game.tags).type === "geliehen" ? "Ausgeliehen" : "Verliehen"}{loanInfo(game.tags).person && ` · ${loanInfo(game.tags).person}`}
      </span>}
    </>
  );
}

function GameActions({
  game,
  onEdit,
  onDelete,
}: {
  game: Game;
  onEdit: (game: Game) => void;
  onDelete: (game: Game) => void;
}) {
  return (
    <div className="flex shrink-0 gap-1">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`${game.title} bearbeiten`}
        onClick={() => onEdit(game)}
      >
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`${game.title} löschen`}
        onClick={() => onDelete(game)}
      >
        <Trash2 />
      </Button>
    </div>
  );
}
