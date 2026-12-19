import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ChangeEvent } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { planImport, type ImportPlan } from "@/lib/game-import";
import { FORMAT_LABELS, type Game } from "@/lib/games";
import { gamesQueryOptions } from "@/lib/games-queries";

const CHUNK = 200;

export function ImportDialog({
  open,
  onOpenChange,
  existing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existing: Game[];
}) {
  const queryClient = useQueryClient();
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  function close(next: boolean) {
    if (!next) {
      setPlan(null);
      setFileError(null);
    }
    onOpenChange(next);
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPlan(null);
    setFileError(null);
    if (!file) return;
    setReading(true);
    try {
      // Loaded on demand: the Excel reader only works in the browser.
      const { readSheet } = await import("read-excel-file/browser");
      const rows = await readSheet(file);
      setPlan(planImport(rows, existing));
    } catch (error) {
      console.error(error);
      setFileError("Die Datei konnte nicht gelesen werden. Bitte wähle eine Excel-Datei (.xlsx).");
    } finally {
      setReading(false);
    }
  }

  const run = useMutation({
    mutationFn: async (games: ImportPlan["games"]) => {
      let done = 0;
      for (let i = 0; i < games.length; i += CHUNK) {
        const chunk = games.slice(i, i + CHUNK);
        const { error } = await supabase.from("games").insert(chunk);
        if (error) throw Object.assign(error, { done });
        done += chunk.length;
      }
      return done;
    },
    onSuccess: (done) => {
      toast.success(`${done} Spiele importiert`);
      close(false);
    },
    onError: (error) => {
      const done = "done" in error && typeof error.done === "number" ? error.done : 0;
      toast.error(`Der Import wurde abgebrochen. ${done} Spiele wurden eingefügt.`);
      close(false);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: gamesQueryOptions.queryKey }),
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Excel-Liste importieren</DialogTitle>
          <DialogDescription>
            Spalte 1: Spielname · Spalte 2: Disc oder Digital · Spalte 3: Store (nur bei Digital) ·
            Spalte 4: Konsole
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          <Label htmlFor="import-file">Excel-Datei (.xlsx)</Label>
          <Input
            id="import-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => void onFile(e)}
          />
          {reading && <p className="text-sm text-muted-foreground">Liest Datei …</p>}
          {fileError && (
            <p role="alert" className="text-sm text-destructive">
              {fileError}
            </p>
          )}
        </div>

        {plan && (
          <div className="grid gap-4">
            <p className="text-sm font-medium" data-testid="import-summary">
              {plan.games.length} Spiele werden importiert, {plan.skipped.length} übersprungen
            </p>
            {plan.games.length > 0 && (
              <div className="max-h-56 overflow-y-auto rounded-md border">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-card font-mono text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="p-2 font-normal">Spiel</th>
                      <th className="p-2 font-normal">Format</th>
                      <th className="p-2 font-normal">Konsole</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.games.map((game) => (
                      <tr key={`${game.title}|${game.platform}`} className="border-t">
                        <td className="p-2 break-words">{game.title}</td>
                        <td className="p-2">
                          {FORMAT_LABELS[game.format]}
                          {game.service ? ` · ${game.service}` : ""}
                        </td>
                        <td className="p-2">{game.platform}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {plan.skipped.length > 0 && (
              <div>
                <p className="text-sm text-muted-foreground">Übersprungene Zeilen:</p>
                <ul className="mt-1 max-h-32 overflow-y-auto text-sm text-muted-foreground">
                  {plan.skipped.map((row) => (
                    <li key={row.row}>
                      Zeile {row.row}
                      {row.title ? ` (${row.title})` : ""}: {row.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => close(false)}>
            Abbrechen
          </Button>
          <Button
            type="button"
            disabled={!plan || plan.games.length === 0 || run.isPending}
            onClick={() => plan && run.mutate(plan.games)}
          >
            {run.isPending ? "Importiert …" : "Importieren"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
