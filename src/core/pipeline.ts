import { existsSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { basename, dirname } from "node:path";
import {
  categorize,
  loadCategories,
  loadCountries,
  loadFamily,
  loadGiro,
  loadNotSubscriptions,
  loadPayees,
  loadPrices,
  loadSubscriptions,
  renamePayees,
  setCountries,
} from "./categorize.ts";
import { openDb, rebuild as rebuildDb } from "./db.ts";
import { exclude, type Accounts } from "./exclude.ts";
import { narrowings } from "./narrowings.ts";
import { DATA_DIR, DB_FILE, RULES_DIR } from "./paths.ts";
import { normalizeMonth, osloDate } from "./normalize.ts";
import type { Balance } from "./balances.ts";
import {
  coopReceipt,
  mailReceipt,
  matchReceipts,
  priceReceipts,
  remaReceipt,
  trumfReceipt,
  type Found,
} from "./receipts.ts";
import type { Categorized } from "./types.ts";

const debug = (...args: unknown[]): void => {
  if (process.env.DEBUG === "1") console.error(...args);
};

export { DB_FILE };
export const RAW = `${DATA_DIR}/raw`;

export function monthsOnDisk(): string[] {
  if (!existsSync(RAW)) return [];
  return readdirSync(RAW, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^\d{4}-\d{2}$/.test(e.name))
    .map((e) => e.name)
    .sort();
}

const mails = new Map<string, Promise<Found>>();

const READERS: Record<string, (file: string) => Promise<Found | null>> = {
  rema: async (file) => remaReceipt(JSON.parse(await readFile(file, "utf8"))),
  trumf: async (file) => trumfReceipt(JSON.parse(await readFile(file, "utf8"))),
  coop: async (file) => coopReceipt(JSON.parse(await readFile(file, "utf8"))),
  gmail: (file) => {
    if (!mails.has(file))
      mails.set(
        file,
        readFile(file).then((raw) => mailReceipt(basename(file, ".eml"), raw)),
      );
    return mails.get(file)!;
  },
};

export async function receiptsOnDisk(): Promise<Found[]> {
  const found: Found[] = [];
  for (const [source, read] of Object.entries(READERS)) {
    const dir = `${RAW}/receipts/${source}`;
    if (!existsSync(dir)) continue;
    for (const name of (await readdir(dir)).sort()) {
      const hit = await read(`${dir}/${name}`).catch((e: unknown) => {
        console.error(
          `skipped ${dir}/${name}: ${e instanceof Error ? e.message : e}`,
        );
        return null;
      });
      if (hit && Number.isFinite(hit.receipt.at)) found.push(hit);
    }
  }
  return found;
}

export const BALANCES = `${RAW}/accounts.json`;

async function balancesOnDisk(
  names: Record<string, string>,
): Promise<Balance[]> {
  if (!existsSync(BALANCES)) return [];
  const { accounts = [] } = JSON.parse(await readFile(BALANCES, "utf8")) as {
    accounts?: { key: string; name?: string; balance?: number }[];
  };
  const date = osloDate(statSync(BALANCES).mtimeMs);
  return accounts.flatMap((a) =>
    typeof a.balance === "number"
      ? [
          {
            accountKey: a.key,
            account: names[a.key] ?? a.name ?? a.key,
            balance: a.balance,
            date,
          },
        ]
      : [],
  );
}

export async function loadRules() {
  const accounts: Accounts = JSON.parse(
    await readFile(`${RULES_DIR}/accounts.json`, "utf8"),
  );
  const [
    countries,
    categories,
    subscriptions,
    giro,
    family,
    notSubscriptions,
    payees,
    prices,
  ] = await Promise.all([
    loadCountries(),
    loadCategories(),
    loadSubscriptions(),
    loadGiro(),
    loadFamily(),
    loadNotSubscriptions(),
    loadPayees(),
    loadPrices(),
  ]);
  return {
    accounts,
    names: Object.fromEntries(
      Object.entries(accounts).flatMap(([key, a]) =>
        a.name ? [[key, a.name] as const] : [],
      ),
    ),
    cards: new Set(
      Object.entries(accounts)
        .filter(([, a]) => a.card)
        .map(([key]) => key),
    ),
    countries,
    categories,
    subscriptions,
    giro,
    family,
    notSubscriptions,
    payees,
    prices,
  };
}

export async function pipeline(
  month: string,
  { rename = true } = {},
  rules?: Awaited<ReturnType<typeof loadRules>>,
): Promise<Categorized[]> {
  const r = rules ?? (await loadRules());
  const rows = categorize(
    exclude(
      setCountries(
        await normalizeMonth(`${RAW}/${month}`, r.names, r.cards),
        r.countries,
      ),
      r.accounts,
    ),
    r.categories,
    r.subscriptions,
    r.giro,
    r.cards,
    r.family,
    r.notSubscriptions,
  );
  return rename ? renamePayees(rows, r.payees) : rows;
}

export function netByReason(rows: Categorized[]): Map<string, number> {
  const net = new Map<string, number>();
  for (const r of rows) {
    if (!r.excluded || !r.reason || r.reason === "investment movement")
      continue;
    // The two legs of a card bill are one pair with two names. Net them together,
    // or every bill reports an error.
    const pair = r.reason.replace(/ \(card side\)$/, "");
    net.set(pair, (net.get(pair) ?? 0) + r.amount);
  }
  return net;
}

const stamp = (dir: string): string =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => `${f}:${statSync(`${dir}/${f}`).ctimeMs}`)
    .join();

