import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Barcode, Camera } from "lucide-react";
import type { IScannerControls } from "@zxing/browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { lookupBarcode } from "@/lib/barcode.functions";
import { normalizeBarcode, type BarcodeHit, type ScannableCollection } from "@/lib/barcodes";
import {
  enableContinuousFocus, focusOptions, restoreAutomaticFocus, setCameraFocus, videoFocusPoint,
} from "@/lib/camera-controls";
import { createBarcodeReader, readBarcodePhoto } from "@/lib/barcode-reader";
import { openScannerCamera, stopCamera } from "@/lib/scanner-camera";

function CameraView({ onScan, onError }: { onScan: (code: string) => void; onError: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [options, setOptions] = useState<ReturnType<typeof focusOptions> | null>(null);
  const [manual, setManual] = useState(false);
  const [distance, setDistance] = useState(0);
  const [marker, setMarker] = useState<{ x: number; y: number } | null>(null);
  const [focusStatus, setFocusStatus] = useState("");
  const [cameraInfo, setCameraInfo] = useState("");
  const callbacks = useRef({ onScan, onError });
  callbacks.current = { onScan, onError };
  useEffect(() => {
    let stopped = false;
    let controls: IScannerControls | undefined;
    let stream: MediaStream | undefined;
    const controller = new AbortController();
    async function start() {
      try {
        const reader = await createBarcodeReader();
        if (stopped || !video.current) return;
        stream = await openScannerCamera(controller.signal);
        if (stopped || !video.current) { stopCamera(stream); return; }
        const running = await reader.decodeFromStream(
          stream, video.current,
          (result, _error, scanner) => {
            if (!result || stopped) return;
            const code = normalizeBarcode(result.getText());
            if (!code) return;
            stopped = true;
            scanner.stop();
            callbacks.current.onScan(code);
          },
        );
        if (stopped) { running.stop(); return; }
        controls = running;
        const current = stream?.getVideoTracks()[0];
        if (current) {
          track.current = current;
          const supported = navigator.mediaDevices?.getSupportedConstraints?.() as
            (MediaTrackSupportedConstraints & { pointsOfInterest?: boolean }) | undefined;
          const available = focusOptions(current, Boolean(supported?.pointsOfInterest));
          setOptions(available);
          const settings = current.getSettings() as MediaTrackSettings & { focusDistance?: number };
          setCameraInfo([current.label || "Kamera ohne Bezeichnung",
            settings.width && settings.height ? `${settings.width} × ${settings.height}` : "",
          ].filter(Boolean).join(" · "));
          setDistance(settings.focusDistance ?? available.manual?.min ?? 0);
        }
      } catch {
        if (!stopped) callbacks.current.onError();
      }
    }
    void start();
    return () => {
      stopped = true;
      controller.abort();
      if (focusTimer.current) clearTimeout(focusTimer.current);
      track.current = null;
      controls?.stop();
      if (stream) stopCamera(stream);
    };
  }, []);

  useEffect(() => {
    if (!manual || !track.current) return;
    const current = track.current;
    const timer = setTimeout(() => {
      void setCameraFocus(current, { focusMode: "manual", focusDistance: distance })
        .then((ok) => { if (!ok) setFocusStatus("Manueller Fokus ist nicht verfügbar."); });
    }, 100);
    return () => clearTimeout(timer);
  }, [manual, distance]);

  function tapFocus(event: React.MouseEvent<HTMLButtonElement>) {
    const current = track.current;
    const source = video.current;
    if (!current || !source || !options?.tap || manual) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.detail === 0 ? rect.width / 2 : event.clientX - rect.left;
    const y = event.detail === 0 ? rect.height / 2 : event.clientY - rect.top;
    const point = videoFocusPoint(x, y, rect.width, rect.height, source.videoWidth, source.videoHeight);
    setMarker({ x: rect.width ? x / rect.width : 0.5, y: rect.height ? y / rect.height : 0.5 });
    if (focusTimer.current) clearTimeout(focusTimer.current);
    void setCameraFocus(current, {
      focusMode: options.single ? "single-shot" : "continuous",
      ...(options.points ? { pointsOfInterest: [point] } : {}),
    }).then((ok) => setFocusStatus(ok ? "Fokus angefragt." : "Fokus wird vom Browser nicht unterstützt."));
    focusTimer.current = setTimeout(() => {
      setMarker(null);
      if (options.continuous && options.single) void enableContinuousFocus(current);
    }, 900);
  }
  return <div className="grid gap-2">
    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-md bg-black">
      <video ref={video} className="absolute inset-0 size-full object-cover" muted playsInline />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-[10%] top-1/4 h-1/2 rounded border border-white/60" />
      {options?.tap && !manual && <button type="button" aria-label="Kamera fokussieren" onClick={tapFocus}
        className="absolute inset-0 size-full cursor-crosshair touch-manipulation">
        {marker && <span aria-hidden="true" className="absolute size-12 -translate-x-1/2 -translate-y-1/2 rounded border-2 border-yellow-300"
          style={{ left: `${marker.x * 100}%`, top: `${marker.y * 100}%` }} />}
      </button>}
    </div>
    <p className="text-xs text-muted-foreground">
      {options?.tap && !manual ? "Zum Fokussieren auf das Bild tippen. " : ""}
      Barcode ins Feld halten und etwas Abstand lassen. Die Suche startet automatisch.
    </p>
    {options?.manual && <div className="grid gap-2">
      <Button type="button" variant="outline" size="sm" onClick={() => {
        if (focusTimer.current) clearTimeout(focusTimer.current);
        setMarker(null);
        if (manual && track.current) void restoreAutomaticFocus(track.current);
        setManual(!manual);
      }}>{manual ? "Automatischen Fokus verwenden" : "Manuell scharfstellen"}</Button>
      {manual && <label className="grid gap-1 text-sm">
        Fokusabstand
        <input type="range" min={options.manual.min} max={options.manual.max}
          step={options.manual.step || "any"} value={distance} onChange={(event) => setDistance(Number(event.target.value))} />
      </label>}
    </div>}
    {options && !options.tap && !options.manual && <p className="text-xs text-muted-foreground">
      Dieser Browser stellt keine manuelle Fokussteuerung bereit. Du kannst ein Foto mit der Handy-Kamera aufnehmen.
    </p>}
    {options && <details className="text-xs text-muted-foreground">
      <summary>Kamera-Info</summary>
      {cameraInfo && <p>{cameraInfo}</p>}
      <p>Tippen zum Fokussieren · {options.tap ? "vom Browser gemeldet" : "nicht verfügbar"}</p>
      <p>Fokuspunkt · {options.points ? "vom Browser gemeldet" : "nicht verfügbar"}</p>
      <p>Manueller Fokus · {options.manual ? "verfügbar" : "nicht verfügbar"}</p>
    </details>}
    {focusStatus && <p role="status" className="text-xs text-muted-foreground">{focusStatus}</p>}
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
  const photoInput = useRef<HTMLInputElement>(null);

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

  async function readPhoto(file: File) {
    const id = ++request.current;
    setBusy(true);
    setMessage("Foto wird gelesen …");
    const result = await readBarcodePhoto(file);
    if (id !== request.current) return;
    setBusy(false);
    if (result) { void search(result); return; }
    setMessage("Kein Barcode erkannt. Bitte ein scharfes Foto mit dem ganzen Strichcode aufnehmen.");
  }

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
        <input ref={photoInput} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1}
          aria-label="Barcode-Foto aufnehmen" onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void readPhoto(file);
          }} />
        <Button type="button" variant="outline" disabled={busy} onClick={() => {
          flushSync(() => setCamera(false));
          photoInput.current?.click();
        }}><Camera /> Foto mit Handy-Kamera</Button>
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
