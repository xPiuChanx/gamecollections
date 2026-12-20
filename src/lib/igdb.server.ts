import { rankIgdbGames, type IgdbGame } from "./igdb-matching";
import type { CoverHit } from "./covers";

export type IgdbStatus = "ok" | "unconfigured" | "unavailable";
export interface IgdbResult {
  status: IgdbStatus;
  hits: CoverHit[];
}

let tokenCache: { value: string; expiresAt: number } | undefined;
let tokenRequest: Promise<string> | undefined;
let requestQueue: Promise<void> = Promise.resolve();
let nextRequestAt = 0;

async function getToken(clientId: string, clientSecret: string): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now()) return tokenCache.value;
  if (tokenRequest) return tokenRequest;
  tokenRequest = (async () => {
    const response = await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "client_credentials",
      }),
    });
    if (!response.ok) throw new Error("IGDB token unavailable");
    const body = await response.json() as { access_token?: string; expires_in?: number };
    if (!body.access_token || !body.expires_in) throw new Error("Invalid token response");
    tokenCache = {
      value: body.access_token,
      expiresAt: Date.now() + Math.max(0, body.expires_in - 60) * 1000,
    };
    return body.access_token;
  })();
  try {
    return await tokenRequest;
  } finally {
    tokenRequest = undefined;
  }
}

// Space requests in this server instance to stay within IGDB's rate limit.
async function waitForRequestSlot() {
  const slot = requestQueue.then(async () => {
    const delay = Math.max(0, nextRequestAt - Date.now());
    if (delay) await new Promise<void>((resolve) => setTimeout(resolve, delay));
    nextRequestAt = Date.now() + 300;
  });
  requestQueue = slot.catch(() => {});
  await slot;
}

export async function lookupIgdbCovers(title: string, platform: string): Promise<IgdbResult> {
  const clientId = process.env["IGDB_CLIENT_ID"];
  const clientSecret = process.env["IGDB_CLIENT_SECRET"];
  if (!clientId || !clientSecret) return { status: "unconfigured", hits: [] };
  try {
    const token = await getToken(clientId, clientSecret);
    await waitForRequestSlot();
    const query = JSON.stringify(title.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 200));
    const response = await fetch("https://api.igdb.com/v4/games", {
      method: "POST",
      headers: { "Client-ID": clientId, Authorization: `Bearer ${token}`, "Content-Type": "text/plain" },
      body: `search ${query}; fields name,cover.image_id,platforms.name,platforms.abbreviation,alternative_names.name; limit 50;`,
    });
    if (response.status === 401) tokenCache = undefined;
    if (!response.ok) return { status: "unavailable", hits: [] };
    const games = await response.json() as IgdbGame[];
    if (!Array.isArray(games)) return { status: "unavailable", hits: [] };
    return { status: "ok", hits: rankIgdbGames(title, platform, games) };
  } catch {
    return { status: "unavailable", hits: [] };
  }
}
