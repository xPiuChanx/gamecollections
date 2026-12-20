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
  parseImportRows,
  planImport,
  type ImportEntry,
  type ParsedSheet,
  type SkipReason,
} from "@/lib/game-import";
import { gamesQueryOptions } from "@/lib/games-queries";
import { FORMAT_LABELS, type Game } from "@/lib/games";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  games: Game[];
}

const BATCH = 500;

export function ImportDialog({ open, onOpenChange, games }: ImportDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <ImportForm games={games} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function skipReasonText(entry: ImportEntry, reason: SkipReason, match: string | undefined) {
  const where = `${entry.input.platform}, ${FORMAT_LABELS[entry.input.format]}`;
  if (reason === "no-platform") return "Konsole fehlt";
  if (reason === "similar" && match) return `ähnlich wie „${match}“ in der Sammlung (${where})`;
  return `schon in der Sammlung (${where})`;
}

function ImportForm({ games, onClose }: { games: Game[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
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
    setSheet(null);
    setForced(new Set());
    setFileName(file.name);
    try {
      const { readSheet } = await import("read-excel-file/browser");
      const parsed = parseImportRows(await readSheet(file));
      if (parsed.entries.length === 0) setError("In dieser Datei wurden keine Spiele gefunden.");
      else setSheet(parsed);
    } catch (cause) {
      console.error(cause);
      setError("Die Datei konnte nicht gelesen werden. Bitte wähle eine Excel-Datei (.xlsx).");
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
    mutationFn: async () => {
      const rows = toImport.map((entry) => entry.input);
      for (let start = 0; start < rows.length; start += BATCH) {
        const { error: failed } = await supabase
          .from("games")
          .insert(rows.slice(start, start + BATCH));
        if (failed) throw failed;
      }
      return rows.length;
    },
    onSuccess: (count) => {
      toast.success(count === 1 ? "1 Spiel importiert" : `${count} Spiele importiert`);
      onClose();
    },
    onError: () => toast.error("Der Import hat nicht vollständig geklappt."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: gamesQueryOptions.queryKey }),
  });

  return (
    <div className="grid min-w-0 gap-5">
      <DialogHeader>
        <DialogTitle>Spiele aus Excel importieren</DialogTitle>
        <DialogDescription>
          Spalte 1: Spielname · Spalte 2: Disc oder Digital · Spalte 3: digitaler Store · Spalte 4:
          Konsole. Gelesen wird das erste Tabellenblatt.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-2">
        <label htmlFor="import-file" className="text-sm font-medium">
          Excel-Datei (.xlsx)
        </label>
        <input
          id="import-file"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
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
                {sheet.entries.length} Spiele in der Liste · {plan.add.length} neu ·{" "}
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
                          Zeile {entry.row} · {skipReasonText(entry, reason, match)}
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
                Ein Spiel gilt als schon vorhanden, wenn Konsole und Disc/Digital übereinstimmen und
                der Titel gleich ist oder alle Wörter des einen Titels im anderen vorkommen. Ohne
                Konsole wird es als „Unbekannt“ eingetragen.
              </p>
            </div>
          )}

          {sheet.unreadable.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Ohne Spielnamen und deshalb übersprungen: Zeile {sheet.unreadable.join(", ")}.
            </p>
          )}

          {plan.add.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">
                Neue Spiele anzeigen ({plan.add.length})
              </summary>
              <ul className="mt-2 grid max-h-48 gap-1 overflow-y-auto pr-1">
                {plan.add.map((entry) => (
                  <li key={entry.row} className="truncate">
                    {entry.input.title}{" "}
                    <span className="text-xs text-muted-foreground">
                      · {entry.input.platform} · {FORMAT_LABELS[entry.input.format]}
                      {entry.input.service ? ` · ${entry.input.service}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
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
              ? "1 Spiel importieren"
              : `${toImport.length} Spiele importieren`}
        </Button>
      </DialogFooter>
    </div>
  );
}
