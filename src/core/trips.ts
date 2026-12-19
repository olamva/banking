import { compileRule, ruleKey } from "./match.ts";
import type { RuleMap } from "./ruleFiles.ts";
import type { Categorized } from "./types.ts";

export type Trip = {
  id: string;
  name: string;
  from: string;
  to: string;
  countries: string[];
  rows: Categorized[];
  suggested: Categorized[];
  cost: number;
};

export const NOT_A_TRIP = "none";

const HOME = "Norway";
const GAP = 3;
const SAME_COUNTRY_GAP = 7;
const MIN_ROWS = 3;
const TRAVEL_DAYS = 2;
const BOOK_DAYS = 60;
const SUGGEST_DAYS = 365;
const DIGITAL = new Set([
  "medier_og_underholdning",
  "forsikring",
  "diverse/medlemskap_veldedighet",
  "hobby_og_fritid/nettjenester",
]);

const day = (date: string) => Date.parse(`${date}T12:00:00Z`) / 864e5;
const byDate = (a: Categorized, b: Categorized) => a.date.localeCompare(b.date);
const abroad = (t: Categorized) => t.country !== null && t.country !== HOME;
const travel = (t: Categorized) => t.category === "reise" && !abroad(t);
const flight = (t: Categorized) =>
  travel(t) && t.subcategory === "flybilletter" && t.amount < 0;
const digital = (t: Categorized) =>
  t.isSubscription ||
  t.isRecurring ||
  !!t.recurring ||
  DIGITAL.has(t.category) ||
  DIGITAL.has(`${t.category}/${t.subcategory}`);

export const linkKey = (t: Categorized): string =>
  ruleKey({
    pattern: (t.description.split(",")[0] ?? t.description)
      .trim()
      .toLowerCase(),
    date: t.date,
    amount: t.amount.toFixed(2),
  });

type Span = {
  from: string;
  to: string;
  where: Set<string | null>;
  rows: Categorized[];
};

const cluster = (rows: Categorized[]): Span[] => {
  const groups: Categorized[][] = [];
  for (const t of rows.filter((t) => !digital(t))) {
    const last = groups.at(-1);
    const prev = last?.at(-1);
    const gap = prev ? day(t.date) - day(prev.date) : Infinity;
    if (
      last &&
      (gap <= GAP || (gap <= SAME_COUNTRY_GAP && prev!.country === t.country))
    )
      last.push(t);
    else groups.push([t]);
  }
  const spans = groups
    .filter((g) => g.length >= MIN_ROWS)
    .map((g) => ({
      from: g[0]!.date,
      to: g.at(-1)!.date,
      where: new Set(g.map((t) => t.country)),
      rows: g,
    }));
  const kept = new Set(spans.flatMap((s) => s.rows));
  for (const t of rows.filter((t) => !kept.has(t)))
    spans
      .find((s) => s.from <= t.date && t.date <= s.to && s.where.has(t.country))
      ?.rows.push(t);
  return spans;
};

const countriesOf = (rows: Categorized[]) => {
  const merchants = Map.groupBy(rows.filter(abroad), (t) => t.country!);
  const named = [...merchants]
    .filter(([, v]) => new Set(v.map((t) => t.counterparty)).size >= 2)
    .map(([k]) => k);
  return named.length
    ? named
    : [[...merchants].toSorted((a, b) => b[1].length - a[1].length)[0]![0]];
};

const monthOf = (date: string, withDay: boolean) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    ...(withDay && { day: "numeric" }),
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const nameTrips = (trips: Omit<Trip, "name">[]): Trip[] => {
  const place = (t: Omit<Trip, "name">) => t.countries.join(" and ");
  const base = trips.map((t) => `${place(t)}, ${monthOf(t.from, false)}`);
  return trips.map((t, i) => ({
    ...t,
    name:
      base.indexOf(base[i]!) === base.lastIndexOf(base[i]!)
        ? base[i]!
        : `${place(t)}, ${monthOf(t.from, true)}`,
  }));
};

export function findTrips(txns: Categorized[], links: RuleMap): Trip[] {
  const rules = Object.entries(links).map(([key, value]) => ({
    rule: compileRule(key, "trips"),
    value,
  }));
  const live = txns.filter((t) => !t.excluded && !t.isPending).toSorted(byDate);
  const linked = new Map(
    live.flatMap((t) => {
      const hit = rules
        .filter((r) => r.rule.matches(t))
        .toSorted((a, b) => b.rule.weight - a.rule.weight)[0];
      return hit ? [[t, hit.value] as const] : [];
    }),
  );
  const free = live.filter((t) => !linked.has(t));
  const spans = cluster(free.filter((t) => t.amount < 0 && abroad(t)));
  const taken = new Set(spans.flatMap((s) => s.rows));
  const join = (s: Span, t: Categorized) => {
    s.rows.push(t);
    taken.add(t);
  };
  for (const [t, value] of linked) {
    const s = spans.find((s) => s.from <= value && value <= s.to);
    if (s) join(s, t);
  }
  spans.forEach((s, i) => {
    const after = spans[i - 1]?.to ?? "";
    for (const t of free.filter((t) => travel(t) && !taken.has(t))) {
      const gap = day(s.from) - day(t.date);
      const near = gap <= TRAVEL_DAYS && day(t.date) - day(s.to) <= TRAVEL_DAYS;
      const booked = flight(t) && t.date > after && gap > 0 && gap <= BOOK_DAYS;
      if (near || booked) join(s, t);
    }
  });
  const suggested = Map.groupBy(
    free.filter(
      (t) => (flight(t) || (travel(t) && t.amount > 0)) && !taken.has(t),
    ),
    (t) =>
      spans.find(
        (s) => s.from > t.date && day(s.from) - day(t.date) <= SUGGEST_DAYS,
      ),
  );
  return nameTrips(
    spans.map((s) => ({
      id: s.from,
      from: s.from,
      to: s.to,
      countries: countriesOf(s.rows),
      rows: s.rows.toSorted(byDate),
      suggested: suggested.get(s) ?? [],
      cost: -s.rows.reduce((n, t) => n + t.amount, 0),
    })),
  );
}

export const withTrips = (
  txns: Categorized[],
  trips: Trip[],
): Categorized[] => {
  const of = new Map(trips.flatMap((p) => p.rows.map((t) => [t, p.name])));
  return txns.map((t) => (of.has(t) ? { ...t, trip: of.get(t) } : t));
};
