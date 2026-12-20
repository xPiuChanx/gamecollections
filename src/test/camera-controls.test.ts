import { describe, expect, it, vi } from "vitest";
import { enableContinuousFocus, rearCameraConstraints } from "@/lib/camera-controls";

describe("automatic camera focus", () => {
  it("requests the rear camera with continuous focus at startup", () => {
    expect(rearCameraConstraints()).toMatchObject({
      facingMode: { ideal: "environment" }, focusMode: { ideal: "continuous" },
    });
  });

  it("requests continuous focus when supported", async () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined);
    const track = {
      readyState: "live", getConstraints: () => ({ width: 1920 }),
      getCapabilities: () => ({ focusMode: ["continuous"] }), applyConstraints,
    } as unknown as MediaStreamTrack;
    expect(await enableContinuousFocus(track)).toBe(true);
    expect(applyConstraints).toHaveBeenCalledWith({ width: 1920, advanced: [{ focusMode: "continuous" }] });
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
