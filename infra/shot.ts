import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readFileSync, realpathSync, symlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { webkit, type Browser, type Page } from "playwright-core";

const SIZES: Record<string, number[]> = {
  phone: [375, 812],
  desktop: [1440, 900],
};

const { values: o, positionals: paths } = parseArgs({
  allowPositionals: true,
  options: {
    before: { type: "string" },
    theme: { type: "string", default: "both" },
    size: { type: "string", default: "phone" },
    click: { type: "string", multiple: true, default: [] },
    modifier: { type: "string" },
    fill: { type: "string", multiple: true, default: [] },
    type: { type: "string" },
    scroll: { type: "string", multiple: true, default: [] },
    wait: { type: "string" },
    hover: { type: "string" },
    element: { type: "string" },
    full: { type: "boolean", default: false },
    out: { type: "string" },
    mock: { type: "string", multiple: true, default: [] },
  },
});

if (!paths.length) {
  console.error(`pnpm shot <path>... [options]

  --before <ref>        Also capture <ref>, such as origin/main
  --theme <t>           dark, light or both (default both)
  --size <s>            phone (375x812), desktop (1440x900) or WIDTHxHEIGHT
  --click <selector>    Click before the capture; repeat for more steps
  --modifier <key>      Hold Meta, Control, Alt or Shift during the last click
  --fill <sel>=><text>  Fill a field after the clicks; repeat for more fields
  --type <text>         Type into the focused element after the fills
  --scroll <sel>=><px>  Scroll this element down by px; use html for the page
  --wait <selector>     Wait for this element before the capture
  --hover <selector>    Hover this element before the capture
  --element <selector>  Capture only this element
  --full                Capture the full page
  --out <dir>           Output directory (default the T3 attachments directory)
  --mock <path>=><json> Answer requests to this path with this JSON; repeat for more`);
  process.exit(1);
}

const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8" }).trim();
const [width, height] = SIZES[o.size!] ?? o.size!.split("x").map(Number);
if (!width || !height) throw new Error(`Unknown size ${o.size}`);
const themes = o.theme === "both" ? ["dark", "light"] : [o.theme!];
const out = resolve(
  o.out ??
    join(
      homedir(),
      ".t3/userdata/attachments",
      git("rev-parse", "--abbrev-ref", "HEAD").replace(/[^\w.-]+/g, "-"),
    ),
);
mkdirSync(out, { recursive: true });

const serve = async (cwd: string) => {
  const child = spawn(resolve("node_modules/.bin/vite"), ["--port", "0"], {
    cwd,
    env: { ...process.env, NO_COLOR: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  const url = await new Promise<string>((done, fail) => {
    const read = (chunk: Buffer) => {
      log += chunk;
      const match = /Local:\s+(http\S+?)\/?\s/.exec(log);
      if (match) done(match[1]!);
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.once("exit", () => fail(new Error(`Vite exited:\n${log}`)));
  });
  return { url, stop: () => (child.kill(), once(child, "exit")) };
};

const clickable = (page: Page) =>
  page.evaluate(() => {
    const roles = /^(button|link|tab|menuitem|option|checkbox|switch|radio)$/;
    const found = new Set<string>();
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const role = el.getAttribute("role") ?? "";
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height || found.size >= 25) continue;
      const tag = el.tagName.toLowerCase();
      const pointer = getComputedStyle(el).cursor === "pointer";
      if (!pointer && !roles.test(role) && !/^(a|button|summary)$/.test(tag))
        continue;
      if (el.parentElement?.closest("a,button,[role=button]")) continue;
      const name = (el.getAttribute("aria-label") ?? el.textContent ?? "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 40);
      const kind = roles.test(role)
        ? role
        : ({ a: "link", button: "button" } as Record<string, string>)[tag];
      if (name)
        found.add(
          kind ? `role=${kind}[name="${name}"]` : `${tag} >> text=${name}`,
        );
    }
    return [...found];
  });

const shoot = async (
  browser: Browser,
  url: string,
  theme: string,
  file: string,
) => {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    colorScheme: theme as "dark" | "light",
    hasTouch: o.size === "phone",
  });
  context.setDefaultTimeout(60_000);
  const page = await context.newPage();
  const visible = (selector: string) =>
    page.locator(selector).filter({ visible: true }).first();
  try {
    for (const mock of o.mock!) {
      const at = mock.indexOf("=>");
      await page.route(`**${mock.slice(0, at)}`, (r) =>
        r.fulfill({ json: JSON.parse(mock.slice(at + 2)) }),
      );
    }
    await page.goto(url, { waitUntil: "networkidle" });
    for (const [i, target] of o.click!.entries()) {
      const held = i === o.click!.length - 1 && o.modifier;
      await visible(target)
        .click({ modifiers: held ? [held as "Meta"] : [] })
        .catch(async (error: Error) => {
          throw new Error(
            `${error.message.split("\n")[0]}\nClickable now:\n${(await clickable(page)).join("\n")}`,
          );
        });
      await page.waitForLoadState("networkidle");
    }
    for (const step of o.fill!) {
      const at = step.lastIndexOf("=>");
      await visible(step.slice(0, at)).fill(step.slice(at + 2));
    }
    if (o.type) await page.keyboard.type(o.type);
    for (const step of o.scroll!) {
      const at = step.lastIndexOf("=>");
      await visible(step.slice(0, at)).evaluate(
        (el, y) => el.scrollBy(0, y),
        Number(step.slice(at + 2)),
      );
      await page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(done)),
          ),
      );
      await page.waitForLoadState("networkidle");
    }
    if (o.wait) await visible(o.wait).waitFor();
    if (o.hover) await visible(o.hover).hover();
    await page.evaluate(() => document.fonts.ready);
    const shot = { path: file, animations: "disabled" as const };
    if (o.element) await visible(o.element).screenshot(shot);
    else await page.screenshot({ ...shot, fullPage: o.full });
  } finally {
    await context.close();
  }
};

