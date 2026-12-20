import { useCallback, useEffect, useRef, useState } from "react";
import { Barcode, Camera } from "lucide-react";
import type { IScannerControls } from "@zxing/browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { lookupBarcode } from "@/lib/barcode.functions";
import { normalizeBarcode, type BarcodeHit, type ScannableCollection } from "@/lib/barcodes";
import { adjustCamera, cameraCapabilities } from "@/lib/camera-controls";

function CameraView({ onScan, onError }: { onScan: (code: string) => void; onError: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const [deviceId, setDeviceId] = useState("");
  const [activeDevice, setActiveDevice] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step?: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [canFocus, setCanFocus] = useState(false);
  const [focusMessage, setFocusMessage] = useState("");
  const callbacks = useRef({ onScan, onError });
  callbacks.current = { onScan, onError };
  useEffect(() => {
    let stopped = false;
    let controls: IScannerControls | undefined;
    async function start() {
      try {
        const { BrowserMultiFormatReader, BarcodeFormat } = await import("@zxing/browser");
        if (stopped || !video.current) return;
        const reader = new BrowserMultiFormatReader();
        reader.possibleFormats = [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A];
        const running = await reader.decodeFromConstraints(
          { video: {
            ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: "environment" } }),
            width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 },
          }, audio: false }, video.current,
          (result, _error, scanner) => {
            if (!result || stopped) return;
            stopped = true;
            scanner.stop();
            callbacks.current.onScan(result.getText());
          },
        );
        if (stopped) { running.stop(); return; }
        controls = running;
        const stream = video.current?.srcObject as MediaStream | null;
        const current = stream?.getVideoTracks()[0];
        if (!current) return;
        track.current = current;
        const caps = cameraCapabilities(current);
        const settings = current.getSettings() as MediaTrackSettings & { zoom?: number };
        setActiveDevice(settings.deviceId ?? deviceId);
        setCanFocus(Boolean(caps.focusMode?.some((mode) => mode === "continuous" || mode === "single-shot")));
        const range = caps.zoom && caps.zoom.max > caps.zoom.min ? caps.zoom : null;
        setZoomRange(range);
        const initialZoom = settings.zoom ?? range?.min ?? 1;
        setZoom(initialZoom);
        if (caps.focusMode?.includes("continuous")) {
          await adjustCamera(current, { focusMode: "continuous", ...(range ? { zoom: initialZoom } : {}) });
        }
        try {
          const inputs = await navigator.mediaDevices.enumerateDevices();
          if (!stopped) setDevices(inputs.filter((input) => input.kind === "videoinput"));
        } catch { /* Camera selection is optional. */ }
      } catch {
        if (!stopped) callbacks.current.onError();
      }
    }
    void start();
    return () => { stopped = true; controls?.stop(); track.current = null; };
  }, [deviceId]);

  async function refocus() {
    const current = track.current;
    if (!current) return;
    const modes = cameraCapabilities(current).focusMode ?? [];
    const mode = modes.includes("single-shot") ? "single-shot" : "continuous";
    const ok = await adjustCamera(current, { focusMode: mode, ...(zoomRange ? { zoom } : {}) });
    setFocusMessage(ok ? "Fokus angefragt." : "Fokus kann hier nicht manuell gesteuert werden.");
    if (ok && mode === "single-shot" && modes.includes("continuous")) {
      setTimeout(() => void adjustCamera(current, { focusMode: "continuous", ...(zoomRange ? { zoom } : {}) }), 1000);
    }
  }

  return <div className="grid gap-2">
    <video ref={video} className="aspect-video w-full rounded-md bg-black object-contain" muted playsInline />
    <p className="text-xs text-muted-foreground">Barcode gut beleuchten, ruhig halten und langsam etwas Abstand nehmen.</p>
    {devices.length > 1 && <label className="grid gap-1 text-sm">
      Kamera
      <select className="h-9 rounded-md border bg-background px-2" value={activeDevice || deviceId}
        onChange={(event) => {
          setActiveDevice(event.target.value);
          setZoomRange(null);
          setCanFocus(false);
          setFocusMessage("");
          setDeviceId(event.target.value);
        }}>
        {devices.map((device, index) => <option key={device.deviceId} value={device.deviceId}>
          {device.label || `Kamera ${index + 1}`}
        </option>)}
      </select>
    </label>}
    {zoomRange && <label className="grid gap-1 text-sm">
      Zoom · {zoom.toFixed(1)}×
      <input type="range" min={zoomRange.min} max={zoomRange.max} step={zoomRange.step || 0.1} value={zoom}
        onChange={(event) => {
          const value = Number(event.target.value);
          setZoom(value);
          if (track.current) {
            const modes = cameraCapabilities(track.current).focusMode ?? [];
            void adjustCamera(track.current, { zoom: value, ...(modes.includes("continuous") ? { focusMode: "continuous" } : {}) });
          }
        }} />
    </label>}
    {canFocus && <Button type="button" variant="outline" size="sm" onClick={() => void refocus()}>Neu fokussieren</Button>}
    {focusMessage && <p role="status" className="text-xs text-muted-foreground">{focusMessage}</p>}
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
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
