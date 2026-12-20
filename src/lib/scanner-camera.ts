import { enableContinuousFocus, rearCameraConstraints } from "./camera-controls";

type ZoomCapabilities = MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number } };

/** Device labels vary by phone. Only switch when a clearly preferable rear camera is named. */
export function rearCameraScore(label: string): number {
  const name = label.toLowerCase();
  if (!name || /front|selfie|frontkamera|vorder|user.facing/.test(name)) return -1;
  if (/ultra|tele|macro|makro|triple|dual|dreifach|tiefen|depth/.test(name)) return -1;
  if (!/back|rear|rück|rueck|environment|world/.test(name)) return 0;
  if (/main|primary|haupt|camera2 0\b/.test(name)) return 5;
  if (/wide|weitwinkel/.test(name)) return 4;
  if (/back camera|rear camera|rückkamera|rueckkamera|facing back/.test(name)) return 3;
  return 1;
}

export function preferredRearCamera(devices: readonly MediaDeviceInfo[], currentId: string, currentLabel: string): string | null {
  const currentScore = rearCameraScore(currentLabel);
  const best = devices.filter((device) => device.kind === "videoinput" && device.deviceId)
    .map((device) => ({ id: device.deviceId, score: rearCameraScore(device.label) }))
    .filter((device) => device.score >= 3 && device.score > currentScore && device.id !== currentId)
    .sort((a, b) => b.score - a.score)[0];
  return best?.id ?? null;
}

export function stopCamera(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}

export async function prepareScannerFocus(track: MediaStreamTrack): Promise<void> {
  await enableContinuousFocus(track);
  try {
    const zoom = (track.getCapabilities?.() as ZoomCapabilities | undefined)?.zoom;
    if (!zoom || !Number.isFinite(zoom.min) || !Number.isFinite(zoom.max) || zoom.max <= zoom.min) return;
    const target = Math.min(zoom.max, Math.max(zoom.min, 1.5));
    const value = zoom.step && zoom.step > 0
      ? Math.min(zoom.max, zoom.min + Math.round((target - zoom.min) / zoom.step) * zoom.step) : target;
    const modes = (track.getCapabilities() as MediaTrackCapabilities & { focusMode?: string[] }).focusMode;
    const adjustment: MediaTrackConstraintSet & { zoom: number; focusMode?: string } = { zoom: value };
    if (modes?.includes("continuous")) adjustment.focusMode = "continuous";
    await track.applyConstraints({ ...track.getConstraints(), advanced: [adjustment] });
  } catch { /* Zoom is optional and may be restricted by the browser. */ }
}

export async function openScannerCamera(signal: AbortSignal): Promise<MediaStream> {
  const devices = navigator.mediaDevices;
  if (!devices?.getUserMedia) throw new Error("Kamera nicht verfügbar");
  const base = rearCameraConstraints();
  let stream = await devices.getUserMedia({ video: base, audio: false });
  try {
    if (signal.aborted) throw new Error("Abgebrochen");
    const current = stream.getVideoTracks()[0];
    if (current && devices.enumerateDevices) {
      try {
        const cameras = await devices.enumerateDevices();
        const preferred = preferredRearCamera(cameras, current.getSettings().deviceId ?? "", current.label);
        if (preferred && !signal.aborted) {
          stopCamera(stream);
          try {
            stream = await devices.getUserMedia({ video: { ...base, deviceId: { exact: preferred } }, audio: false });
          } catch {
            if (signal.aborted) throw new Error("Abgebrochen");
            stream = await devices.getUserMedia({ video: base, audio: false });
          }
        }
      } catch {
        if (signal.aborted || stream.getVideoTracks().every((track) => track.readyState === "ended")) throw new Error("Kamera nicht verfügbar");
      }
    }
    if (signal.aborted) throw new Error("Abgebrochen");
    const track = stream.getVideoTracks()[0];
    if (track) await prepareScannerFocus(track);
    if (signal.aborted) throw new Error("Abgebrochen");
    return stream;
  } catch (error) {
    stopCamera(stream);
    throw error;
  }
}
