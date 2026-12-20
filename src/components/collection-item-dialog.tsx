import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { COLLECTIONS, collectionStatusLabel, visibleTags, withCollection, type CollectionType } from "@/lib/collections";
import { STATUSES, parseTags, type Game, type GameInput, type GameStatus, type GameFormat } from "@/lib/games";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collection: CollectionType;
  item: Game | null;
  saving: boolean;
  onSave: (input: GameInput) => void;
}

export function CollectionItemDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <ItemForm key={props.item?.id ?? props.collection} {...props} />
      </DialogContent>
    </Dialog>
  );
}

function ItemForm({ collection, item, saving, onSave, onOpenChange }: Props) {
  const definition = COLLECTIONS.find((entry) => entry.value === collection)!;
  const [title, setTitle] = useState(item?.title ?? "");
  const [detail, setDetail] = useState(item?.platform ?? "");
  const [status, setStatus] = useState<GameStatus>(item?.status ?? "backlog");
  const [format, setFormat] = useState<GameFormat>(item?.format ?? "retail");
  const [service, setService] = useState(item?.service ?? "");
  const [tags, setTags] = useState(visibleTags(item?.tags ?? []).join(", "));
  const [cover, setCover] = useState(item?.cover_url ?? "");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    onSave(withCollection({
      title: title.trim(), platform: detail.trim() || "Unbekannt", status, format,
      service: format === "digital" ? service.trim() || null : null,
      tags: parseTags(tags), cover_url: cover.trim() || null,
    }, collection));
  }
  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{definition.singular} {item ? "bearbeiten" : "hinzufügen"}</DialogTitle>
        <DialogDescription>Angaben zur Sammlung eintragen.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor="item-title">Titel / Bezeichnung</Label>
        <Input id="item-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} autoFocus />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="item-detail">{definition.detail}</Label>
        <Input id="item-detail" value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={80} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="item-status">Status</Label>
        <Select value={status} onValueChange={(v) => setStatus(v as GameStatus)}>
          <SelectTrigger id="item-status"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{collectionStatusLabel(s.value, collection)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="item-format">Format</Label>
        <Select value={format} onValueChange={(v) => setFormat(v as GameFormat)}>
          <SelectTrigger id="item-format"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="retail">Physisch</SelectItem>
            <SelectItem value="digital">Digital</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {format === "digital" && <div className="grid gap-2">
        <Label htmlFor="item-service">Bezugsdienst</Label>
        <Input id="item-service" value={service} onChange={(e) => setService(e.target.value)} maxLength={80} />
      </div>}
      <div className="grid gap-2">
        <Label htmlFor="item-tags">Eigene Kategorien</Label>
        <Input id="item-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Mit Komma trennen" maxLength={300} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="item-cover">Cover-Link (optional)</Label>
        <Input id="item-cover" type="url" pattern="https://.+" value={cover} onChange={(e) => setCover(e.target.value)} placeholder="https://…" />
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Abbrechen</Button>
        <Button type="submit" disabled={saving}>{saving ? "Speichert …" : "Speichern"}</Button>
      </DialogFooter>
    </form>
  );
}
