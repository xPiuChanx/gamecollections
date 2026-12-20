import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { normalizeBarcode } from "./barcodes";

export const lookupBarcode = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({
    code: z.string().max(40).transform((value) => normalizeBarcode(value)).refine((value) => value !== null),
    collection: z.enum(["games", "consoles", "books", "films"]),
  }).parse(input))
  .handler(async ({ data }) => {
    const { findBarcodeProducts } = await import("./barcode.server");
    return findBarcodeProducts(data.code!, data.collection);
  });
