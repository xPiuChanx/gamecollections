import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const searchSteamCovers = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.string().trim().min(1).max(200).parse(input))
  .handler(async ({ data }) => {
    const { lookupSteamCovers } = await import("./steam.server");
    return lookupSteamCovers(data);
  });

export const resolveSteamImportCovers = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.array(z.string().regex(
    /^https:\/\/cdn\.cloudflare\.steamstatic\.com\/steam\/apps\/\d+\/library_600x900\.jpg$/,
  )).max(20).parse(input))
  .handler(async ({ data }) => {
    const { resolveSteamCover } = await import("./steam.server");
    return Promise.all(data.map(resolveSteamCover));
  });
