import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet } from "lucide-react";
import { useMemo, useState, type ChangeEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import {
  planImport,
  type ImportEntry,
  type SkipReason,
} from "@/lib/game-import";
import { collectionExcelColumns, parseCollectionImportRows, type CollectionParsedSheet } from "@/lib/collection-excel";
import { COLLECTIONS, type CollectionType } from "@/lib/collections";
import { gamesQueryOptions } from "@/lib/games-queries";
import { FORMAT_LABELS, type Game } from "@/lib/games";
import { addImportCovers, prepareSteamImportCovers, type CoverProgress } from "@/lib/import-covers";
import { parseSteamCsv } from "@/lib/steam-csv";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  games: Game[];
  collection: CollectionType;
}

const BATCH = 500;

export function ImportDialog({ open, onOpenChange, games, collection }: ImportDialogProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!busy) onOpenChange(value); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <ImportForm key={collection} games={games} collection={collection} onClose={() => onOpenChange(false)} onBusyChange={setBusy} />
      </DialogContent>
    </Dialog>
  );
}

function skipReasonText(entry: ImportEntry, reason: SkipReason, match: string | undefined, collection: CollectionType) {
  const where = collection === "games"
    ? `${entry.input.platform}, ${FORMAT_LABELS[entry.input.format]}`
    : entry.input.platform;
  if (reason === "no-platform") return "Plattform fehlt";
  if (reason === "similar" && match) return `ähnlich wie „${match}“ in der Sammlung (${where})`;
  return `schon in der Sammlung (${where})`;
}

