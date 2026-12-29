import type { CollectionType } from "./collections";

export type ScannableCollection = CollectionType;

export interface BarcodeHit {
  title: string;
  detail?: string;
  year?: string;
  cover?: string;
  isbn?: string;
}

/** Validate EAN/UPC check digits. ISBN-10 input is converted to ISBN-13. */
export function normalizeBarcode(input: string): string | null {
  let code = input.replace(/[\s-]/g, "").toUpperCase();
  if (/^[0-9]{9}[0-9X]$/.test(code)) {
    const sum = [...code].reduce((total, char, index) =>
      total + (char === "X" ? 10 : Number(char)) * (10 - index), 0);
    if (sum % 11 !== 0) return null;
    const stem = "978" + code.slice(0, 9);
    const check = (10 - [...stem].reduce((sum, char, index) => sum + Number(char) * (index % 2 ? 3 : 1), 0) % 10) % 10;
    code = stem + check;
  }
  if (!/^(?:[0-9]{8}|[0-9]{12}|[0-9]{13}|[0-9]{14})$/.test(code)) return null;
  if (!hasValidCheckDigit(code) && code.length === 8) {
    const expanded = expandUpcE(code);
    if (expanded && hasValidCheckDigit(expanded)) return expanded;
  }
  return hasValidCheckDigit(code) ? code : null;
}

function hasValidCheckDigit(code: string): boolean {
  const digits = [...code].reverse().map(Number);
  const sum = digits.reduce((total, digit, index) => total + digit * (index % 2 ? 3 : 1), 0);
  return sum % 10 === 0;
}

function expandUpcE(code: string): string | null {
  const [numberSystem, d1, d2, d3, d4, d5, d6, checkDigit] = code;
  if ((numberSystem !== "0" && numberSystem !== "1") || !d1 || !d2 || !d3 || !d4 || !d5 || !d6 || !checkDigit) return null;
  if (d6 <= "2") return `${numberSystem}${d1}${d2}${d6}0000${d3}${d4}${d5}${checkDigit}`;
  if (d6 === "3") return `${numberSystem}${d1}${d2}${d3}00000${d4}${d5}${checkDigit}`;
  if (d6 === "4") return `${numberSystem}${d1}${d2}${d3}${d4}00000${d5}${checkDigit}`;
  return `${numberSystem}${d1}${d2}${d3}${d4}${d5}0000${d6}${checkDigit}`;
}

export function productPlatform(title: string): string {
  const platforms: [RegExp, string][] = [
    [/\b(?:playstation|ps)\s*5\b/i, "PlayStation 5"],
    [/\b(?:playstation|ps)\s*4\b/i, "PlayStation 4"],
    [/\b(?:playstation|ps)\s*3\b/i, "PlayStation 3"],
    [/\b(?:xbox\s*series\s*x|xbox\s*series\s*s)\b/i, "Xbox Series X|S"],
    [/\bxbox\s*one\b/i, "Xbox One"],
    [/\bxbox\s*360\b/i, "Xbox 360"],
    [/\b(?:nintendo\s*)?switch\s*2\b/i, "Nintendo Switch 2"],
    [/\b(?:nintendo\s*)?switch\b/i, "Nintendo Switch"],
    [/\b(?:pc|windows)\b/i, "PC"],
    [/\bgamecube\b/i, "GameCube"],
    [/\bwii\s*u\b/i, "Wii U"],
    [/\bwii\b/i, "Wii"],
  ];
  return platforms.find(([pattern]) => pattern.test(title))?.[1] ?? "";
}

export function cleanProductTitle(title: string): string {
  return title.replace(/\s*\((?:for |für )?(?:playstation\s*[1-5]|ps\s*[1-5]|xbox[^)]*|nintendo switch[^)]*|pc|blu-ray|dvd|4k[^)]*)\)\s*/gi, " ")
    .replace(/\s*[-–|]\s*(?:playstation\s*[1-5]|ps\s*[1-5]|xbox\s*(?:one|360|series\s*[xs])|nintendo switch(?:\s*2)?|pc|blu-ray|dvd|4k ultra hd)\s*$/i, "")
    .replace(/\s+/g, " ").trim();
}
