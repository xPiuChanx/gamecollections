import { useCallback, useEffect, useRef, useState } from "react";
import { Barcode, Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { lookupBarcode } from "@/lib/barcode.functions";
import { normalizeBarcode, type BarcodeHit, type ScannableCollection } from "@/lib/barcodes";
import { createBarcodeReader } from "@/lib/barcode-reader";
import { scanVideoFrame } from "@/lib/barcode-enhancement";
import { openScannerCamera, stopCamera } from "@/lib/scanner-camera";

function CameraView({ onScan, onError }: { onScan: (code: string) => void; onError: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const callbacks = useRef({ onScan, onError });
  callbacks.current = { onScan, onError };
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    async function start() {
      try {
        const reader = await createBarcodeReader();
        if (stopped || !video.current) return;
        stream = await openScannerCamera(controller.signal);
        const element = video.current;
        if (stopped || !element) { stopCamera(stream); return; }
        element.srcObject = stream;
        await element.play();
        if (stopped) return;
        const original = document.createElement("canvas");
        const enhanced = document.createElement("canvas");
        let attempt = 0;
        function scan() {
          if (stopped) return;
          let code: string | null = null;
          try { code = scanVideoFrame(element!, reader, original, enhanced, attempt++); } catch { /* Wait for the next frame. */ }
          if (code) {
            stopped = true;
            if (stream) stopCamera(stream);
            callbacks.current.onScan(code);
            return;
          }
          timer = setTimeout(scan, 200);
        }
        scan();
      } catch {
        if (!stopped) callbacks.current.onError();
      }
    }
    void start();
    return () => {
      stopped = true;
      controller.abort();
      if (timer) clearTimeout(timer);
      if (stream) stopCamera(stream);
      if (video.current) video.current.srcObject = null;
    };
  }, []);
  return <div className="grid gap-2">
    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-md bg-black">
      <video ref={video} className="absolute inset-0 size-full object-cover" muted playsInline autoPlay />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-[10%] top-1/4 h-1/2 rounded border border-white/60" />
    </div>
    <p className="text-xs text-muted-foreground">
      Barcode ins Feld halten und etwas Abstand lassen. Das Bild wird automatisch nachgeschärft und durchsucht.
    </p>
  </div>;
}
export function BarcodeScanner({ collection, onApply }: {
  collection: ScannableCollection;
  onApply: (hit: BarcodeHit) => void;
}) {
  const [open, setOpen] = useState(false);
  const [camera, setCamera] = useState(false);
  const [code, setCode] = useState("");
  const [hits, setHits] = useState<BarcodeHit[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(0);

  function changeOpen(next: boolean) {
    request.current++;
    setOpen(next);
    setCamera(next);
    setCode("");
    setHits([]);
    setMessage("");
    setBusy(false);
  }

  const search = useCallback(async (value: string) => {
    setCamera(false);
    setHits([]);
    const normalized = normalizeBarcode(value);
    if (!normalized) { setMessage("Bitte einen gültigen EAN-, UPC- oder ISBN-Code eingeben."); return; }
    const id = ++request.current;
    setCode(normalized);
    setBusy(true);
    setMessage("");
    try {
      const results = await lookupBarcode({ data: { code: normalized, collection } });
      if (id !== request.current) return;
      setHits(results);
      if (!results.length) setMessage("Kein Treffer. Du kannst den Eintrag über den Titel hinzufügen.");
    } catch {
      if (id === request.current) setMessage("Die Suche ist derzeit nicht verfügbar. Bitte später erneut versuchen oder den Titel eingeben.");
    } finally {
      if (id === request.current) setBusy(false);
    }
  }, [collection]);

  const cameraError = useCallback(() => {
    setCamera(false);
    setMessage("Die Kamera konnte nicht geöffnet werden. Prüfe die Kamerafreigabe oder gib den Code ein.");
  }, []);

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline"><Barcode /> Barcode scannen</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Barcode scannen</DialogTitle>
          <DialogDescription>Halte den Strichcode vor die Kamera oder gib die Nummer ein.</DialogDescription>
        </DialogHeader>
        {camera ? <CameraView onScan={(value) => void search(value)} onError={cameraError} /> :
          <Button type="button" variant="outline" onClick={() => { setMessage(""); setCamera(true); }}><Camera /> Kamera starten</Button>}
        <div className="flex gap-2">
          <Input aria-label="Barcode oder ISBN" placeholder="Barcode oder ISBN" value={code}
            onChange={(event) => setCode(event.target.value)} onKeyDown={(event) => {
              if (event.key === "Enter") { event.preventDefault(); void search(code); }
            }} />
          <Button type="button" disabled={busy || !code.trim()} onClick={() => void search(code)}>Suchen</Button>
        </div>
        {busy && <p role="status" className="text-sm text-muted-foreground">Sucht …</p>}
        {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
        {hits.length > 0 && <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">Passenden Treffer übernehmen</p>
          {hits.map((hit, index) => <Button key={index} type="button" variant="outline" className="h-auto justify-start whitespace-normal text-left"
            onClick={() => { onApply(hit); changeOpen(false); }}>
            {[hit.title, hit.detail, hit.year].filter(Boolean).join(" · ")}
          </Button>)}
        </div>}
      </DialogContent>
    </Dialog>
  );
}
