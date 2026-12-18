import { useState } from "react";
import { topCategory, type Item, type Purchase } from "../../core/items.ts";
import { merchantOf, type Period } from "../../core/select.ts";
import { eachDay, monthsBetween } from "../../core/stats.ts";
import type { Categorized } from "../../core/types.ts";
import { Panel, StatTile, deltaInfo } from "./Cards.tsx";
import type { BarItem } from "./Charts.tsx";
import { ChoiceToggle } from "./ChoiceToggle.tsx";
import { fmtNOK } from "./format.ts";
import { MonthlyIcon } from "./icons.ts";
import { SpendLines } from "./SpendLines.tsx";

const DAY_LIMIT = 92;
const TOP_KINDS = 6;

type Chart = "total" | "categories";
const CHART_LABEL: Record<Chart, string> = {
  total: "Total",
  categories: "Categories",
};

const spentOf = (items: Item[]) => items.reduce((n, i) => n + i.spent, 0);

const seriesOf = (
  purchases: Purchase[],
  ats: string[],
  bucket: "day" | "month",
) => {
  const by = Map.groupBy(purchases, (p) =>
    bucket === "day" ? p.date : p.date.slice(0, 7),
  );
  return ats.map((at) => ({
    at,
    totalIn: 0,
    totalOut: (by.get(at) ?? []).reduce((n, p) => n + p.amount, 0),
  }));
};

interface SpendChartProps {
  items: Item[];
  rows: Categorized[];
  period: Period;
}

export const SpendChart = ({ items, rows, period: p }: SpendChartProps) => {
  const [chart, setChart] = useState<Chart>("total");
  const dates = rows.map((t) => t.date).sort();
  const from = p.from && p.from > dates[0]! ? p.from : dates[0]!;
  const to = p.to && p.to < dates.at(-1)! ? p.to : dates.at(-1)!;
  const days = eachDay(from, to);
  const bucket = days.length <= DAY_LIMIT ? "day" : "month";
  const ats = bucket === "day" ? days : monthsBetween(from, to);
  if (ats.length < 2) return null;
  const all = items.flatMap((i) => i.purchases);
  const tops = [...Map.groupBy(items, (i) => topCategory(i.category))]
    .map(([label, list]) => ({ label, list, spent: spentOf(list) }))
    .sort((a, b) => b.spent - a.spent)
    .slice(0, TOP_KINDS);
  const byKind = chart === "categories" && tops.length > 1;
  return (
    <Panel
      title={byKind ? "Item spending by category" : "Item spending"}
      icon={MonthlyIcon}
      className="mb-8"
      description={byKind && `The ${tops.length} biggest item categories.`}
      action={
        <ChoiceToggle
          value={chart}
          offered={tops.length > 1 ? ["total", "categories"] : ["total"]}
          labels={CHART_LABEL}
          name="Chart lines"
          onChange={setChart}
        />
      }
    >
      <SpendLines
        series={seriesOf(all, ats, bucket)}
        bucket={bucket}
        income={false}
        spend={!byKind}
        band={false}
        trend={false}
        groups={
          byKind
            ? tops.map((t) => ({
                name: t.label,
                series: seriesOf(
                  t.list.flatMap((i) => i.purchases),
                  ats,
                  bucket,
                ),
              }))
            : []
        }
      />
    </Panel>
  );
};

const receiptsOf = (items: Item[]) =>
  new Set(items.flatMap((i) => i.purchases.map((p) => p.receipt))).size;

const perReceipt = (items: Item[]) => spentOf(items) / receiptsOf(items);

interface ItemTilesProps {
  kept: Item[];
  before: Item[];
  vsLabel?: string;
}

export const ItemTiles = ({ kept, before, vsLabel }: ItemTilesProps) => {
  const vs = before.length > 0 ? vsLabel : undefined;
  const delta = (of: (items: Item[]) => number) =>
    vs ? deltaInfo(of(kept), of(before), false) : undefined;
  return (
    <div className="mb-8 grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-x-10 gap-y-5 max-sm:grid-cols-2">
      <StatTile
        label="Spent on items"
        value={fmtNOK(spentOf(kept))}
        vs={vs}
        delta={delta(spentOf)}
      />
      <StatTile
        label="Per receipt"
        value={fmtNOK(perReceipt(kept))}
        vs={vs}
        delta={delta(perReceipt)}
      />
      <StatTile label="Receipts" value={String(receiptsOf(kept))} />
      <StatTile
        label="Purchases"
        value={String(kept.reduce((n, i) => n + i.count, 0))}
      />
    </div>
  );
};

export const storeBars = (items: Item[], rows: Categorized[]): BarItem[] => {
  const merchant = new Map(rows.map((t) => [t.receipt, merchantOf(t)]));
  return [
    ...Map.groupBy(
      items.flatMap((i) => i.purchases),
      (p) => merchant.get(p.receipt) ?? p.store,
    ),
  ]
    .map(([label, list]) => ({
      label,
      total: list.reduce((n, p) => n + p.amount, 0),
      count: new Set(list.map((p) => p.receipt)).size,
    }))
    .sort((a, b) => b.total - a.total);
};
