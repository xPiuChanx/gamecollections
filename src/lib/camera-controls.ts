/** Request continuous autofocus when the browser exposes it. */
export async function enableContinuousFocus(track: MediaStreamTrack): Promise<boolean> {
  try {
    const caps = track.getCapabilities?.() as (MediaTrackCapabilities & { focusMode?: string[] }) | undefined;
    if (track.readyState === "ended" || !caps?.focusMode?.includes("continuous")) return false;
    const focus: MediaTrackConstraintSet & { focusMode: string } = { ...retainedZoom(track), focusMode: "continuous" };
    await track.applyConstraints({ ...track.getConstraints(), advanced: [focus] });
    return true;
  } catch {
    return false;
  }
}
/** Ask for the rear camera and autofocus at stream creation when supported. */
export function rearCameraConstraints(): MediaTrackConstraints {
  const video: MediaTrackConstraints & { focusMode: { ideal: string } } = {
    facingMode: { ideal: "environment" },
    width: { ideal: 1920 }, height: { ideal: 1080 }, aspectRatio: { ideal: 16 / 9 },
    focusMode: { ideal: "continuous" },
  };
  return video;
}

type FocusCapabilities = MediaTrackCapabilities & {
  focusMode?: string[];
  focusDistance?: { min: number; max: number; step?: number };
};
type FocusAdjustment = MediaTrackConstraintSet & {
  focusMode?: string;
  focusDistance?: number;
  pointsOfInterest?: { x: number; y: number }[];
};

function retainedZoom(track: MediaStreamTrack): { zoom?: number } {
  const advanced = track.getConstraints().advanced as ({ zoom?: number } & MediaTrackConstraintSet)[] | undefined;
  const zoom = advanced?.find((item) => typeof item.zoom === "number")?.zoom;
  return zoom === undefined ? {} : { zoom };
}

export function focusOptions(track: MediaStreamTrack, supportsPoints: boolean) {
  const caps = (track.getCapabilities?.() ?? {}) as FocusCapabilities;
  const modes = caps.focusMode ?? [];
  const range = caps.focusDistance;
  return {
    tap: modes.includes("single-shot") || (supportsPoints && modes.includes("continuous")),
    points: supportsPoints,
    manual: modes.includes("manual") && range && range.max > range.min ? range : null,
    continuous: modes.includes("continuous"),
    single: modes.includes("single-shot"),
  };
}

export async function setCameraFocus(track: MediaStreamTrack, adjustment: FocusAdjustment): Promise<boolean> {
  if (track.readyState === "ended") return false;
  try {
    await track.applyConstraints({ ...track.getConstraints(), advanced: [{ ...retainedZoom(track), ...adjustment }] });
    return true;
  } catch {
    return false;
  }
}

export async function restoreAutomaticFocus(track: MediaStreamTrack): Promise<boolean> {
  const options = focusOptions(track, false);
  if (options.continuous) return enableContinuousFocus(track);
  if (options.single) return setCameraFocus(track, { focusMode: "single-shot" });
  try {
    await track.applyConstraints({ ...track.getConstraints(), advanced: [] });
    return true;
  } catch {
    return false;
  }
}

/** Map a tap on an object-cover preview back to normalized video coordinates. */
export function videoFocusPoint(
  x: number, y: number, width: number, height: number, videoWidth: number, videoHeight: number,
): { x: number; y: number } {
  if (!width || !height || !videoWidth || !videoHeight) return { x: 0.5, y: 0.5 };
  const scale = Math.max(width / videoWidth, height / videoHeight);
  const left = (videoWidth * scale - width) / 2;
  const top = (videoHeight * scale - height) / 2;
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return { x: clamp((x + left) / (videoWidth * scale)), y: clamp((y + top) / (videoHeight * scale)) };
}
