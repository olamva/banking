import { load } from "../core/rules.ts";
import type { RuleMap } from "../core/ruleFiles.ts";
import { logo } from "../net/logos.ts";

export type Picture = { status: number; type: string; body: Buffer | string };

export const LOGO_HEADERS = {
  "Cache-Control": "private, max-age=604800",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
  "X-Content-Type-Options": "nosniff",
};

const NO_LOGO: Picture = {
  status: 404,
  type: "text/plain; charset=utf-8",
  body: "No logo\n",
};

// The site arrives in a query string. Only a value from logos.json may reach
// fetch, so the page cannot make the server call any other address.
export function logoRoute(
  path: string,
  params: URLSearchParams,
): Promise<Picture> | null {
  if (path !== "/api/logo") return null;
  const site = params.get("site") ?? "";
  if (!Object.values(load("logos") as RuleMap).includes(site))
    return Promise.resolve(NO_LOGO);
  return logo(site).then((found) =>
    found ? { status: 200, type: found.type, body: found.body } : NO_LOGO,
  );
}
