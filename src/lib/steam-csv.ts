import type { CollectionParsedSheet } from "./collection-excel";
import { normalizeGameInput } from "./games";

/** Read comma- or semicolon-separated records, including quoted titles and newlines. */
export function readCsvRecords(source: string): string[][] {
  const input = source.replace(/^\uFEFF/, "");
  const firstLine = input.split(/\r?\n/, 1)[0] ?? "";
  let commas = 0, semicolons = 0, quoted = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') {
      if (quoted && firstLine[i + 1] === '"') i++;
      else quoted = !quoted;
    } else if (!quoted && ch === ",") commas++;
    else if (!quoted && ch === ";") semicolons++;
  }
  const delimiter = semicolons > commas ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "";
  quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"' && (quoted || cell.length === 0)) {
      if (quoted && input[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && ch === delimiter) { row.push(cell); cell = ""; }
    else if (!quoted && (ch === "\n" || ch === "\r")) {
      row.push(cell); rows.push(row); row = []; cell = "";
      if (ch === "\r" && input[i + 1] === "\n") i++;
    } else cell += ch;
  }
  if (quoted) throw new Error("Nicht geschlossenes Anführungszeichen in der CSV-Datei.");
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const headerKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Steam exports use varying column orders. Only the title and optional app ID are needed. */
export function parseSteamCsv(source: string): CollectionParsedSheet {
  const rows = readCsvRecords(source);
  const headers = (rows[0] ?? []).map(headerKey);
  const titleIndex = headers.findIndex((key) => ["name", "title", "titel", "spiel", "spielname", "game", "gamename"].includes(key));
  const appIndex = headers.findIndex((key) => ["appid", "steamappid", "steamapp id".replace(/ /g, "")].includes(key));
  if (titleIndex < 0) throw new Error("Die CSV braucht eine Titel-Spalte, z. B. Name oder Titel.");
  const entries: CollectionParsedSheet["entries"] = [];
  const unreadable: number[] = [];
  rows.slice(1).forEach((row, index) => {
    if (!row.some((cell) => cell.trim())) return;
    const title = row[titleIndex]?.trim();
    if (!title) { unreadable.push(index + 2); return; }
    const appid = appIndex < 0 ? "" : (row[appIndex] ?? "").trim();
    const cover_url = /^[1-9]\d{0,9}$/.test(appid)
      ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/library_600x900.jpg` : null;
    entries.push({
      row: index + 2, missingPlatform: false,
      input: normalizeGameInput({ title, platform: "PC", format: "digital", service: "Steam",
        status: "backlog", tags: [], cover_url }),
    });
  });
  return { entries, unreadable, otherCollections: [] };
}
