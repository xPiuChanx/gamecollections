import { useState, type FormEvent } from "react";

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FORMAT_LABELS,
  STATUSES,
  parseTags,
  type Game,
  type GameFormat,
  type GameInput,
  type GameStatus,
} from "@/lib/games";
import { cn } from "@/lib/utils";

interface GameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  game: Game | null;
  saving: boolean;
  onSave: (input: GameInput) => void;
  platforms: string[];
  genres: string[];
  services: string[];
  tags: string[];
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
  genres,
  services,
  tags,
}: GameDialogProps) {
  const [title, setTitle] = useState(game?.title ?? "");
  const [platform, setPlatform] = useState(game?.platform ?? "");
  const [genre, setGenre] = useState(game?.genre ?? "");
  const [status, setStatus] = useState<GameStatus>(game?.status ?? "backlog");
  const [format, setFormat] = useState<GameFormat>(game?.format ?? "digital");
  const [service, setService] = useState(game?.service ?? "");
  const [tagText, setTagText] = useState(game?.tags.join(", ") ?? "");

  function submit(event: FormEvent) {
    event.preventDefault();
    onSave({ title, platform, genre, status, format, service, tags: parseTags(tagText) });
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

      <div className="grid gap-4 sm:grid-cols-2">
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
        <div className="grid gap-2">
          <Label htmlFor="game-genre">Genre</Label>
          <Input
            id="game-genre"
            list="genre-options"
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            maxLength={80}
          />
          <datalist id="genre-options">
            {genres.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="game-status">Spielstatus</Label>
        <Select value={status} onValueChange={(v) => setStatus(v as GameStatus)}>
          <SelectTrigger id="game-status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