const slug = (path: string) =>
  path.replace(/\W+/g, "-").replace(/^-|-$/g, "") || "home";
const fileFor = (path: string, label: string, theme: string) =>
  join(
    out,
    [slug(path), o.size, label, theme].filter(Boolean).join("-") + ".png",
  );

const capture = async (browser: Browser, cwd: string, label: string) => {
  const server = await serve(cwd);
  try {
    for (const path of paths)
      for (const theme of themes)
        await shoot(
          browser,
          server.url + path,
          theme,
          fileFor(path, label, theme),
        );
  } finally {
    await server.stop();
  }
};

const sheet = async (browser: Browser, labels: string[]) => {
  const columns = themes.flatMap((theme) =>
    labels.map((label) => ({ theme, label })),
  );
  const cell = Math.floor(Math.min(width, 1560 / columns.length));
  const image = (file: string) =>
    `data:image/png;base64,${readFileSync(file).toString("base64")}`;
  const rows = paths.map(
    (path) =>
      `<p>${path.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</p><div>${columns
        .map(
          ({ theme, label }) =>
            `<figure><figcaption>${[label, theme].filter(Boolean).join(" ")}</figcaption><img src="${image(fileFor(path, label, theme))}"></figure>`,
        )
        .join("")}</div>`,
  );
  const page = await browser.newPage({
    viewport: {
      width: cell * columns.length + 8 * (columns.length + 1),
      height: 100,
    },
  });
  await page.setContent(
    `<style>body{margin:8px;font:13px system-ui;background:#fff;color:#000}p{margin:0 0 4px}div{display:flex;gap:8px;align-items:flex-start;margin-bottom:12px}figure{margin:0;width:${cell}px}img{width:100%;display:block;outline:1px solid #999}</style>${rows.join("")}`,
  );
  const file = join(out, `${slug(paths[0]!)}-${o.size}-sheet.png`);
  await page.screenshot({ path: file, fullPage: true });
  await page.close();
  return file;
};

const browser = await webkit.launch().catch((error: Error) => {
  throw new Error(
    `${error.message.split("\n")[0]}\nRun pnpm exec playwright-core install webkit`,
  );
});
const before =
  o.before &&
  `/tmp/shot-${git("rev-parse", "--short", o.before)}-${process.pid}`;
if (before) {
  git("worktree", "add", "--detach", before, o.before!);
  for (const link of ["node_modules", "data", "rules"])
    symlinkSync(realpathSync(link), join(before, link));
}
try {
  const labels = before ? ["before", "after"] : [""];
  await capture(browser, ".", before ? "after" : "");
  if (before) await capture(browser, before, "before");
  const files = paths.flatMap((path) =>
    themes.flatMap((theme) =>
      labels.map((label) => fileFor(path, label, theme)),
    ),
  );
  console.log(files.join("\n"));
  if (files.length > 1) console.log(`sheet: ${await sheet(browser, labels)}`);
} finally {
  await browser.close();
  if (before) git("worktree", "remove", before);
}
