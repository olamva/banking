import { merchantOf } from "./select.ts";
import type { Categorized } from "./types.ts";

export type Cadence =
  | "weekly"
  | "biweekly"
  | "monthly"
  | "bimonthly"
  | "quarterly"
  | "halfyearly"
  | "yearly"
  | "irregular";

type Rhythm = {
  cadence: Cadence;
  days: number;
  months: number;
  min: number;
  max: number;
};

const RHYTHMS: Rhythm[] = [
  { cadence: "weekly", days: 7, months: 0, min: 5, max: 9 },
  { cadence: "biweekly", days: 14, months: 0, min: 11, max: 17 },
  { cadence: "monthly", days: 30.44, months: 1, min: 25, max: 36 },
  { cadence: "bimonthly", days: 60.88, months: 2, min: 52, max: 70 },
  { cadence: "quarterly", days: 91.31, months: 3, min: 80, max: 100 },
  { cadence: "halfyearly", days: 182.62, months: 6, min: 165, max: 200 },
  { cadence: "yearly", days: 365.25, months: 12, min: 340, max: 390 },
];

export type Kind = "subscription" | "bill";
const BILLS = new Set(["faste_utgifter", "forsikring", "sparing"]);

const IRREGULAR_ACTIVE_DAYS = 60;
const NEW_DAYS = 60;
const RECENT_GAPS = 6;
const STEADY = 3;

export type Charge = { date: string; amount: number };

export type Recurring = {
  name: string;
  kind: Kind;
  category: string;
  account: string;
  cadence: Cadence;
  charges: Charge[];
  amount: number;
  variable: boolean;
  change: { from: number; to: number; date: string } | null;
  monthly: number;
  paid: number;
  first: string;
  last: string;
  next: string | null;
  active: boolean;
  late: boolean;
  fresh: boolean;
  latest: Categorized;
};

export type Due = {
  date: string;
  item: Recurring;
  amount: number;
  state: "paid" | "due" | "late";
};

const DAY = 864e5;
const dayOf = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY;
const isoOf = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

export const addDays = (date: string, n: number) => isoOf(dayOf(date) + n);

export const addMonths = (date: string, n: number) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const end = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, end)))
    .toISOString()
    .slice(0, 10);
};

const step = (r: Rhythm, date: string, n = 1) =>
  r.months ? addMonths(date, r.months * n) : addDays(date, r.days * n);

