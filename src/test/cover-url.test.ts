import { describe, expect, it } from "vitest";
import { parseCoverUrl } from "@/lib/covers";

describe("manual cover address", () => {
  it("accepts a direct web address and trims whitespace", () => {
    expect(parseCoverUrl(" https://example.com/cover.jpg ")).toBe("https://example.com/cover.jpg");
    expect(parseCoverUrl("http://example.com/cover.png")).toBe("http://example.com/cover.png");
  });

  it("rejects empty or non-web addresses", () => {
    expect(parseCoverUrl("")).toBeNull();
    expect(parseCoverUrl("kein link")).toBeNull();
    expect(parseCoverUrl("file:///cover.jpg")).toBeNull();
  });
});
