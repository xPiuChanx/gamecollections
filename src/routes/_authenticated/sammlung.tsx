import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  Link,
  createFileRoute,
  useNavigate,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import {
  Download,
  FileSpreadsheet,
  ImageDown,
  LayoutGrid,
  List,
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
import { ImportDialog } from "@/components/import-dialog";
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
import { supabase } from "@/integrations/supabase/client";
import { searchCovers } from "@/lib/covers";
import { downloadGameBackup } from "@/lib/game-backup";
import { gamesQueryOptions } from "@/lib/games-queries";
import {
  FORMAT_LABELS,
  PLATFORM_SUGGESTIONS,
  SERVICE_SUGGESTIONS,
  STATUSES,
  countFacet,
  filterGames,
  normalizeGameInput,
  statusLabel,
  type Facet,
  type Game,
  type GameInput,
  type GameStatus,
} from "@/lib/games";
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  q: z.string().optional(),
  platform: z.string().optional(),
  status: z.string().optional(),
  format: z.string().optional(),
  service: z.string().optional(),
  tag: z.string().optional(),
  view: z.string().optional(),
});

type FilterKey = "platform" | "status" | "format" | "service" | "tag";

export const Route = createFileRoute("/_authenticated/sammlung")({
  validateSearch: searchSchema,
  loader: ({ context }) => context.queryClient.ensureQueryData(gamesQueryOptions),
  head: () => ({
    meta: [
      { title: "Meine Sammlung – Spielregal" },
      { name: "description", content: "Deine Videospiele, sortiert nach deinen Kategorien." },
      { property: "og:title", content: "Meine Sammlung – Spielregal" },
      {
        property: "og:description",
        content: "Deine Videospiele, sortiert nach deinen Kategorien.",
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

const STATUS_TONE: Record<GameStatus, string> = {
  backlog: "bg-chart-1/15 text-chart-1",
  playing: "bg-chart-4/15 text-chart-4",
  finished: "bg-chart-2/15 text-chart-2",
  dropped: "bg-chart-5/15 text-chart-5",
};

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function CollectionPage() {
  const { data: games } = useSuspenseQuery(gamesQueryOptions);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const goTo = useNavigate();
  const queryClient = useQueryClient();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<Game | null>(null);
  const [deleting, setDeleting] = useState<Game | null>(null);

  const facets = useMemo(
    () => ({
      platform: countFacet(games, (g) => g.platform),
      status: countFacet(games, (g) => g.status),
      format: countFacet(games, (g) => g.format),
      service: countFacet(games, (g) => g.service),
      tag: countFacet(games, (g) => g.tags),
    }),
    [games],
  );

  const visible = useMemo(() => filterGames(games, search), [games, search]);
  const { view, ...activeFilters } = search;
  const hasFilters = Object.values(activeFilters).some(Boolean);
  const missingCovers = games.filter((g) => !g.cover_url);

  function setFilter(key: FilterKey | "q" | "view", value: string | undefined) {
    void navigate({
      to: ".",
      search: (prev) => ({ ...prev, [key]: value || undefined }),
      replace: true,
    });
  }

  function toggle(key: FilterKey, value: string) {
    setFilter(key, search[key] === value ? undefined : value);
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

  const fillCovers = useMutation({
    mutationFn: async (targets: Game[]) => {
      let found = 0;
      for (const game of targets) {
        const url = (await searchCovers(game.title))[0]?.url;
        if (!url) continue;
        const { error } = await supabase.from("games").update({ cover_url: url }).eq("id", game.id);
        if (error) throw error;
        found += 1;
      }
      return found;
    },
    onSuccess: (found) => toast.success(`${found} Cover gefunden`),
    onError: () => toast.error("Die Cover-Suche hat nicht geklappt."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: gamesQueryOptions.queryKey }),
  });

  function openEdit(game: Game) {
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
    setEditing(null);
    setDialogOpen(true);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b pb-5">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-primary">Spielregal</p>
          <h1 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">Meine Sammlung</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            onClick={() => downloadGameBackup(games)}
            disabled={games.length === 0}
            aria-label="Excel-Backup herunterladen"
            title="Excel-Backup herunterladen"
          >
            <Download />
            <span className="hidden sm:inline">Backup</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => setImportOpen(true)}
            aria-label="Excel importieren"
          >
            <FileSpreadsheet />
            <span className="hidden sm:inline">Excel importieren</span>
          </Button>
          <Button onClick={openNew}>
            <Plus />
            <span className="hidden sm:inline">Spiel hinzufügen</span>
            <span className="sm:hidden">Neu</span>
          </Button>
          <Button variant="ghost" size="icon" onClick={() => void signOut()} aria-label="Abmelden">
            <LogOut />
          </Button>
        </div>
      </header>

      <div className="mt-6 grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside aria-label="Filter" className="grid content-start gap-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Titel suchen"
              placeholder="Titel suchen"
              value={search.q ?? ""}
              onChange={(e) => setFilter("q", e.target.value)}
              className="pl-9"
            />
          </div>
          <FacetGroup
            title="Spielstatus"
            facets={facets.status}
            active={search.status}
            label={statusLabel}
            onToggle={(v) => toggle("status", v)}
          />
          <FacetGroup
            title="Plattform"
            facets={facets.platform}
            active={search.platform}
            onToggle={(v) => toggle("platform", v)}
          />
          <FacetGroup
            title="Format"
            facets={facets.format}
            active={search.format}
            label={(v) => (v === "retail" ? FORMAT_LABELS.retail : FORMAT_LABELS.digital)}
            onToggle={(v) => toggle("format", v)}
          />
          <FacetGroup
            title="Dienst"
            facets={facets.service}
            active={search.service}
            onToggle={(v) => toggle("service", v)}
          />
          <FacetGroup
            title="Eigene Kategorien"
            facets={facets.tag}
            active={search.tag}
            onToggle={(v) => toggle("tag", v)}
          />
        </aside>

        <section aria-label="Spiele" className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-sm text-muted-foreground" data-testid="game-count">
              {visible.length} von {games.length} Spielen
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {hasFilters && (
                <Button asChild variant="ghost" size="sm">
                  <Link to="/sammlung" search={view ? { view } : {}}>
                    Filter zurücksetzen
                  </Link>
                </Button>
              )}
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
              <div role="group" aria-label="Ansicht" className="flex rounded-md border p-0.5">
                <Button
                  variant={view === "liste" ? "ghost" : "secondary"}
                  size="sm"
                  aria-pressed={view !== "liste"}
                  onClick={() => setFilter("view", undefined)}
                >
                  <LayoutGrid />
                  Kacheln
                </Button>
                <Button
                  variant={view === "liste" ? "secondary" : "ghost"}
                  size="sm"
                  aria-pressed={view === "liste"}
                  onClick={() => setFilter("view", "liste")}
                >
                  <List />
                  Liste
                </Button>
              </div>
            </div>
          </div>

          {games.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center">
              <h2 className="text-xl font-semibold">Dein Regal ist noch leer</h2>
              <p className="mt-2 text-muted-foreground">
                Trag dein erstes Spiel ein, dann erscheinen links deine Kategorien.
              </p>
              <Button className="mt-6" onClick={openNew}>
                <Plus />
                Erstes Spiel hinzufügen
              </Button>
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
              Kein Spiel passt zu diesen Filtern.
            </div>
          ) : search.view === "liste" ? (
            <ul className="grid gap-2">
              {visible.map((game) => (
                <li
                  key={game.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border bg-card p-2 pr-3"
                  data-testid="game-row"
                >
                  <Cover game={game} className="h-16 w-12 rounded" />
                  <div className="grid min-w-0 gap-1.5">
                    <h2 className="truncate font-semibold">{game.title}</h2>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                      <span className="font-mono font-normal text-muted-foreground">
                        {game.platform}
                      </span>
                      <GameBadges game={game} />
                    </div>
                  </div>
                  <GameActions game={game} onEdit={openEdit} onDelete={setDeleting} />
                </li>
              ))}
            </ul>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {visible.map((game) => (
                <li
                  key={game.id}
                  className="flex flex-col overflow-hidden rounded-lg border bg-card"
                  data-testid="game-card"
                >
                  <Cover game={game} className="aspect-[3/4] w-full" />
                  <div className="flex grow flex-col gap-2 p-3">
                    <h2 className="font-semibold leading-snug break-words">{game.title}</h2>
                    <p className="font-mono text-xs text-muted-foreground">{game.platform}</p>
                    <div className="flex flex-wrap gap-1.5 text-xs font-medium">
                      <GameBadges game={game} />
                    </div>
                    <div className="mt-auto flex justify-end">
                      <GameActions game={game} onEdit={openEdit} onDelete={setDeleting} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <GameDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        game={editing}
        saving={save.isPending}
        onSave={(input) => save.mutate({ id: editing?.id ?? null, input })}
        platforms={unique([...facets.platform.map((f) => f.value), ...PLATFORM_SUGGESTIONS])}
        services={unique([...facets.service.map((f) => f.value), ...SERVICE_SUGGESTIONS])}
        tags={facets.tag.map((f) => f.value)}
      />

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} games={games} />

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
    </div>
  );
}

function FacetGroup({
  title,
  facets,
  active,
  label,
  onToggle,
}: {
  title: string;
  facets: Facet[];
  active: string | undefined;
  label?: (value: string) => string;
  onToggle: (value: string) => void;
}) {
  if (facets.length === 0) return null;
  return (
    <div role="group" aria-label={title}>
      <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{title}</h2>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {facets.map((facet) => (
          <button
            key={facet.value}
            type="button"
            aria-pressed={active === facet.value}
            onClick={() => onToggle(facet.value)}
            className={cn(
              "inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors",
              active === facet.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border hover:bg-accent",
            )}
          >
            <span className="truncate">{label ? label(facet.value) : facet.value}</span>
            <span className="font-mono text-xs opacity-70">{facet.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Cover({ game, className }: { game: Game; className: string }) {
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
  return (
    <img
      src={game.cover_url}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      data-testid="game-cover"
      className={cn("shrink-0 bg-muted object-contain", className)}
    />
  );
}

function GameBadges({ game }: { game: Game }) {
  return (
    <>
      <span className={cn("rounded-full px-2.5 py-1", STATUS_TONE[game.status])}>
        {statusLabel(game.status)}
      </span>
      <span className="rounded-full bg-secondary px-2.5 py-1">
        {FORMAT_LABELS[game.format]}
        {game.service ? ` · ${game.service}` : ""}
      </span>
      {game.tags.map((tag) => (
        <span key={tag} className="rounded-full border px-2.5 py-1">
          {tag}
        </span>
      ))}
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
