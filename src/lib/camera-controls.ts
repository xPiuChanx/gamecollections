/** Ask for the rear camera and continuous autofocus where supported. */
export function rearCameraConstraints(): MediaTrackConstraints {
  const video: MediaTrackConstraints & { focusMode: { ideal: string } } = {
    facingMode: { ideal: "environment" },
    width: { ideal: 1920 }, height: { ideal: 1080 }, aspectRatio: { ideal: 16 / 9 },
    focusMode: { ideal: "continuous" },
  };
  return video;
}

export async function enableContinuousFocus(track: MediaStreamTrack): Promise<boolean> {
  if (track.readyState === "ended") return false;
  let caps: (MediaTrackCapabilities & { focusMode?: string[] }) | undefined;
  try { caps = track.getCapabilities?.() as typeof caps; } catch { /* Continue with a best-effort autofocus request. */ }
  const supported = caps?.focusMode;
  const modes = supported?.includes("continuous") ? ["continuous"]
    : supported?.includes("auto") ? ["auto"] : ["continuous", "auto"];
  for (const mode of modes) {
    try {
      const focus: MediaTrackConstraintSet & { focusMode: string } = { focusMode: mode };
      await track.applyConstraints({ ...track.getConstraints(), advanced: [focus] });
      return true;
    } catch { /* Try the next autofocus mode if this camera supports one. */ }
  }
  return false;
}
