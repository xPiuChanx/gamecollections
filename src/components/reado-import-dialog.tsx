import { useMemo, useState, type ChangeEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { gamesQueryOptions } from "@/lib/games-queries";
import { addImportCovers, findBookCoverByIdentifiers, findImportCover, type CoverProgress } from "@/lib/import-covers";
import { parseReadoLibrary } from "@/lib/reado-import";
import type { Game } from "@/lib/games";

export function ReadoImportDialog({ open, onOpenChange, books }: {
  open: boolean; onOpenChange: (open: boolean) => void; books: Game[];
}) {
  const [busy, setBusy] = useState(false);
  return <Dialog open={open} onOpenChange={(value) => { if (!busy) onOpenChange(value); }}>
    {open && <ReadoImportForm books={books} busy={busy} setBusy={setBusy} onClose={() => onOpenChange(false)} />}
  </Dialog>;
}

function ReadoImportForm({ books, onClose, busy, setBusy }: {
  books: Game[]; onClose: () => void; busy: boolean; setBusy: (busy: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<unknown>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [searchCovers, setSearchCovers] = useState(true);
  const [replaceCovers, setReplaceCovers] = useState(true);
  const [progress, setProgress] = useState<CoverProgress | null>(null);
  const [saving, setSaving] = useState("");
  const plan = useMemo(() => file === null ? null : parseReadoLibrary(file, books), [file, books]);

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    setFile(null);
    setError("");
    setName(selected.name);
    try {
      const data: unknown = JSON.parse(await selected.text());
      parseReadoLibrary(data, books);
      setFile(data);
    } catch (cause) {
      setError(cause instanceof Error && cause.message.startsWith("Keine READO")
        ? cause.message : "Die Datei konnte nicht gelesen werden. Bitte wähle den READO-Export als JSON.");
    }
    event.target.value = "";
  }

  async function importBooks() {
    if (!plan || (!plan.books.length && !(replaceCovers && (plan.coverUpdates.length || plan.identifierUpdates.length))) || busy) return;
    setBusy(true);
    setError("");
    let saved = 0;
    let updated = 0;
    try {
      const inputs = plan.books.map((book) => book.input);
      const rows = searchCovers ? (await addImportCovers(inputs, setProgress, undefined, true)).rows : inputs;
      for (let start = 0; start < rows.length; start += 50) {
        setSaving(`Speichern: ${saved} von ${rows.length}`);
        const batch = rows.slice(start, start + 50);
        const { error: failed } = await supabase.from("games").insert(batch);
        if (failed) throw failed;
        saved += batch.length;
      }
      if (replaceCovers) for (const cover of plan.coverUpdates) {
        const { error: failed } = await supabase.from("games").update({ cover_url: cover.cover_url }).eq("id", cover.id);
        if (failed) throw failed;
        updated++;
      }
      if (replaceCovers) for (const entry of plan.identifierUpdates) {
        let cover: string | null = null;
        if (searchCovers && entry.searchCover) {
          setSaving(`Buchcover suchen: ${updated + 1} von ${plan.identifierUpdates.length}`);
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 15000);
          try {
            cover = plan.coverUpdates.some((update) => update.id === entry.id)
              ? await findBookCoverByIdentifiers(entry.input, controller.signal)
              : await findImportCover(entry.input, controller.signal);
          } catch { /* Keep the existing cover. */ }
          finally { clearTimeout(timeout); }
        }
        const { error: failed } = await supabase.from("games")
          .update({ tags: entry.input.tags, ...(cover ? { cover_url: cover } : {}) }).eq("id", entry.id);
        if (failed) throw failed;
        updated++;
      }
      if (updated) toast.success(`${updated} Einträge aus READO aktualisiert.`);
      if (saved) toast.success(`${saved} Bücher aus READO importiert.`);
      onClose();
    } catch {
      setError(`${saved} Bücher gespeichert, ${updated} Cover übernommen. Bitte lade die Datei erneut, um fortzufahren.`);
      setFile(null);
    } finally {
      await queryClient.invalidateQueries({ queryKey: gamesQueryOptions.queryKey });
      setBusy(false);
      setSaving("");
      setProgress(null);
    }
  }

  return <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
    onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }}
    onInteractOutside={(event) => { if (busy) event.preventDefault(); }}
    onCloseAutoFocus={(event) => { if (busy) event.preventDefault(); }}>
    <DialogHeader>
      <DialogTitle>Aus READO importieren</DialogTitle>
      <DialogDescription>Wähle deinen JSON-Export aus READO. Die Datei wird im Browser gelesen.</DialogDescription>
    </DialogHeader>
    <div className="grid gap-3">
      <label htmlFor="reado-file" className="text-sm font-medium">READO-Export (.json)</label>
      <input id="reado-file" type="file" accept=".json,application/json" disabled={busy}
        onChange={(event) => void pick(event)}
        className="block w-full rounded-md border border-input text-sm file:mr-3 file:border-0 file:bg-secondary file:px-3 file:py-2" />
      {name && <p className="truncate text-sm text-muted-foreground">{name}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {plan && <>
        {(plan.coverUpdates.length > 0 || plan.identifierUpdates.length > 0) && <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={replaceCovers} disabled={busy}
            onChange={(event) => setReplaceCovers(event.target.checked)} />
          EAN/ISBN und Cover bei vorhandenen Büchern aktualisieren (gefundenes Cover ersetzt das bisherige)
        </label>}
        <p className="text-sm">{plan.books.length} neu · {plan.duplicates} Duplikate übersprungen
          {plan.missingTitles > 0 ? ` · ${plan.missingTitles} ohne Titel` : ""}</p>
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Neue Bücher anzeigen</summary>
          <ul className="mt-2 max-h-48 overflow-y-auto">
            {plan.books.map(({ row, input }) => <li key={row}>{input.title} · {input.platform}</li>)}
          </ul>
        </details>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={searchCovers} disabled={busy} onChange={(event) => setSearchCovers(event.target.checked)} />
          Cover automatisch suchen, bevorzugt anhand von EAN/ISBN
        </label>
      </>}
      {busy && <p role="status" className="text-sm text-muted-foreground">
        {progress && progress.done < progress.total
          ? `Cover werden gesucht: ${progress.done} von ${progress.total}` : saving || "Import wird vorbereitet …"}
      </p>}
    </div>
    <DialogFooter>
      <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Abbrechen</Button>
      <Button type="button" disabled={busy || !plan || (!plan.books.length && !(replaceCovers && (plan.coverUpdates.length || plan.identifierUpdates.length)))} onClick={() => void importBooks()}>
        {busy ? "Importiert …" : plan?.books.length ? `${plan.books.length} Bücher importieren` : "Einträge aktualisieren"}
      </Button>
    </DialogFooter>
  </DialogContent>;
}
