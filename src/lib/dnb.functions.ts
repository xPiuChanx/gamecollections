import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const searchDnbBooks = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.string().trim().min(2).max(200).parse(input))
  .handler(async ({ data }) => {
    const { searchDnb } = await import("./dnb.server");
    return searchDnb(data);
  });