const median = (xs: number[]) => {
  const s = xs.toSorted((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

const rhythmOf = (charges: Charge[]): Rhythm | null => {
  const dates = charges.slice(-RECENT_GAPS - 1).map((c) => dayOf(c.date));
  const gaps = dates.slice(1).map((d, i) => d - dates[i]!);
  if (gaps.length === 0) return null;
  const mid = median(gaps);
  const r = RHYTHMS.find((r) => mid >= r.min && mid <= r.max);
  if (!r) return null;
  const fits = gaps.filter((g) => g >= r.min && g <= r.max).length;
  return fits * 2 >= gaps.length ? r : null;
};

const graceOf = (r: Rhythm) =>
  Math.min(30, Math.max(3, Math.round(r.days * 0.2)));

const round = (n: number) => Math.round(n * 100) / 100;

const chargesOf = (rows: Categorized[]): Charge[] =>
  [...Map.groupBy(rows, (t) => t.date)]
    .map(([date, list]) => ({
      date,
      amount: round(-list.reduce((s, t) => s + t.amount, 0)),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

const pricing = (charges: Charge[]) => {
  const last = charges.at(-1)!;
  const run =
    charges.length -
    1 -
    charges.findLastIndex((c) => Math.abs(c.amount - last.amount) >= 1);
  if (run >= STEADY)
    return { amount: last.amount, variable: false, change: null };
  const before = charges
    .slice(0, -run)
    .slice(-5)
    .map((c) => c.amount);
  const spread = before.length ? Math.max(...before) - Math.min(...before) : 0;
  const variable =
    before.length >= 2 && spread > 0.1 * Math.max(...before, last.amount);
  const change =
    before.length >= 2 && spread < 1
      ? { from: before.at(-1)!, to: last.amount, date: charges.at(-run)!.date }
      : null;
  const amount = variable
    ? round(charges.slice(-3).reduce((s, c) => s + c.amount, 0) / 3)
    : last.amount;
  return { amount, variable, change };
};

const itemOf = (
  name: string,
  rows: Categorized[],
  asOf: string,
): Recurring | null => {
  const charges = chargesOf(rows);
  if (charges.length === 0) return null;
  const latest = rows.reduce((a, t) => (t.date >= a.date ? t : a));
  const first = charges[0]!.date;
  const last = charges.at(-1)!.date;
  const r = rhythmOf(charges);
  const { amount, variable, change } = pricing(charges);
  const next = r ? step(r, last) : null;
  const yearAgo = addDays(asOf, -365);
  const lastYear = charges
    .filter((c) => c.date > yearAgo)
    .reduce((s, c) => s + c.amount, 0);
  const active = r
    ? addDays(next!, graceOf(r)) >= asOf
    : last >= addDays(asOf, -IRREGULAR_ACTIVE_DAYS);
  return {
    name,
    kind: BILLS.has(latest.category) ? "bill" : "subscription",
    category: latest.category,
    account: latest.account,
    cadence: r?.cadence ?? "irregular",
    charges,
    amount,
    variable,
    change,
    monthly: round(
      r
        ? r.months
          ? amount / r.months
          : (amount * 365.25) / r.days / 12
        : lastYear / 12,
    ),
    paid: round(charges.reduce((s, c) => s + c.amount, 0)),
    first,
    last,
    next,
    active,
    late: active && next !== null && next < asOf,
    fresh: first >= addDays(asOf, -NEW_DAYS),
    latest,
  };
};

export const dataEnd = (txns: Categorized[]) =>
  txns.reduce((d, t) => (t.date > d ? t.date : d), "");

export function recurring(txns: Categorized[]): Recurring[] {
  const asOf = dataEnd(txns);
  const counted = txns.filter((t) => !t.excluded);
  const flagged = new Set(
    counted
      .filter((t) => t.isSubscription || t.isRecurring)
      .map((t) => merchantOf(t)),
  );
  return [
    ...Map.groupBy(
      counted.filter((t) => t.amount < 0 && flagged.has(merchantOf(t))),
      (t) => merchantOf(t),
    ),
  ]
    .flatMap(([name, rows]) => itemOf(name, rows, asOf) ?? [])
    .sort((a, b) => b.monthly - a.monthly);
}

const byDate = (a: Due, b: Due) =>
  a.date.localeCompare(b.date) || b.amount - a.amount;

export function dueBetween(
  items: Recurring[],
  from: string,
  to: string,
  today: string,
): Due[] {
  return items
    .flatMap((item) => {
      const r = RHYTHMS.find((r) => r.cadence === item.cadence);
      if (!item.active || !r) return [];
      const out: Due[] = [];
      for (let n = 1; ; n++) {
        const date = step(r, item.last, n);
        if (date > to) break;
        if (date >= from)
          out.push({
            date,
            item,
            amount: item.amount,
            state: date < today ? "late" : "due",
          });
      }
      return out;
    })
    .sort(byDate);
}

export function nextOn(item: Recurring, from: string): string | null {
  const r = RHYTHMS.find((r) => r.cadence === item.cadence);
  if (!r || !item.next || item.late) return item.next;
  let n = 1;
  while (step(r, item.last, n) < from) n++;
  return step(r, item.last, n);
}

export function monthEntries(
  items: Recurring[],
  month: string,
  today: string,
): Due[] {
  const from = `${month}-01`;
  const to = addDays(addMonths(from, 1), -1);
  return [
    ...items.flatMap((item) =>
      item.charges
        .filter((c) => c.date >= from && c.date <= to)
        .map((c): Due => ({ ...c, item, state: "paid" })),
    ),
    ...dueBetween(items, from, to, today),
  ].sort(byDate);
}
