import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const searchSteamCovers = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.string().trim().min(1).max(200).parse(input))
  .handler(async ({ data }) => {
    const { lookupSteamCovers } = await import("./steam.server");
    return lookupSteamCovers(data);
  });
