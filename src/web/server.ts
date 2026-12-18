import { createReadStream, existsSync, statSync } from "node:fs";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { extname, join, resolve, sep } from "node:path";
import {
  brotliCompressSync,
  constants,
  createBrotliCompress,
  createGzip,
  gzipSync,
} from "node:zlib";
import { allowed } from "../auth/session.ts";
import {
  HANDOFF_PAGE,
  appPayload,
  autoRefresh,
  fresh,
  jsonRoute,
  payload,
  refresh,
  rulesRoute,
  signedIn,
  visit,
} from "./api.ts";
import { connectRoute } from "./connect.ts";
import { LOGO_HEADERS, logoRoute } from "./logos.ts";

const DIST = resolve(import.meta.dirname, "../../data/dist");

const TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

const PUBLIC = new Set([
  "/manifest.webmanifest",
  "/icon.svg",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
]);

const SECURITY = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

const BROTLI = { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } };

type Coding = "br" | "gzip" | undefined;

const coding = (req: IncomingMessage, type: string): Coding => {
  if (!/^(text\/|application\/(json|manifest)|image\/svg)/.test(type)) return;
  const accept = String(req.headers["accept-encoding"] ?? "");
  return /\bbr\b/.test(accept)
    ? "br"
    : /\bgzip\b/.test(accept)
      ? "gzip"
      : undefined;
};

const encoded = (c: Coding) =>
  c ? { "Content-Encoding": c, Vary: "Accept-Encoding" } : {};

const send = (
  res: ServerResponse,
  status: number,
  type: string,
  body: string,
  c?: Coding,
): void => {
  res.writeHead(status, {
    ...SECURITY,
    ...encoded(c),
    "Content-Type": type,
    "Cache-Control": "no-store",
  });
  res.end(
    c === "br" ? brotliCompressSync(body, BROTLI) : c ? gzipSync(body) : body,
  );
};

const JSON_TYPE = "application/json; charset=utf-8";

const json = (res: ServerResponse, status: number, body: unknown): void =>
  send(res, status, JSON_TYPE, JSON.stringify(body));

let ready: Promise<unknown> = Promise.resolve();

function file(req: IncomingMessage, res: ServerResponse, path: string): void {
  // A request may not climb out of the build output.
  const full = resolve(DIST, `.${path}`);
  if (full !== DIST && !full.startsWith(DIST + sep)) {
    send(res, 403, "text/plain; charset=utf-8", "no\n");
    return;
  }
  const hit = existsSync(full) && statSync(full).isFile();
  // An asset that is missing is missing. Only a route falls back to the page.
  if (!hit && extname(full)) {
    send(res, 404, "text/plain; charset=utf-8", "not found\n");
    return;
  }
  const serve = hit ? full : join(DIST, "index.html");
  if (!existsSync(serve)) {
    send(res, 404, "text/plain; charset=utf-8", "no build output\n");
    return;
  }
  const type = TYPES[extname(serve)] ?? "application/octet-stream";
  const c = coding(req, type);
  res.writeHead(200, {
    ...SECURITY,
    ...encoded(c),
    "Content-Type": type,
    // The page and the payload both hold transactions. Only the hashed assets
    // may sit in a cache.
    "Cache-Control": serve.includes(`${sep}assets${sep}`)
      ? "private, max-age=31536000, immutable"
      : "private, no-store",
  });
  const stream = createReadStream(serve);
  if (!c) stream.pipe(res);
  else
    stream
      .pipe(c === "br" ? createBrotliCompress(BROTLI) : createGzip())
      .pipe(res);
}

function handoff(req: IncomingMessage, res: ServerResponse, url: URL): void {
  if (url.searchParams.get("open") !== "1") {
    send(res, 200, "text/html; charset=utf-8", HANDOFF_PAGE);
    return;
  }
  const to = signedIn(
    req.headers.cookie,
    req.headers["sec-fetch-site"] as string | undefined,
  );
  if (!to) {
    send(
      res,
      403,
      "text/plain; charset=utf-8",
      "Open the app from the sign-in page.\n",
    );
    return;
  }
  res.writeHead(302, {
    ...SECURITY,
    "Cache-Control": "no-store",
    Location: to,
  });
  res.end();
}

const servePayload =
  (data: () => string) =>
  (req: IncomingMessage, res: ServerResponse): void => {
    visit();
    try {
      send(res, 200, JSON_TYPE, data(), coding(req, JSON_TYPE));
    } catch (e) {
      send(
        res,
        500,
        "text/plain; charset=utf-8",
        `${e instanceof Error ? e.message : e}\n`,
      );
    }
  };