const built = new Map<string, { key: string; rows: Categorized[] }>();
let loaded: { stamp: string; rules: ReturnType<typeof loadRules> } | null =
  null;
let warned = "";

async function build(): Promise<number> {
  const months = monthsOnDisk();
  const ruleStamp = stamp(RULES_DIR);
  if (loaded?.stamp !== ruleStamp)
    loaded = { stamp: ruleStamp, rules: loadRules() };
  const rules = await loaded.rules.catch((e: unknown) => {
    loaded = null;
    throw e;
  });
  const rows = (
    await Promise.all(
      months.map(async (month) => {
        const key = ruleStamp + stamp(`${RAW}/${month}`);
        if (built.get(month)?.key === key) return built.get(month)!.rows;
        const fresh = await pipeline(month, { rename: false }, rules).catch(
          (e: unknown) => {
            throw new Error(
              `${RAW}/${month}: ${e instanceof Error ? e.message : e}`,
              { cause: e },
            );
          },
        );
        built.set(month, { key, rows: fresh });
        return fresh;
      }),
    )
  ).flat();
  const loose = warned === ruleStamp ? [] : narrowings(rows, rules.categories);
  warned = ruleStamp;
  for (const l of loose) {
    console.error(
      `\nwarning: ${JSON.stringify(l.pattern)} only works where it sits, losing rows to ` +
        l.beaten.map((b) => JSON.stringify(b.pattern)).join(", ") +
        (l.suggest
          ? `\n  narrow it to ${JSON.stringify(l.suggest)}`
          : `\n  narrow it by hand — a winner is anchored and cannot be inlined`),
    );
  }
  // A reason that does not net to zero has one excluded leg and one counted leg.
  // This removes real money from both totals.
  for (const [, net] of netByReason(rows)) {
    if (Math.abs(net) < 0.005) continue;
    console.error(
      `\nwarning: excluded reason nets to a non-zero value.` +
        `\nOne leg of a pair is being excluded while the other is counted.`,
    );
  }
  const balances = await balancesOnDisk(rules.names);
  const receipts = new Map([
    ...priceReceipts(rows, rules.prices),
    ...matchReceipts(rows, await receiptsOnDisk()),
  ]);
  await mkdir(dirname(DB_FILE), { recursive: true });
  const next = `${DB_FILE}.${process.pid}.tmp`;
  rmSync(next, { force: true });
  const db = openDb(next);
  try {
    rebuildDb(
      db,
      renamePayees(
        rows.map((r) =>
          receipts.has(r) ? { ...r, receipt: receipts.get(r)! } : r,
        ),
        rules.payees,
      ),
      balances,
    );
  } finally {
    db.close();
  }
  renameSync(next, DB_FILE);
  debug(`rebuilt ${DB_FILE} from ${months.length} months, ${rows.length} rows`);
  return rows.length;
}

let rebuilding: Promise<unknown> = Promise.resolve();

export function rebuildAll(): Promise<number> {
  const run = rebuilding.then(build);
  rebuilding = run.catch(() => undefined);
  return run;
}
