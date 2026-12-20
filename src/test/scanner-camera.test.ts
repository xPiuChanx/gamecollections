import { afterEach, describe, expect, it, vi } from "vitest";
import { openScannerCamera, preferredRearCamera, prepareScannerFocus, rearCameraScore } from "@/lib/scanner-camera";

function device(deviceId: string, label: string): MediaDeviceInfo {
  return { deviceId, label, kind: "videoinput", groupId: "" } as MediaDeviceInfo;
}

afterEach(() => vi.unstubAllGlobals());

describe("mobile scanner camera", () => {
  it("prefers an identifiable main rear lens over ultra-wide and front cameras", () => {
    const cameras = [
      device("ultra", "Back Ultra Wide Camera"), device("front", "Front Camera"),
      device("main", "camera2 0, facing back"), device("tele", "Back Telephoto Camera"),
    ];
    expect(rearCameraScore("Back Ultra Wide Camera")).toBeLessThan(0);
    expect(preferredRearCamera(cameras, "ultra", "Back Ultra Wide Camera")).toBe("main");
    expect(preferredRearCamera(cameras, "main", "camera2 0, facing back")).toBeNull();
    expect(preferredRearCamera([device("unknown", "")], "", "")).toBeNull();
  });

  it("requests a modest zoom only when the track exposes a range", async () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined);
    const track = {
      readyState: "live", getConstraints: () => ({}), applyConstraints,
      getCapabilities: () => ({ focusMode: ["continuous"], zoom: { min: 1, max: 3, step: 0.1 } }),
    } as unknown as MediaStreamTrack;
    await prepareScannerFocus(track);
    expect(applyConstraints).toHaveBeenLastCalledWith({
      advanced: [{ zoom: 1.5, focusMode: "continuous" }],
    });
  });

  it("reopens the preferred rear camera and stops the first stream", async () => {
    const stop = vi.fn();
    const firstTrack = { label: "Back Ultra Wide Camera", getSettings: () => ({ deviceId: "ultra" }) };
    const first = { getVideoTracks: () => [firstTrack], getTracks: () => [{ stop }] } as unknown as MediaStream;
    const secondTrack = { readyState: "live", getCapabilities: () => ({}) };
    const second = { getVideoTracks: () => [secondTrack], getTracks: () => [] } as unknown as MediaStream;
    const getUserMedia = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    vi.stubGlobal("navigator", { mediaDevices: {
      getUserMedia, enumerateDevices: async () => [device("main", "Back Main Camera")],
    } });
    expect(await openScannerCamera(new AbortController().signal)).toBe(second);
    expect(stop).toHaveBeenCalledOnce();
    expect(getUserMedia.mock.calls[1]?.[0].video.deviceId).toEqual({ exact: "main" });
  });
});
