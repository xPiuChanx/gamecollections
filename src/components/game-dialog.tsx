import { useEffect, useState, type FormEvent } from "react";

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
import { parseCoverUrl, type CoverHit } from "@/lib/covers";
import { searchGameCovers } from "@/lib/game-covers";
import {
  FORMAT_LABELS,
  parseTags,
  type Game,
  type GameFormat,
  type GameInput,
} from "@/lib/games";
import { cn } from "@/lib/utils";
import { loanInfo, LOAN_TYPES, withLoanInfo, type LoanType } from "@/lib/collection-loans";
import { visibleTags } from "@/lib/collections";
import type { BarcodeHit } from "@/lib/barcodes";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface GameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  game: Game | null;
  saving: boolean;
  onSave: (input: GameInput) => void;
  platforms: string[];
  services: string[];
  tags: string[];
  scanned?: BarcodeHit | null;
}

const FORMATS: GameFormat[] = ["digital", "retail"];

export function GameDialog(props: GameDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {/* Remounting per game resets the fields to that game's values. */}
        <GameForm key={props.game?.id ?? "new"} {...props} />
      </DialogContent>
    </Dialog>
  );
}

function GameForm({
  game,
  saving,
  onSave,
  onOpenChange,
  platforms,
  services,
  tags,
  scanned,
}: GameDialogProps) {
  const [title, setTitle] = useState(game?.title ?? scanned?.title ?? "");
  const [platform, setPlatform] = useState(game?.platform ?? scanned?.detail ?? "");
  const [format, setFormat] = useState<GameFormat>(game?.format ?? (scanned ? "retail" : "digital"));
  const [service, setService] = useState(game?.service ?? "");
  const [tagText, setTagText] = useState(visibleTags(game?.tags ?? []).join(", "));
  const [loanType, setLoanType] = useState<LoanType | null>(loanInfo(game?.tags ?? []).type);
  const [loanPerson, setLoanPerson] = useState(loanInfo(game?.tags ?? []).person);
  const [cover, setCover] = useState<string | null>(game?.cover_url ?? scanned?.cover ?? null);
  const [hits, setHits] = useState<CoverHit[]>([]);
  const [searching, setSearching] = useState(false);
  // While auto is on, the best match for the typed title becomes the cover.
  const [auto, setAuto] = useState(!(game?.cover_url ?? scanned?.cover));
  const [searchRevision, setSearchRevision] = useState(0);

  useEffect(() => {
    const query = title.trim();
    if (!auto || query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      searchGameCovers(query, platform, controller.signal)
        .then((found) => {
          if (controller.signal.aborted) return;
          setHits(found);
          setCover(found[0]?.url ?? null);
          setSearching(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [title, platform, auto, searchRevision]);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(withLoanInfo({
      title,
      platform,
      status: game?.status ?? "backlog",
      format,
      service,
      tags: parseTags(tagText),
      cover_url: cover,
    }, loanType, loanPerson));
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{game ? "Spiel bearbeiten" : "Spiel hinzufügen"}</DialogTitle>
        <DialogDescription>
          Titel und Plattform sind Pflicht, alles andere kannst du später ergänzen.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-2">
        <Label htmlFor="game-title">Titel</Label>
        <Input
          id="game-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={200}
          autoFocus
        />
      </div>

      <CoverPicker
        cover={cover}
        hits={hits}
        searching={searching}
        onPick={(url) => {
          setCover(url);
          setAuto(false);
        }}
        onSearchAgain={() => { setAuto(true); setSearchRevision((value) => value + 1); }}
      />

      <div className="grid gap-2">
        <Label htmlFor="game-platform">Plattform</Label>
        <Input
          id="game-platform"
          list="platform-options"
          value={platform}
          onChange={(e) => setPlatform(e.target.value)}
          required
          maxLength={80}
        />
        <datalist id="platform-options">
          {platforms.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Format</legend>
        <div className="grid grid-cols-2 gap-2">
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={format === f}
              onClick={() => setFormat(f)}
              className={cn(
                "h-10 rounded-md border text-sm font-medium transition-colors",
                format === f
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input hover:bg-accent",
              )}
            >
              {FORMAT_LABELS[f]}
            </button>
          ))}
        </div>
      </fieldset>

      {format === "digital" && (
        <div className="grid gap-2">
          <Label htmlFor="game-service">Dienst</Label>
          <Input
            id="game-service"
            list="service-options"
            value={service}
            onChange={(e) => setService(e.target.value)}
            placeholder="z. B. Steam"
            maxLength={80}
          />
          <datalist id="service-options">
            {services.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>
      )}

      <div className="grid gap-2">
        <Label htmlFor="game-tags">Eigene Kategorien</Label>
        <Input
          id="game-tags"
          value={tagText}
          onChange={(e) => setTagText(e.target.value)}
          placeholder="z. B. Koop, Favorit"
          maxLength={300}
        />
        <p className="text-xs text-muted-foreground">
          Mit Komma trennen.
          {tags.length > 0 && ` Bisher: ${tags.join(", ")}`}
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="game-loan-type">Ausgeliehen / verliehen</Label>
        <Select value={loanType ?? "__none__"} onValueChange={(value) => setLoanType(value === "__none__" ? null : value as LoanType)}>
          <SelectTrigger id="game-loan-type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">Keine Ausleihe</SelectItem>
            {LOAN_TYPES.map((type) => <SelectItem key={type} value={type}>{type === "geliehen" ? "Ausgeliehen" : "Verliehen"}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {loanType && <div className="grid gap-2">
        <Label htmlFor="game-loan-person">{loanType === "geliehen" ? "Ausgeliehen von" : "Verliehen an"}</Label>
        <Input id="game-loan-person" value={loanPerson} onChange={(event) => setLoanPerson(event.target.value)} maxLength={120} />
      </div>}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
          Abbrechen
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Speichert …" : "Speichern"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CoverPicker({
  cover,
  hits,
  searching,
  onPick,
  onSearchAgain,
}: {
  cover: string | null;
  hits: CoverHit[];
  searching: boolean;
  onPick: (url: string | null) => void;
  onSearchAgain: () => void;
}) {
  const [manualUrl, setManualUrl] = useState("");
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlError, setUrlError] = useState(false);

  function applyUrl() {
    const url = parseCoverUrl(manualUrl);
    if (!url) {
      setUrlError(true);
      return;
    }
    onPick(url);
    setManualUrl("");
    setEditingUrl(false);
    setUrlError(false);
  }

  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium">Cover</p>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
        <div className="flex h-32 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
          {cover ? (
            <img
              src={cover}
              alt="Gewähltes Cover"
              referrerPolicy="no-referrer"
              className="size-full object-contain"
            />
          ) : (
            <span className="px-2 text-center text-xs text-muted-foreground">
              {searching ? "Sucht …" : "Kein Cover"}
            </span>
          )}
        </div>
        <div className="grid min-w-0 content-start gap-2">
          <p className="text-xs text-muted-foreground">
            {searching
              ? "Cover wird online gesucht …"
              : hits.length > 0
                ? "Passt das Bild nicht? Wähle ein anderes:"
                : "Das Cover wird anhand des Titels online gesucht."}
          </p>
          {hits.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {hits.map((hit) => (
                <button
                  key={hit.url}
                  type="button"
                  aria-pressed={cover === hit.url}
                  aria-label={`Cover: ${hit.title}`}
                  title={hit.title}
                  onClick={() => onPick(hit.url)}
                  className={cn(
                    "h-16 w-12 overflow-hidden rounded border bg-muted",
                    cover === hit.url ? "border-primary ring-2 ring-primary" : "border-border",
                  )}
                >
                  <img
                    src={hit.url}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="size-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onSearchAgain}>
              Neu suchen
            </Button>
            {cover && !editingUrl && (
              <Button type="button" variant="outline" size="sm" onClick={() => setEditingUrl(true)}>
                Eigene Bildadresse
              </Button>
            )}
            {cover && (
              <Button type="button" variant="ghost" size="sm" onClick={() => onPick(null)}>
                Ohne Cover
              </Button>
            )}
          </div>
        </div>
      </div>
      {(!cover || editingUrl) && (
        <div className="grid gap-2">
          <Label htmlFor="manual-cover-url">Eigene Bildadresse (optional)</Label>
          <Input
            id="manual-cover-url"
            inputMode="url"
            placeholder="https://..."
            value={manualUrl}
            onFocus={() => setEditingUrl(true)}
            onChange={(event) => { setManualUrl(event.target.value); setUrlError(false); }}
            onKeyDown={(event) => {
              if (event.key === "Enter") { event.preventDefault(); applyUrl(); }
            }}
          />
          <p className="text-xs text-muted-foreground">Direkte Adresse des Bildes einfügen.</p>
          {urlError && <p role="alert" className="text-xs text-destructive">Bitte eine gültige Bildadresse eingeben.</p>}
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={applyUrl}>
            Bildadresse übernehmen
          </Button>
          {cover && (
            <Button type="button" variant="ghost" size="sm" className="justify-self-start"
              onClick={() => { setEditingUrl(false); setManualUrl(""); setUrlError(false); }}>
              Abbrechen
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
