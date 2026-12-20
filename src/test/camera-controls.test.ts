import { describe, expect, it, vi } from "vitest";
import { adjustCamera, cameraCapabilities } from "@/lib/camera-controls";

describe("camera controls", () => {
  it("applies focus and zoom while keeping existing camera constraints", async () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined);
    const track = {
      readyState: "live", getConstraints: () => ({ width: 1920 }),
      getCapabilities: () => ({ focusMode: ["continuous"], zoom: { min: 1, max: 3 } }),
      applyConstraints,
    } as unknown as MediaStreamTrack;
    expect(cameraCapabilities(track).focusMode).toEqual(["continuous"]);
    expect(await adjustCamera(track, { focusMode: "continuous", zoom: 2 })).toBe(true);
    expect(applyConstraints).toHaveBeenCalledWith({
      width: 1920, advanced: [{ focusMode: "continuous", zoom: 2 }],
    });
  });

  it("handles unsupported controls and stopped cameras", async () => {
    const track = {
      readyState: "live", getConstraints: () => ({}), applyConstraints: vi.fn().mockRejectedValue(new Error()),
    } as unknown as MediaStreamTrack;
    expect(cameraCapabilities(track)).toEqual({});
    expect(await adjustCamera(track, { zoom: 2 })).toBe(false);
    expect(await adjustCamera({ ...track, readyState: "ended" } as MediaStreamTrack, { zoom: 2 })).toBe(false);
  });
});
