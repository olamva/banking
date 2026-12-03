import type { ReactNode } from "react";
import {
  groupsOf,
  inRange,
  itemSpend,
  keepsItemsOnly,
  matchesFilters,
  searchAsItem,
  type Filters,
  type Period,
} from "../../core/select.ts";
import { dropsItemsOnly, withoutItems } from "../../core/itemExclusion.ts";
import { settledBounds } from "../../core/bounds.ts";
import {
  byMonth,
  cumulative,
  dailySeries,
  monthStats,
  monthlySeries,
  subscriptionGroupsIn,
  totals,
  withGaps,
  yearStats,
  type SeriesPoint,
} from "../../core/stats.ts";
import type { Categorized } from "../../core/types.ts";
import { Breakdowns } from "./Breakdowns.tsx";
import { NoMatches, Panel } from "./Cards.tsx";
import {
  GRAIN_LABEL,
  GRAIN_SUFFIX,
  GROUP_LABEL,
  chartSubject,
  useChartGroup,
} from "./chartGroup.ts";
import { mapRules, type RulesApi } from "./data.ts";
import { Items } from "./Items.tsx";
import { grossRows, onePerson, personView } from "./person.ts";
import type { SetFilters } from "./pick.ts";
import { SpendLines } from "./SpendLines.tsx";
import type { Bucket } from "./axis.ts";
import { MonthlyIcon } from "./icons.ts";
import { ChoiceToggle } from "./ChoiceToggle.tsx";
import { ExcludedInfo, NothingCounted } from "./Excluded.tsx";
import { Totals } from "./Totals.tsx";
import type { Grain } from "./url.ts";

const CARD_GRID =
  "grid grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] gap-x-10 gap-y-8 [&>*:last-child:nth-child(odd)]:col-span-full";

const CARD_GRID_3 =
  "grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-x-10 gap-y-8 [&>*:last-child:nth-child(3n+1)]:col-span-full";

const alignTo = (series: SeriesPoint[], compare: SeriesPoint[], p: Period) =>
  p.kind === "recent"
    ? compare.map((c, i) => ({ ...c, at: series[i]?.at ?? c.at }))
    : compare;

const chartBounds = (
  shown: Categorized[],
  all: Categorized[],
  f: Filters,
  p: Period,
  compared: boolean,
) => {
  if (f.countries.length !== 1 || compared) return settledBounds(all, shown, p);
  const dates = shown.map((t) => t.date).sort();
  return { from: dates[0]!, to: dates.at(-1)! };
};

const oneCategory = (f: Filters) => f.categories.length === 1 && !f.or.length;

const trends = (series: SeriesPoint[]) =>
  series.some((s) => s.totalOut > 0) &&
  new Set(series.map((s) => s.totalOut)).size > 1;

const sparse = (rows: Categorized[]) =>
  rows.length * 12 < withGaps(monthlySeries(rows)).length;

const timeline = (points: unknown[], rows: Categorized[]) =>
  points.length > 1 && !sparse(rows);

const minBarsOf = (f: Filters) =>
  keepsItemsOnly(f) ||
  f.accounts.length > 0 ||
  f.withReceipt ||
  groupsOf(f).every((g) => g.merchants.length > 0) ||
  (oneCategory(f) && !f.categories[0]!.includes("/"))
    ? 2
    : 1;

interface DashboardProps {
  txns: Categorized[];
  all: Categorized[];
  filters: Filters;
  onFilters: SetFilters;
  rules: RulesApi;
  period: Period;
  onPeriod: (period: string) => void;
  grain: Grain;
  offered: Grain[];
  onGrain: (grain: Grain) => void;
  onTransactions: () => void;
  balances: ReactNode;
}

