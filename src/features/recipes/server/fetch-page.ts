import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_TEXT = 20_000;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

export class PageError extends Error {
  constructor(
    readonly code: "invalid_url" | "blocked" | "unreachable" | "not_html",
  ) {
    super(code);
  }
}

const privateRanges = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["224.0.0.0", 3],
] as const) {
  privateRanges.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
] as const) {
  privateRanges.addSubnet(net, prefix, "ipv6");
}

/** True for loopback, LAN and other addresses a home server must not fetch. */
export function isPrivateAddress(address: string): boolean {
  // IPv4-mapped IPv6 ("::ffff:127.0.0.1"): check the IPv4 part.
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return isPrivateAddress(mapped[1]!);
  const family = isIP(address);
  if (family === 0) return true;
  return privateRanges.check(address, family === 4 ? "ipv4" : "ipv6");
}

async function assertPublic(url: URL, allowPrivate: boolean) {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new PageError("invalid_url");
  }
  if (allowPrivate) return;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [host]
    : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (addresses.length === 0) throw new PageError("unreachable");
  if (addresses.some(isPrivateAddress)) throw new PageError("blocked");
}

/** Parses what people paste: with or without "https://". */
export function parseRecipeUrl(input: string): URL {
  const trimmed = input.trim();
  try {
    return new URL(
      /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`,
    );
  } catch {
    throw new PageError("invalid_url");
  }
}

/** Downloads a web page as HTML, refusing private addresses (SSRF). */
export async function fetchPage(
  url: URL,
  { allowPrivate = false } = {},
): Promise<string> {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(current, allowPrivate);
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; Ladlewise recipe import)",
        accept: "text/html,application/xhtml+xml",
        "accept-language": "cs,en;q=0.8",
      },
    }).catch(() => {
      throw new PageError("unreachable");
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new PageError("unreachable");
      current = new URL(location, current);
      continue;
    }
    if (!response.ok) throw new PageError("unreachable");
    if (!(response.headers.get("content-type") ?? "").includes("html")) {
      throw new PageError("not_html");
    }
    const reader = response.body?.getReader();
    if (!reader) throw new PageError("unreachable");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks).toString("utf8");
  }
  throw new PageError("unreachable");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)));
}

function findRecipe(node: unknown): unknown {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipe(item);
      if (found) return found;
    }
    return null;
  }
  if (node && typeof node === "object") {
    const record = node as Record<string, unknown>;
    const type = record["@type"];
    if (type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"))) {
      return record;
    }
    if (record["@graph"]) return findRecipe(record["@graph"]);
  }
  return null;
}

/**
 * What Claude reads from a page: the schema.org Recipe data when the page
 * has it (most recipe sites do), otherwise the visible text.
 */
export function recipeTextFromHtml(html: string): string {
  for (const match of html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      const recipe = findRecipe(JSON.parse(match[1]!));
      if (recipe) {
        const {
          name,
          description,
          recipeYield,
          totalTime,
          prepTime,
          cookTime,
          recipeIngredient,
          recipeInstructions,
        } = recipe as Record<string, unknown>;
        return JSON.stringify({
          name,
          description,
          recipeYield,
          totalTime,
          prepTime,
          cookTime,
          recipeIngredient,
          recipeInstructions,
        }).slice(0, MAX_TEXT);
      }
    } catch {
      // Broken JSON-LD: fall back to the text.
    }
  }
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  const body = html
    .replace(
      /<(title|script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi,
      " ",
    )
    .replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decodeEntities(`${title}\n${body}`)
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
  return text.slice(0, MAX_TEXT);
}
