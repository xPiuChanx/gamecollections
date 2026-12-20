import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const lookupInput = z.object({
  title: z.string().trim().min(2).max(200),
  platform: z.string().trim().max(100),
});

export const searchIgdbCovers = createServerFn({ method: "POST" })
  .validator((input: unknown) => lookupInput.parse(input))
  .handler(async ({ data }) => {
    const { lookupIgdbCovers } = await import("./igdb.server");
    return lookupIgdbCovers(data.title, data.platform);
  });
