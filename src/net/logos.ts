import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DATA_DIR } from "../core/paths.ts";

const DIR = `${DATA_DIR}/logos`;
const AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const TIMEOUT_MS = 10_000;
const MIN_BYTES = 100;
const MAX_BYTES = 512 * 1024;
const RETRY_MS = 864e5;

export type Logo = { type: string; body: Buffer };

const get = (url: string) =>
  fetch(url, {
    headers: { "User-Agent": AGENT },
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);

async function image(url: string): Promise<Logo | null> {
  const res = await get(url);
  const type = res?.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  if (!res?.ok || !type.startsWith("image/")) return null;
  const body = Buffer.from(await res.arrayBuffer());
  return body.length >= MIN_BYTES && body.length <= MAX_BYTES
    ? { type, body }
    : null;
}

const attr = (tag: string, name: string) =>
  new RegExp(`${name}=["']([^"']+)["']`, "i").exec(tag)?.[1];

const score = (rel: string, href: string, sizes: string | undefined) =>
  rel.includes("apple-touch-icon")
    ? 1000 + Number.parseInt(sizes ?? "180")
    : /\.svg(\?|$)/i.test(href)
      ? 900
      : Number.parseInt(sizes ?? "16") || 16;

export const iconLinks = (html: string, base: string): string[] => [
  ...[...html.matchAll(/<link\b[^>]*>/gi)]
    .flatMap(([tag]) => {
      const rel = attr(tag, "rel")?.toLowerCase() ?? "";
      const href = attr(tag, "href");
      if (!href || !rel.includes("icon")) return [];
      return [
        {
          url: new URL(href, base).href,
          rank: score(rel, href, attr(tag, "sizes")),
        },
      ];
    })
    .sort((a, b) => b.rank - a.rank)
    .map((l) => l.url),
  new URL("/apple-touch-icon.png", base).href,
  new URL("/favicon.ico", base).href,
];

async function candidates(site: string): Promise<string[]> {
  const home = `https://${site}/`;
  const res = await get(home);
  return iconLinks(res?.ok ? await res.text() : "", res?.url || home);
}

const DATA_URI = /^data:(image\/[\w.+-]+);base64,([\w+/=]+)$/;

async function fetchLogo(site: string): Promise<Logo | null> {
  const inline = DATA_URI.exec(site);
  if (inline)
    return { type: inline[1]!, body: Buffer.from(inline[2]!, "base64") };
  const urls = /^https?:\/\//i.test(site) ? [site] : await candidates(site);
  for (const url of urls) {
    const found = await image(url);
    if (found) return found;
  }
  return null;
}

const pending = new Map<string, Promise<Logo | null>>();

export function logo(site: string): Promise<Logo | null> {
  const key = createHash("sha1").update(site).digest("hex");
  const meta = `${DIR}/${key}.json`;
  if (existsSync(meta)) {
    const known = JSON.parse(readFileSync(meta, "utf8")) as {
      type?: string;
      missed?: number;
    };
    if (known.type)
      return Promise.resolve({
        type: known.type,
        body: readFileSync(`${DIR}/${key}`),
      });
    if (Date.now() - (known.missed ?? 0) < RETRY_MS)
      return Promise.resolve(null);
  }
  const running =
    pending.get(key) ??
    fetchLogo(site)
      .then((found) => {
        mkdirSync(DIR, { recursive: true });
        if (found) writeFileSync(`${DIR}/${key}`, found.body);
        writeFileSync(
          meta,
          JSON.stringify(found ? { type: found.type } : { missed: Date.now() }),
        );
        return found;
      })
      .finally(() => pending.delete(key));
  pending.set(key, running);
  return running;
}