export const Dashboard = ({
  txns,
  all,
  filters: picked,
  onFilters,
  rules,
  period: p,
  onPeriod,
  grain,
  offered,
  onGrain,
  onTransactions,
  balances,
}: DashboardProps) => {
  const filters = searchAsItem(all, picked);
  const names = mapRules(rules, "items");
  const kinds = mapRules(rules, "item-categories");
  const matching = (rows: Categorized[]) => {
    if (dropsItemsOnly(filters))
      return withoutItems(rows, txns, filters, names, kinds);
    const kept = rows.filter((t) => matchesFilters(t, filters));
    return keepsItemsOnly(filters)
      ? itemSpend(kept, filters, names, kinds)
      : kept;
  };
  const shown = matching(all);
  const { by, offered: groupsOffered, top, setGroup } = useChartGroup(shown);

  if (shown.length === 0)
    return <NoMatches elsewhere={matching(txns)} onPeriod={onPeriod} />;

  if (shown.every((t) => t.excluded))
    return <NothingCounted rows={shown} onTransactions={onTransactions} />;

  const previous = p.prev
    ? matching(txns.filter((t) => inRange(t, p.prev!.from, p.prev!.to)))
    : [];
  const vs = previous.length > 0 ? p.prev : null;

  const stats = monthStats(p.label, shown, vs ? previous : undefined);
  const prev = monthStats("previous", previous);

  const { from, to } = chartBounds(shown, all, filters, p, vs !== null);

  const months = byMonth(shown);
  const yearly = timeline(months, shown)
    ? yearStats(p.label, months, from, to)
    : null;

  const running = grain === "running";
  const bucket: Bucket = grain === "month" ? "month" : "day";

  const person = onePerson(filters, shown);
  const build = (rows: Categorized[], a: string, b: string) => {
    const g = grossRows(person, rows);
    const raw = (bucket === "day" ? dailySeries : monthlySeries)(g, a, b);
    return running ? cumulative(raw) : raw;
  };

  const series = build(shown, from, to);
  const compare = vs ? alignTo(series, build(previous, vs.from, vs.to), p) : [];

  const single = oneCategory(filters);

  const anyIncome = series.some((s) => s.totalIn > 0);
  const anySpend = series.some((s) => s.totalOut !== 0);

  const groups = top.map((g) => ({
    name: g.name,
    series: build(g.txns, from, to),
  }));

  const marks =
    by === "total"
      ? {
          income: anyIncome,
          spend: anySpend,
          band: running || bucket === "month",
          trend: !running && trends(series),
          compare,
        }
      : { income: false, spend: false, band: false, trend: false, compare: [] };

  const byItem = keepsItemsOnly(filters);
  const items = (
    <Items
      rows={all}
      filters={filters}
      rules={rules}
      onFilters={onFilters}
      grid={CARD_GRID}
      className="my-10"
    />
  );

  return (
    <>
      <Totals
        {...personView(person, { stats, prev, yearly })}
        vsLabel={vs?.label}
        info={
          <ExcludedInfo
            excluded={totals(all).excluded}
            shown={filters.showExcluded}
          />
        }
      />

      {timeline(series, shown) && (
        <div className="mb-8">
          <Panel
            title={`${chartSubject(by, anyIncome, anySpend)}${GRAIN_SUFFIX[grain]}`}
            icon={MonthlyIcon}
            action={
              <div className="flex flex-wrap justify-end gap-2">
                <ChoiceToggle
                  value={by}
                  offered={groupsOffered}
                  labels={GROUP_LABEL}
                  name="Group the chart by"
                  onChange={setGroup}
                />
                <ChoiceToggle
                  value={grain}
                  offered={offered}
                  labels={GRAIN_LABEL}
                  name="Chart grain"
                  onChange={onGrain}
                />
              </div>
            }
          >
            <SpendLines
              series={series}
              bucket={bucket}
              {...marks}
              compareLabel={vs?.label}
              groups={groups}
            />
          </Panel>
        </div>
      )}

      {balances}

      {byItem && items}

      <Breakdowns
        stats={stats}
        groups={subscriptionGroupsIn(p, shown)}
        onFilters={onFilters}
        single={single}
        grid={p.kind === "all" ? CARD_GRID_3 : CARD_GRID}
        vsLabel={vs?.label}
        minBars={minBarsOf(filters)}
      />

      {!byItem && items}
    </>
  );
};
