import { useCallback, useEffect, useRef, useState } from "react";
import { Barcode, Focus, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { lookupBarcode } from "@/lib/barcode.functions";
import { normalizeBarcode, type BarcodeHit, type ScannableCollection } from "@/lib/barcodes";
import { COLLECTIONS } from "@/lib/collections";
import { createBarcodeReader } from "@/lib/barcode-reader";
import { scanVideoFrame } from "@/lib/barcode-enhancement";
import { openScannerCamera, prepareScannerFocus, stopCamera } from "@/lib/scanner-camera";

type NativeDetection = { rawValue: string };
type NativeBarcodeDetector = { detect(source: CanvasImageSource): Promise<NativeDetection[]> };
type NativeBarcodeDetectorConstructor = {
  new(options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
};

async function createNativeDetector(): Promise<NativeBarcodeDetector | null> {
  const Detector = (window as Window & { BarcodeDetector?: NativeBarcodeDetectorConstructor }).BarcodeDetector;
  if (!Detector) return null;
  const wanted = ["ean_13", "ean_8", "upc_a", "upc_e", "itf", "code_128"];
  try {
    const supported = await Detector.getSupportedFormats?.();
    const formats = supported ? wanted.filter((format) => supported.includes(format)) : wanted;
    return formats.length ? new Detector({ formats }) : null;
  } catch {
    return null;
  }
}

function CameraView({ onScan, onError }: { onScan: (code: string) => void; onError: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const focusTrack = useRef<MediaStreamTrack | null>(null);
  const [refocusing, setRefocusing] = useState(false);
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
        let nativeDetector = await createNativeDetector();
        if (stopped || !video.current) return;
        stream = await openScannerCamera(controller.signal);
        focusTrack.current = stream.getVideoTracks()[0] ?? null;
        const element = video.current;
        if (stopped || !element) { stopCamera(stream); return; }
        element.srcObject = stream;
        await element.play();
        if (focusTrack.current) await prepareScannerFocus(focusTrack.current);
        if (stopped) return;
        const original = document.createElement("canvas");
        const enhanced = document.createElement("canvas");
        let attempt = 0;
        async function scan() {
          if (stopped) return;
          let code: string | null = null;
          if (nativeDetector) {
            try {
              const detections = await nativeDetector.detect(element!);
              code = detections.map((detection) => normalizeBarcode(detection.rawValue)).find(Boolean) ?? null;
            } catch { nativeDetector = null; }
          }
          if (stopped) return;
          if (!code) {
            try { code = scanVideoFrame(element!, reader, original, enhanced, attempt++); } catch { /* Wait for the next frame. */ }
          }
          if (code) {
            stopped = true;
            if (stream) stopCamera(stream);
            callbacks.current.onScan(code);
            return;
          }
          timer = setTimeout(() => { void scan(); }, 120);
        }
        void scan();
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
      focusTrack.current = null;
      if (video.current) video.current.srcObject = null;
    };
  }, []);
  return <div className="grid gap-2">
    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-md bg-black">
      <video ref={video} className="absolute inset-0 size-full object-cover" muted playsInline autoPlay />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-[10%] top-1/4 h-1/2 rounded border border-white/60" />
    </div>
    <Button type="button" variant="outline" size="sm" disabled={refocusing}
      onClick={async () => {
        const track = focusTrack.current;
        if (!track) return;
        setRefocusing(true);
        await prepareScannerFocus(track);
        setRefocusing(false);
      }}>
      <Focus /> {refocusing ? "Fokus wird eingestellt …" : "Fokus aktualisieren"}
    </Button>
    <p className="text-xs text-muted-foreground">
      Live-Scan läuft. Barcode im Rahmen halten und etwa 10–15 cm Abstand lassen. Bei Unschärfe Fokus aktualisieren oder das Gerät etwas weiter weg halten.
    </p>
  </div>;
}
export function BarcodeScanner({ collection, onApply }: {
  collection?: ScannableCollection | undefined;
  onApply: (hit: BarcodeHit, collection: ScannableCollection) => void;
}) {
  const [selectedCollection, setSelectedCollection] = useState<ScannableCollection>(collection ?? "games");
  const activeCollection = collection ?? selectedCollection;
  const [open, setOpen] = useState(false);
  const [camera, setCamera] = useState(false);
  const [hits, setHits] = useState<BarcodeHit[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(0);

  function changeOpen(next: boolean) {
    request.current++;
    setOpen(next);
    setCamera(next);
    setHits([]);
    setMessage("");
    setBusy(false);
  }

  const search = useCallback(async (value: string) => {
    setCamera(false);
    setHits([]);
    const normalized = normalizeBarcode(value);
    if (!normalized) { setMessage("Barcode nicht erkannt. Bitte den Live-Scan erneut starten."); return; }
    const id = ++request.current;
    setBusy(true);
    setMessage("");
    try {
      const results = await lookupBarcode({ data: { code: normalized, collection: activeCollection } });
      if (id !== request.current) return;
      setHits(results);
      if (!results.length) setMessage("Kein Treffer. Du kannst den Eintrag über den Titel hinzufügen.");
    } catch {
      if (id === request.current) setMessage("Die Suche ist derzeit nicht verfügbar. Bitte später erneut versuchen oder den Titel eingeben.");
    } finally {
      if (id === request.current) setBusy(false);
    }
  }, [activeCollection]);

  const cameraError = useCallback(() => {
    setCamera(false);
    setMessage("Die Kamera konnte nicht geöffnet werden. Prüfe die Kamerafreigabe und starte den Live-Scan erneut.");
  }, []);

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline"><Barcode /> Barcode scannen</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Barcode scannen</DialogTitle>
          <DialogDescription>Halte den Barcode vor die Kamera. Er wird automatisch live erkannt.</DialogDescription>
        </DialogHeader>
        {!collection && <label className="grid gap-2 text-sm">
          Sammlung
          <select className="h-10 rounded-md border border-input bg-background px-3" value={selectedCollection}
            onChange={(event) => {
              request.current++;
              setSelectedCollection(event.target.value as ScannableCollection);
              setHits([]); setMessage(""); setBusy(false);
            }}>
            {COLLECTIONS.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
          </select>
        </label>}
        {camera ? <CameraView onScan={(value) => void search(value)} onError={cameraError} /> :
          <Button type="button" variant="outline" disabled={busy} onClick={() => { setMessage(""); setCamera(true); }}>
            <ScanLine /> Live-Scan starten
          </Button>}
        {busy && <p role="status" className="text-sm text-muted-foreground">Sucht …</p>}
        {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
        {hits.length > 0 && <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">Passenden Treffer übernehmen</p>
          {hits.map((hit, index) => <Button key={index} type="button" variant="outline" className="h-auto justify-start whitespace-normal text-left"
            onClick={() => { onApply(hit, activeCollection); changeOpen(false); }}>
            {[hit.title, hit.detail, hit.year].filter(Boolean).join(" · ")}
          </Button>)}
        </div>}
      </DialogContent>
    </Dialog>
  );
}
