import { normalizeBarcode } from "./barcodes";

/** Separate ISBN book codes from other valid product barcodes. */
export function splitBookCodes(values: readonly unknown[]): { isbns: string[]; eans: string[] } {
  const isbns = new Set<string>();
  const eans = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string" && typeof value !== "number") continue;
    const code = normalizeBarcode(String(value));
    if (!code) continue;
    if (/^(978|979)\d{10}$/.test(code)) isbns.add(code);
    else eans.add(code);
  }
  return { isbns: [...isbns], eans: [...eans] };
}
