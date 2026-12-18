import type { RuleMap } from "./ruleFiles.ts";
import { byMonth, monthStats, monthsBetween } from "./stats.ts";
import type { Categorized } from "./types.ts";

export type Budget = {
  category: string;
  median: number;
  suggested: number;
  target: number;
  set: boolean;
  fixed: boolean;
};

export type BudgetPlan = {
  months: string[];
  income: number;
  budgets: Budget[];
};

const WINDOW = 12;
const STEP = 100;
const FIXED_SHARE = 0.5;
const FIXED_CATEGORY = "faste_utgifter";

const median = (values: number[]) => {
  const sorted = values.toSorted((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

const rounded = (n: number) => Math.round(n / STEP) * STEP;

const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + by, 1));
  return d.toISOString().slice(0, 7);
};

export const budgetMonths = (txns: Categorized[], current: string) => {
  const first = txns.reduce((d, t) => (t.date < d ? t.date : d), current);
  const last = shiftMonth(current, -1);
  const start = shiftMonth(current, -WINDOW);
  const from = first.slice(0, 7) > start ? first.slice(0, 7) : start;
  return from > last ? [] : monthsBetween(`${from}-01`, `${last}-01`);
};

const fixedShare = (txns: Categorized[], category: string) => {
  const own = txns.filter(
    (t) => t.category === category && t.amount < 0 && !t.excluded,
  );
  const all = own.reduce((n, t) => n - t.amount, 0);
  const recurring = own
    .filter((t) => t.recurring)
    .reduce((n, t) => n - t.amount, 0);
  return all > 0 ? recurring / all : 0;
};

export function budgetPlan(
  txns: Categorized[],
  set: RuleMap,
  current: string,
): BudgetPlan {
  const months = budgetMonths(txns, current);
  const inWindow = txns.filter((t) => months.includes(t.date.slice(0, 7)));
  const stats = new Map(
    byMonth(inWindow).map(({ month, txns }) => [
      month,
      monthStats(month, txns),
    ]),
  );
  const spent = (month: string, category: string) =>
    stats.get(month)?.categories.find((c) => c.category === category)?.total ??
    0;
  const income =
    months.reduce((n, m) => n + (stats.get(m)?.totalIn ?? 0), 0) /
    Math.max(months.length, 1);
  const categories = new Set([
    ...[...stats.values()].flatMap((s) => s.categories.map((c) => c.category)),
    ...Object.keys(set),
  ]);
  const base = [...categories]
    .map((category) => ({
      category,
      median: median(months.map((m) => spent(m, category))),
      fixed:
        category === FIXED_CATEGORY ||
        fixedShare(inWindow, category) >= FIXED_SHARE,
      chosen: Number(set[category]),
      set: category in set && Number.isFinite(Number(set[category])),
    }))
    .filter((b) => b.median > 0 || b.set);
  const flexible = base.filter((b) => !b.fixed && !b.set);
  const committed = base
    .filter((b) => b.fixed || b.set)
    .reduce((n, b) => n + (b.set ? b.chosen : b.median), 0);
  const wanted = flexible.reduce((n, b) => n + b.median, 0);
  const room = Math.max(income - committed, 0);
  const scale = wanted > room ? room / wanted : 1;
  const budgets = base
    .map(({ category, median, fixed, chosen, set }) => {
      const suggested = rounded(fixed ? median : median * scale);
      return {
        category,
        median,
        suggested,
        target: set ? chosen : suggested,
        set,
        fixed,
      };
    })
    .sort((a, b) => b.target - a.target);
  return { months, income, budgets };
}
