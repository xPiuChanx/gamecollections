import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const searchPlayStationCovers = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({
    title: z.string().trim().min(1).max(200),
    platform: z.string().trim().max(80),
  }).parse(input))
  .handler(async ({ data }) => {
    const { lookupPlayStationCovers } = await import("./playstation.server");
    return lookupPlayStationCovers(data.title, data.platform);
  });
