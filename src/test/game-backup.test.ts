import { describe, expect, it } from "vitest";
import { createGameBackup } from "@/lib/game-backup";
import { parseImportRows } from "@/lib/game-import";
import type { Game } from "@/lib/games";

const game: Game = {
  id: "example-id",
  title: 'Skyrim & "Friends"',
  platform: "PlayStation 5",
  format: "digital",
  service: "PlayStation Store",
  status: "finished",
  tags: ["Rollenspiel", "Favoriten"],
  cover_url: "https://example.com/cover.jpg",
  created_at: "2026-01-01T00:00:00Z",
};

describe("Excel backup", () => {
  it("creates an XLSX archive with escaped text and no internal identifiers or dates", () => {
    const buffer = createGameBackup([game]);
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    const decoder = new TextDecoder();
    const files = new Map<string, string>();
    let offset = 0;
    while (view.getUint32(offset, true) === 0x04034b50) {
      const size = view.getUint32(offset + 18, true);
      const nameSize = view.getUint16(offset + 26, true);
      const extraSize = view.getUint16(offset + 28, true);
      const start = offset + 30 + nameSize + extraSize;
      files.set(decoder.decode(bytes.slice(offset + 30, offset + 30 + nameSize)),
        decoder.decode(bytes.slice(start, start + size)));
      offset = start + size;
    }
    expect(view.getUint32(offset, true)).toBe(0x02014b50);
    expect(files.has("[Content_Types].xml")).toBe(true);
    expect(files.get("xl/worksheets/sheet1.xml")).toContain("Skyrim &amp; &quot;Friends&quot;");
    expect(files.get("xl/worksheets/sheet1.xml")).not.toContain(game.id);
    expect(files.get("xl/worksheets/sheet1.xml")).not.toContain(game.created_at);
    expect(files.get("xl/worksheets/sheet1.xml")).toContain(game.cover_url);
  });

  it("restores status, categories and cover links from backup columns", () => {
    const { entries } = parseImportRows([
      ["Spielname", "Format", "Store", "Konsole", "Status", "Kategorien", "Cover-URL", "ID", "Erstellt am"],
      [game.title, "Digital", game.service, game.platform, "Durchgespielt", "Rollenspiel, Favoriten", game.cover_url, game.id, game.created_at],
    ]);
    expect(entries[0]?.input).toMatchObject({
      title: game.title, platform: game.platform, format: game.format, service: game.service,
      status: game.status, tags: game.tags, cover_url: game.cover_url,
    });
  });
});