function ImportForm({ games, collection, onClose, onBusyChange }: {
  games: Game[]; collection: CollectionType; onClose: () => void; onBusyChange: (busy: boolean) => void;
}) {
  const definition = COLLECTIONS.find((entry) => entry.value === collection)!;
  const queryClient = useQueryClient();
  const [sheet, setSheet] = useState<CollectionParsedSheet | null>(null);
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [coverProgress, setCoverProgress] = useState<CoverProgress | null>(null);
  // Row numbers of held-back games the user wants imported anyway.
  const [forced, setForced] = useState<Set<number>>(new Set());

  const plan = useMemo(() => (sheet ? planImport(sheet.entries, games) : null), [sheet, games]);
  const toImport = plan
    ? [...plan.add, ...plan.skipped.filter((s) => forced.has(s.entry.row)).map((s) => s.entry)]
    : [];

  async function pickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setReading(true);
    setError("");
    setCoverProgress(null);
    setSheet(null);
    setForced(new Set());
    setFileName(file.name);
    try {
      let parsed: CollectionParsedSheet;
      if (collection === "games" && /\.csv$/i.test(file.name)) {
        parsed = parseSteamCsv(await file.text());
      } else {
        const { readSheet } = await import("read-excel-file/browser");
        parsed = parseCollectionImportRows(await readSheet(file), collection);
      }
      if (parsed.entries.length === 0) setError(`In dieser Datei wurden keine Einträge für ${definition.label} gefunden.`);
      else setSheet(parsed);
    } catch (cause) {
      console.error(cause);
      if (collection === "games" && /\.csv$/i.test(file.name)) {
        setError(cause instanceof Error ? cause.message : "Die CSV-Datei konnte nicht gelesen werden.");
        return;
      }
      setError("Die Datei konnte nicht gelesen werden. Bitte wähle eine Datei im Format .xlsx.");
    } finally {
      setReading(false);
    }
  }

  function toggleForced(row: number) {
    setForced((prev) => {
      const next = new Set(prev);
      if (next.has(row)) next.delete(row);
      else next.add(row);
      return next;
    });
  }

  const run = useMutation({
    onMutate: () => {
      onBusyChange(true);
      setCoverProgress(null);
    },
    mutationFn: async () => {
      const prepared = await prepareSteamImportCovers(toImport.map((entry) => entry.input));
      const { rows, found, missing } = await addImportCovers(
        prepared, setCoverProgress,
      );
      for (let start = 0; start < rows.length; start += BATCH) {
        const { error: failed } = await supabase
          .from("games")
          .insert(rows.slice(start, start + BATCH));
        if (failed) throw failed;
      }
      return { count: rows.length, found, missing };
    },
    onSuccess: ({ count, found, missing }) => {
      toast.success(count === 1 ? "1 Eintrag importiert" : `${count} Einträge importiert`, {
        description: missing > 0
          ? `${found} Cover gefunden, für ${missing} Einträge fehlt noch ein Cover.`
          : found > 0 ? `${found} Cover automatisch ergänzt.` : "Vorhandene Cover übernommen.",
      });
      onClose();
    },
    onError: () => toast.error("Der Import hat nicht vollständig geklappt."),
    onSettled: () => {
      onBusyChange(false);
      return queryClient.invalidateQueries({ queryKey: gamesQueryOptions.queryKey });
    },
  });

  return (
    <div className="grid min-w-0 gap-5">
      <DialogHeader>
        <DialogTitle>{definition.label} importieren</DialogTitle>
        <DialogDescription>
          Importiert wird nur in {definition.label}. Verwende am besten diese Spaltenüberschriften{" "}
          {collectionExcelColumns(collection).filter(([field]) => field !== "collection")
            .map(([, label]) => label).join(", ")}.
          {" "}Gelesen wird das erste Tabellenblatt. Fehlende Cover werden automatisch gesucht.
          {collection === "games" && " Ohne Überschriften gilt Titel, Format, Store, Plattform."}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-2">
        {collection === "games" && <p className="text-xs text-muted-foreground">
          Steam-CSV mit einer Spalte „Name“ oder „Titel“ wird als PC · Digital · Steam importiert.
          Eine App-ID-Spalte kann für Cover verwendet werden. Spielzeiten werden nicht gespeichert.
        </p>}
        <label htmlFor="import-file" className="text-sm font-medium">
          {collection === "games" ? "Importdatei (.xlsx oder Steam-CSV)" : "Importdatei (.xlsx)"}
        </label>
        <input
          id="import-file"
          type="file"
          accept={collection === "games" ? ".csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
          onChange={(e) => void pickFile(e)}
          disabled={reading || run.isPending}
          className="block w-full min-w-0 rounded-md border border-input bg-transparent text-sm file:mr-3 file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm file:font-medium file:text-secondary-foreground"
        />
        {reading && <p className="text-sm text-muted-foreground">Datei wird gelesen …</p>}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      {plan && sheet && (
        <div className="grid min-w-0 gap-4" data-testid="import-plan">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-lg border bg-card p-3">
            <FileSpreadsheet className="size-5 shrink-0 text-primary" />
            <div className="min-w-0 text-sm">
              <p className="truncate font-medium">{fileName}</p>
              <p className="text-muted-foreground" data-testid="import-summary">
                {sheet.entries.length} Einträge in der Liste · {plan.add.length} neu ·{" "}
                {plan.skipped.length} nicht importiert
              </p>
            </div>
          </div>

          {plan.skipped.length > 0 && (
            <div className="grid min-w-0 gap-2">
              <h3 className="text-sm font-medium">Wird nicht importiert</h3>
              <ul className="grid max-h-72 gap-1.5 overflow-y-auto pr-1">
                {plan.skipped.map(({ entry, reason, match }) => {
                  const on = forced.has(entry.row);
                  return (
                    <li
                      key={entry.row}
                      data-testid="import-skipped"
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border p-2 pl-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{entry.input.title}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          Zeile {entry.row} · {skipReasonText(entry, reason, match, collection)}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={on ? "default" : "outline"}
                        aria-pressed={on}
                        aria-label={`${entry.input.title} (Zeile ${entry.row}) trotzdem importieren`}
                        onClick={() => toggleForced(entry.row)}
                      >
                        {on ? "Wird importiert" : "Trotzdem importieren"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-muted-foreground">
                Ein Eintrag gilt als schon vorhanden, wenn Detail und Format übereinstimmen und
                der Titel gleich ist oder alle Wörter des einen Titels im anderen vorkommen.
              </p>
            </div>
          )}

          {sheet.unreadable.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Ohne Titel und deshalb übersprungen: Zeile {sheet.unreadable.join(", ")}.
            </p>
          )}
          {sheet.otherCollections.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Zu einer anderen Sammlung gehörende Zeilen wurden übersprungen: {sheet.otherCollections.join(", ")}.
            </p>
          )}

          {plan.add.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">
                Neue Einträge anzeigen ({plan.add.length})
              </summary>
              <ul className="mt-2 grid max-h-48 gap-1 overflow-y-auto pr-1">
                {plan.add.map((entry) => (
                  <li key={entry.row} className="truncate">
                    {entry.input.title}{" "}
                    <span className="text-xs text-muted-foreground">
                      · {entry.input.platform}{collection !== "consoles" ? ` · ${FORMAT_LABELS[entry.input.format]}` : ""}
                      {entry.input.service ? ` · ${entry.input.service}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {run.isPending && <div role="status" aria-live="polite" className="grid gap-2 text-sm text-muted-foreground">
        <p>{coverProgress && coverProgress.done < coverProgress.total
          ? `Cover werden gesucht … ${coverProgress.done} von ${coverProgress.total}`
          : "Einträge werden gespeichert …"}</p>
        {coverProgress && coverProgress.total > 0 && <progress
          aria-label="Fortschritt der Coversuche"
          className="h-2 w-full accent-primary"
          value={coverProgress.done}
          max={coverProgress.total}
        />}
      </div>}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose} disabled={run.isPending}>
          Abbrechen
        </Button>
        <Button
          type="button"
          disabled={toImport.length === 0 || run.isPending}
          onClick={() => run.mutate()}
        >
          {run.isPending
            ? "Importiert …"
            : toImport.length === 1
              ? "1 Eintrag importieren"
              : `${toImport.length} Einträge importieren`}
        </Button>
      </DialogFooter>
    </div>
  );
}