function startRefresh(req: IncomingMessage, res: ServerResponse): void {
  // A custom header cannot be set on a cross-origin request without a
  // preflight, and no preflight is answered here. A page on another site
  // therefore cannot make this machine spend its bank quota. The header is
  // the whole guard, and the method carries none of it: Easy Auth refuses a
  // cookie on any method but GET, so the button cannot use POST.
  if (req.headers["x-banking-refresh"] !== "1") {
    json(res, 405, { error: "needs X-Banking-Refresh: 1" });
    return;
  }
  refresh().then(
    (r) => json(res, 200, r),
    (e: unknown) =>
      json(res, 500, { error: e instanceof Error ? e.message : String(e) }),
  );
}

const ROUTES = new Map<
  string,
  (req: IncomingMessage, res: ServerResponse, url: URL) => void
>([
  ["/app/signed-in", handoff],
  ["/api/txns", servePayload(payload)],
  ["/api/app", servePayload(appPayload)],
  ["/api/refresh", startRefresh],
]);

function logTraffic(
  req: IncomingMessage,
  res: ServerResponse,
  access: string,
): void {
  const start = performance.now();
  res.once("close", () =>
    console.info(
      JSON.stringify({
        event: "http_request",
        time: new Date().toISOString(),
        method: req.method,
        path: (req.url ?? "/").split(/[?#]/, 1)[0]!.slice(0, 512),
        userAgent: String(req.headers["user-agent"] ?? "").slice(0, 512),
        forwardedFor: String(req.headers["x-forwarded-for"] ?? "").slice(
          0,
          512,
        ),
        access,
        status: res.writableFinished ? res.statusCode : 0,
        durationMs: Math.round(performance.now() - start),
      }),
    ),
  );
}

export const server = createServer(async (req, res) => {
  const email = req.headers["x-forwarded-email"] as string | undefined;
  const permitted = !!email && allowed(email, process.env.ALLOWED_EMAILS);
  if (process.env.TRAFFIC_LOG === "1")
    logTraffic(
      req,
      res,
      permitted ? "allowed" : email ? "denied" : "anonymous",
    );
  const url = new URL(req.url ?? "/", "http://localhost");
  const path = url.pathname;
  if (PUBLIC.has(path) && (req.method === "GET" || req.method === "HEAD")) {
    file(req, res, path);
    return;
  }
  if (!email) {
    res.writeHead(302, {
      ...SECURITY,
      "Cache-Control": "no-store",
      Location: "/oauth2/start?rd=/",
    });
    res.end();
    return;
  }
  if (!permitted) {
    send(res, 403, "text/plain; charset=utf-8", "Not your dashboard.\n");
    return;
  }
  if (path.startsWith("/api/")) await ready.then(fresh);
  const rules =
    rulesRoute(
      path,
      url.searchParams,
      req.headers["x-banking-rules"] as string | undefined,
    ) ?? connectRoute(path, req);
  if (rules) {
    rules.then((a) =>
      send(res, a.status, JSON_TYPE, a.body, coding(req, JSON_TYPE)),
    );
    return;
  }

  const a = jsonRoute(
    url,
    req.headers["x-banking-refresh"] as string | undefined,
  );
  if (a) {
    send(res, a.status, JSON_TYPE, a.body, coding(req, JSON_TYPE));
    return;
  }

  const picture = logoRoute(path, url.searchParams);
  if (picture) {
    picture.then((p) => {
      res.writeHead(p.status, {
        ...SECURITY,
        ...LOGO_HEADERS,
        "Content-Type": p.type,
      });
      res.end(p.body);
    });
    return;
  }

  const route = ROUTES.get(path);
  if (route) {
    route(req, res, url);
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    send(res, 405, "text/plain; charset=utf-8", "GET only\n");
    return;
  }
  file(req, res, path);
});

// A test imports this file. Only a direct run binds the port.
if (process.argv[1] === import.meta.filename) {
  const port = Number(process.env.PORT ?? 8080);
  const { DB_FILE } = await import("../core/paths.ts");
  const missing = !existsSync(DB_FILE);
  const { rebuildAll } = await import("../core/pipeline.ts");
  const warm = rebuildAll().catch((e: unknown) =>
    console.error(
      `rebuild on start failed: ${e instanceof Error ? e.message : e}`,
    ),
  );
  if (missing) ready = warm;
  // The server trusts X-Forwarded-Email, so only the proxy on this host may
  // reach it.
  server.listen(port, "127.0.0.1", () => console.error(`listening on ${port}`));
  autoRefresh();
  process.on("SIGTERM", () => process.exit(0));
}
