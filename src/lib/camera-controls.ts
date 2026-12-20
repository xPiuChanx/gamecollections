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
  try {
    const caps = track.getCapabilities?.() as (MediaTrackCapabilities & { focusMode?: string[] }) | undefined;
    if (track.readyState === "ended" || !caps?.focusMode?.includes("continuous")) return false;
    const focus: MediaTrackConstraintSet & { focusMode: string } = { focusMode: "continuous" };
    await track.applyConstraints({ ...track.getConstraints(), advanced: [focus] });
    return true;
  } catch {
    return false;
  }
}
