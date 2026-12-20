type CameraCapabilities = MediaTrackCapabilities & {
  focusMode?: string[];
  zoom?: { min: number; max: number; step?: number };
};

type CameraAdjustment = MediaTrackConstraintSet & { focusMode?: string; zoom?: number };

export function cameraCapabilities(track: MediaStreamTrack): CameraCapabilities {
  return (track.getCapabilities?.() ?? {}) as CameraCapabilities;
}

/** Some browsers expose only a subset of camera controls. */
export async function adjustCamera(track: MediaStreamTrack, adjustment: CameraAdjustment): Promise<boolean> {
  if (track.readyState === "ended") return false;
  try {
    await track.applyConstraints({ ...track.getConstraints(), advanced: [adjustment] });
    return true;
  } catch {
    return false;
  }
}
