/** Request continuous autofocus when the browser exposes it. */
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
