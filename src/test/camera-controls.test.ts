import { describe, expect, it, vi } from "vitest";
import {
  enableContinuousFocus, focusOptions, rearCameraConstraints, setCameraFocus, videoFocusPoint,
} from "@/lib/camera-controls";

describe("camera autofocus", () => {
  it("only offers manual focus when the camera exposes a usable range", () => {
    const track = { getCapabilities: () => ({
      focusMode: ["manual", "single-shot", "continuous"], focusDistance: { min: 0.1, max: 1 },
    }) } as unknown as MediaStreamTrack;
    expect(focusOptions(track, true)).toMatchObject({
      tap: true, points: true, manual: { min: 0.1, max: 1 }, continuous: true,
    });
    expect(focusOptions({ getCapabilities: () => ({}) } as unknown as MediaStreamTrack, false).manual).toBeNull();
  });

  it("maps taps on cropped previews to the source image", () => {
    expect(videoFocusPoint(50, 50, 100, 100, 200, 100)).toEqual({ x: 0.5, y: 0.5 });
    expect(videoFocusPoint(0, 0, 100, 100, 200, 100)).toEqual({ x: 0.25, y: 0 });
  });

  it("requests a focus point or manual distance", async () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined);
    const track = { readyState: "live", getConstraints: () => ({}), applyConstraints } as unknown as MediaStreamTrack;
    expect(await setCameraFocus(track, { focusMode: "single-shot", pointsOfInterest: [{ x: 0.4, y: 0.6 }] })).toBe(true);
    expect(applyConstraints).toHaveBeenCalledWith({
      advanced: [{ focusMode: "single-shot", pointsOfInterest: [{ x: 0.4, y: 0.6 }] }],
    });
    expect(await setCameraFocus(track, { focusMode: "manual", focusDistance: 0.2 })).toBe(true);
  });
  it("requests the rear camera with continuous focus at startup", () => {
    expect(rearCameraConstraints()).toMatchObject({
      facingMode: { ideal: "environment" }, focusMode: { ideal: "continuous" },
    });
  });
  it("requests continuous focus when supported", async () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined);
    const track = {
      readyState: "live", getConstraints: () => ({ width: 1280 }),
      getCapabilities: () => ({ focusMode: ["continuous"] }), applyConstraints,
    } as unknown as MediaStreamTrack;
    expect(await enableContinuousFocus(track)).toBe(true);
    expect(applyConstraints).toHaveBeenCalledWith({ width: 1280, advanced: [{ focusMode: "continuous" }] });
  });

  it("continues without focus controls when unavailable or rejected", async () => {
    const track = {
      readyState: "live", getCapabilities: () => ({ focusMode: ["continuous"] }),
      getConstraints: () => ({}), applyConstraints: vi.fn().mockRejectedValue(new Error()),
    } as unknown as MediaStreamTrack;
    expect(await enableContinuousFocus(track)).toBe(false);
    expect(await enableContinuousFocus({ ...track, getCapabilities: () => ({}) } as MediaStreamTrack)).toBe(false);
  });
});
