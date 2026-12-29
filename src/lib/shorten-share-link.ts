interface IsGdResult {
  shorturl?: unknown;
  errormessage?: unknown;
}

const CACHE_PREFIX = "spielregal:isgd:";

function validShortUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "is.gd" ? url.href : null;
  } catch {
    return null;
  }
}

export async function shortenShareLink(token: string, longUrl: string): Promise<string> {
  const cacheKey = CACHE_PREFIX + token;
  try {
    const cached = validShortUrl(localStorage.getItem(cacheKey));
    if (cached) return cached;
  } catch { /* Continue without browser storage. */ }

  const shortUrl = await new Promise<string>((resolve, reject) => {
    const callbackName = `__spielregalIsGd${crypto.randomUUID().replaceAll("-", "")}`;
    const host = window as unknown as Record<string, ((result: IsGdResult) => void) | undefined>;
    const script = document.createElement("script");
    const cleanup = () => {
      clearTimeout(timeout);
      script.remove();
      delete host[callbackName];
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Der Kurzlink-Dienst antwortet gerade nicht."));
    }, 12000);

    host[callbackName] = (result) => {
      const short = validShortUrl(result.shorturl);
      cleanup();
      if (short) resolve(short);
      else reject(new Error(typeof result.errormessage === "string" ? result.errormessage : "Der Kurzlink konnte nicht erstellt werden."));
    };
    script.onerror = () => {
      cleanup();
      reject(new Error("Der Kurzlink-Dienst ist gerade nicht erreichbar."));
    };
    const endpoint = new URL("https://is.gd/create.php");
    endpoint.searchParams.set("format", "json");
    endpoint.searchParams.set("callback", callbackName);
    endpoint.searchParams.set("url", longUrl);
    script.src = endpoint.href;
    script.async = true;
    document.head.append(script);
  });

  try { localStorage.setItem(cacheKey, shortUrl); } catch { /* The link remains available in this dialog. */ }
  return shortUrl;
}
