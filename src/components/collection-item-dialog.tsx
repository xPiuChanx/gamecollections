import { useEffect, useRef, useState, type FormEvent } from "react";
import { CoverPicker } from "@/components/game-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  COLLECTIONS, bookEans, bookIsbns, collectionStatus, collectionStatuses, collectionStatusLabel, filmYear, visibleTags, withCollection, withFilmYear, withBookIsbns, withBookEans,
  type CollectionType,
} from "@/lib/collections";
import {
  searchBooks, searchConsoleManufacturer, searchFilms, type BookHit, type FilmHit,
} from "@/lib/collection-lookup";
import { bookCoverHits, filmCoverHits, preferWikipediaCovers } from "@/lib/collection-covers";
import { searchCoversFor, type CoverHit } from "@/lib/covers";
import { parseTags, type Game, type GameInput, type GameStatus, type GameFormat } from "@/lib/games";
import { loanInfo, LOAN_TYPES, withLoanInfo, type LoanType } from "@/lib/collection-loans";
import type { BarcodeHit } from "@/lib/barcodes";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collection: CollectionType;
  item: Game | null;
  saving: boolean;
  onSave: (input: GameInput) => void;
  scanned?: BarcodeHit | null;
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

function ItemForm({ collection, item, saving, onSave, onOpenChange, scanned }: Props) {
  const definition = COLLECTIONS.find((entry) => entry.value === collection)!;
  const [title, setTitle] = useState(item?.title ?? scanned?.title ?? "");
  const [detail, setDetail] = useState(item?.platform ?? scanned?.detail ?? "");
  const [status, setStatus] = useState<GameStatus>(collectionStatus(item?.status ?? "backlog", collection));
  const [loanType, setLoanType] = useState<LoanType | null>(loanInfo(item?.tags ?? []).type);
  const [loanPerson, setLoanPerson] = useState(loanInfo(item?.tags ?? []).person);
  const [format, setFormat] = useState<GameFormat>(item?.format ?? "retail");
  const [service, setService] = useState(item?.service ?? "");
  const [tags, setTags] = useState(visibleTags(item?.tags ?? []).join(", "));
  const [cover, setCover] = useState(item?.cover_url ?? scanned?.cover ?? "");
  const [bookHits, setBookHits] = useState<BookHit[]>([]);
  const [bookChoice, setBookChoice] = useState("");
  const [filmHits, setFilmHits] = useState<FilmHit[]>([]);
  const [filmChoice, setFilmChoice] = useState("");
  const [year, setYear] = useState(filmYear(item?.tags ?? []) || scanned?.year || "");
  const [hits, setHits] = useState<CoverHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [revision, setRevision] = useState(0);
  const detailEdited = useRef(Boolean((item?.platform && item.platform !== "Unbekannt") || scanned?.detail));
  const coverEdited = useRef(Boolean(item?.cover_url || scanned?.cover));
  const yearEdited = useRef(Boolean(filmYear(item?.tags ?? []) || scanned?.year));
  const automatic = collection !== "games";

  useEffect(() => {
    const query = title.trim();
    if (!automatic || query.length < 2) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => {
      setSearching(true);
      async function lookup() {
        if (collection === "books") {
          let books: BookHit[] = [];
          try { books = await searchBooks(query, signal); } catch { /* Cover search can still work. */ }
          if (signal.aborted) return;
          setBookHits(books);
          const first = books[0];
          setBookChoice(first?.key ?? "");
          if (first && !detailEdited.current) setDetail(first.authors.join(", "));
          await showPreferredCovers("book", bookCoverHits(books));
        } else if (collection === "films") {
          let films: FilmHit[] = [];
          try { films = await searchFilms(query, signal); } catch { /* Cover search can still work. */ }
          if (signal.aborted) return;
          setFilmHits(films);
          const first = films[0];
          setFilmChoice(first?.key ?? "");
          if (first && !detailEdited.current) setDetail(first.directors.join(", "));
          if (first && !yearEdited.current) setYear(first.year ? String(first.year) : "");
          await showPreferredCovers("film", filmCoverHits(films));
        } else {
          await Promise.all([
            (async () => {
              try {
                const maker = await searchConsoleManufacturer(query, signal);
                if (!signal.aborted && maker && !detailEdited.current) setDetail(maker);
              } catch { /* Manufacturer can be entered manually. */ }
            })(),
            findCovers("video game console"),
          ]);
        }
      }
      async function showPreferredCovers(kind: "book" | "film", fallback: CoverHit[]) {
        try {
          const found = await preferWikipediaCovers(query, kind, async () => fallback, signal);
          if (signal.aborted) return;
          setHits(found);
          if (!coverEdited.current) setCover(found[0]?.url ?? "");
        } catch { /* A missing online cover does not prevent saving. */ }
      }
      async function findCovers(kind: string) {
        try {
          const found = await searchCoversFor(query, kind, signal);
          if (signal.aborted) return;
          setHits(found);
          if (!coverEdited.current) setCover(found[0]?.url ?? "");
        } catch { /* A missing online cover does not prevent saving. */ }
      }
      void lookup().finally(() => { if (!signal.aborted) setSearching(false); });
    }, 500);
    return () => {
      clearTimeout(timer);
      controller.abort();
      setSearching(false);
    };
  }, [title, collection, automatic, revision]);

  function changeTitle(value: string) {
    setTitle(value);
    if (!automatic) return;
    detailEdited.current = false;
    coverEdited.current = false;
    setDetail("");
    setCover("");
    setBookHits([]);
    setBookChoice("");
    setFilmHits([]);
    setFilmChoice("");
    yearEdited.current = false;
    setYear("");
    setHits([]);
  }

  function chooseBook(key: string) {
    const book = bookHits.find((entry) => entry.key === key);
    if (!book) return;
    setBookChoice(key);
    detailEdited.current = true;
    setDetail(book.authors.join(", "));
    coverEdited.current = true;
    setCover(book.cover ?? "");
  }

  function chooseFilm(key: string) {
    const film = filmHits.find((entry) => entry.key === key);
    if (!film) return;
    setFilmChoice(key);
    detailEdited.current = true;
    setDetail(film.directors.join(", "));
    yearEdited.current = true;
    setYear(film.year ? String(film.year) : "");
    coverEdited.current = true;
    setCover(film.cover ?? "");
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    const input = withCollection({
      title: title.trim(), platform: detail.trim() || "Unbekannt",
      status: collection === "films" ? item?.status ?? status : collection === "consoles" && !item ? "finished" : status,
      format: collection === "consoles" ? "retail" : format,
      service: collection !== "consoles" && format === "digital" ? service.trim() || null : null,
      tags: parseTags(tags), cover_url: cover.trim() || null,
    }, collection);
    const updated = collection === "films" ? withFilmYear(input, year) : collection === "books"
      ? withBookEans(withBookIsbns(input, item?.title === title.trim() ? bookIsbns(item.tags) : scanned?.isbn ? [scanned.isbn] : []),
        item?.title === title.trim() ? bookEans(item.tags) : []) : input;
    onSave(withLoanInfo(updated, loanType, loanPerson));
  }
  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{definition.singular} {item ? "bearbeiten" : "hinzufügen"}</DialogTitle>
        <DialogDescription>Angaben zur Sammlung eintragen.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor="item-title">Titel</Label>
        <Input id="item-title" value={title} onChange={(e) => changeTitle(e.target.value)} required maxLength={200} autoFocus />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="item-detail">{definition.detail}</Label>
        <Input id="item-detail" value={detail} onChange={(e) => { detailEdited.current = true; setDetail(e.target.value); }} maxLength={200} />
        {searching && automatic && <p className="text-xs text-muted-foreground">Angaben werden gesucht …</p>}
      </div>
      {collection === "books" && bookHits.length > 1 && <div className="grid gap-2">
        <Label htmlFor="book-choice">Passenden Buchtreffer auswählen</Label>
        <Select value={bookChoice} onValueChange={chooseBook}>
          <SelectTrigger id="book-choice"><SelectValue /></SelectTrigger>
          <SelectContent>
            {bookHits.map((book) => <SelectItem key={book.key} value={book.key}>
              {book.title} · {book.authors.join(", ") || "Autor unbekannt"}{book.year ? ` (${book.year})` : ""}
            </SelectItem>)}
          </SelectContent>
        </Select>
      </div>}
      {collection === "films" && filmHits.length > 1 && <div className="grid gap-2">
        <Label htmlFor="film-choice">Passenden Film auswählen</Label>
        <Select value={filmChoice} onValueChange={chooseFilm}>
          <SelectTrigger id="film-choice"><SelectValue /></SelectTrigger>
          <SelectContent>
            {filmHits.map((film) => <SelectItem key={film.key} value={film.key}>
              {film.title}{film.year ? ` (${film.year})` : ""} · {film.directors.join(", ") || "Regie unbekannt"}
              {film.description ? ` · ${film.description}` : ""}
            </SelectItem>)}
          </SelectContent>
        </Select>
      </div>}
      {collection === "films" && <div className="grid gap-2">
        <Label htmlFor="film-year">Erscheinungsjahr</Label>
        <Input id="film-year" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={year}
          placeholder="Wird automatisch gesucht" onChange={(event) => { yearEdited.current = true; setYear(event.target.value); }} />
      </div>}
      {collection !== "consoles" && collection !== "films" && <div className="grid gap-2">
        <Label htmlFor="item-status">Status</Label>
        <Select value={status} onValueChange={(v) => setStatus(v as GameStatus)}>
          <SelectTrigger id="item-status"><SelectValue /></SelectTrigger>
          <SelectContent>
            {collectionStatuses(collection).map((s) => <SelectItem key={s.value} value={s.value}>{collectionStatusLabel(s.value, collection)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>}
      {collection !== "consoles" && <div className="grid gap-2">
        <Label htmlFor="item-format">Format</Label>
        <Select value={format} onValueChange={(v) => setFormat(v as GameFormat)}>
          <SelectTrigger id="item-format"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="retail">Physisch</SelectItem>
            <SelectItem value="digital">Digital</SelectItem>
          </SelectContent>
        </Select>
      </div>}
      {collection !== "consoles" && format === "digital" && <div className="grid gap-2">
        <Label htmlFor="item-service">Bezugsdienst</Label>
        <Input id="item-service" value={service} onChange={(e) => setService(e.target.value)} maxLength={80} />
      </div>}
      <div className="grid gap-2">
        <Label htmlFor="item-tags">Eigene Kategorien</Label>
        <Input id="item-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Mit Komma trennen" maxLength={300} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="item-loan-type">Ausgeliehen / verliehen</Label>
        <Select value={loanType ?? "__none__"} onValueChange={(value) => setLoanType(value === "__none__" ? null : value as LoanType)}>
          <SelectTrigger id="item-loan-type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">Keine Ausleihe</SelectItem>
            {LOAN_TYPES.map((type) => <SelectItem key={type} value={type}>{type === "geliehen" ? "Ausgeliehen" : "Verliehen"}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {loanType && <div className="grid gap-2">
        <Label htmlFor="item-loan-person">{loanType === "geliehen" ? "Ausgeliehen von" : "Verliehen an"}</Label>
        <Input id="item-loan-person" value={loanPerson} onChange={(event) => setLoanPerson(event.target.value)} maxLength={120} />
      </div>}
      {automatic ? <CoverPicker
        cover={cover || null}
        hits={hits}
        searching={searching}
        onPick={(url) => { coverEdited.current = true; setCover(url ?? ""); }}
        onSearchAgain={() => { coverEdited.current = false; setRevision((value) => value + 1); }}
      /> : <div className="grid gap-2">
        <Label htmlFor="item-cover">Cover-Link (optional)</Label>
        <Input id="item-cover" type="url" pattern="https://.+" value={cover} onChange={(e) => setCover(e.target.value)} placeholder="https://…" />
      </div>}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Abbrechen</Button>
        <Button type="submit" disabled={saving}>{saving ? "Speichert …" : "Speichern"}</Button>
      </DialogFooter>
    </form>
  );
}
