import { describe, expect, it } from "vitest";
import { googleCoverSearchUrl } from "@/lib/covers";

describe("Google image search", () => {
  it("searches for the title and cover", () => {
    const url = new URL(googleCoverSearchUrl(" The Witcher 3 "));
    expect(url.searchParams.get("q")).toBe("The Witcher 3 cover");
    expect(url.searchParams.get("tbm")).toBe("isch");
  });
});
