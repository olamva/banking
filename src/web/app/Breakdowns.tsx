import { Fragment } from "react";
import { visibleDeltas, type SubscriptionGroup } from "../../core/stats.ts";
import { Panel } from "./Cards.tsx";
import { DivergingBars, HorizontalBars } from "./Charts.tsx";
import { categoryLabel, subcategoryLabel } from "./format.ts";
import {
  CategoryIcon,
  ChangesIcon,
  CounterpartyIcon,
  RefundIcon,
} from "./icons.ts";
import { pick, type SetFilters } from "./pick.ts";
import type { Stats } from "./Totals.tsx";
import { SubscriptionsCard } from "./Transactions.tsx";

const slugsByLabel = (slugs: string[]) =>
  new Map(slugs.map((s) => [categoryLabel(s), s]));

interface BreakdownsProps {
  stats: Stats;
  groups: SubscriptionGroup[];
  onFilters: SetFilters;
  single: boolean;
  grid: string;
  vsLabel?: string;
  minBars: number;
}

export const Breakdowns = ({
  stats,
  groups,
  onFilters,
  single,
  grid,
  vsLabel,
  minBars,
}: BreakdownsProps) => {
  const catBars = (
    categories: Stats["categories"],
    subcategories: Stats["subcategories"],
  ) =>
    categories.map((c) => {
      const subs = subcategories
        .filter((sub) => sub.category === c.category)
        .map((sub) => ({
          key: `${sub.category}/${sub.subcategory ?? ""}`,
          label: subcategoryLabel(sub.category, sub.subcategory),
          total: sub.total,
        }));
      const lone =
        subs.length === 1 && subs[0]!.key.split("/")[1] !== ""
          ? subs[0]!
          : null;
      return {
        key: lone?.key ?? c.category,
        label: lone?.label ?? categoryLabel(c.category),
        total: c.total,
        subs,
      };
    });
  const cpBars = (list: Stats["topCounterparties"]) =>
    list.map((c) => ({
      label: c.counterparty,
      total: c.total,
      count: c.count,
    }));
  const cats = catBars(stats.categories, stats.subcategories);
  const cps = cpBars(stats.topCounterparties);
  const inCats = catBars(stats.incomeCategories, stats.incomeSubcategories);
  const inCps = cpBars(stats.topIncomeCounterparties);
  const refunds = cpBars(stats.topRefundCounterparties);
  const deltas = visibleDeltas(stats.categoryDeltas).map((d) => ({
    ...d,
    category: categoryLabel(d.category),
  }));

  const slugOf = slugsByLabel([
    ...stats.categories.map((c) => c.category),
    ...stats.categoryDeltas.map((d) => d.category),
  ]);
  const onCategory = (slugOrLabel: string, meta: boolean) =>
    pick(onFilters, "categories")(slugOf.get(slugOrLabel) ?? slugOrLabel, meta);
  const onSubcategory = pick(onFilters, "categories");
  const onMerchant = pick(onFilters, "merchants");

  const sides = [
    { tone: "spend", side: "Spending", cats, cps },
    { tone: "income", side: "Income", cats: inCats, cps: inCps },
  ] as const;

  return (
    <>
      <div className={grid}>
        {sides.map(({ tone, side, cats, cps }) => (
          // A fragment adds no DOM child, so the grid still counts the cards.
          <Fragment key={tone}>
            {!single &&
              (cats.length >= minBars ||
                (cats[0]?.subs.length ?? 0) >= minBars) && (
                <Panel title={`${side} by category`} icon={CategoryIcon}>
                  <HorizontalBars
                    items={cats}
                    onPick={onCategory}
                    onPickSub={onSubcategory}
                    tone={tone}
                  />
                </Panel>
              )}

            {tone === "spend" && !single && deltas.length >= minBars && (
              <Panel title={`Biggest changes vs ${vsLabel}`} icon={ChangesIcon}>
                <DivergingBars deltas={deltas} onPick={onCategory} />
              </Panel>
            )}

            {cps.length >= minBars && (
              <Panel title={`${side} by merchant`} icon={CounterpartyIcon}>
                <HorizontalBars items={cps} onPick={onMerchant} tone={tone} />
              </Panel>
            )}

            {tone === "spend" && refunds.length >= minBars && (
              <Panel
                title="Refunds by merchant"
                icon={RefundIcon}
                description="Money back that lowers spending in its category."
              >
                <HorizontalBars
                  items={refunds}
                  onPick={onMerchant}
                  tone="income"
                />
              </Panel>
            )}
          </Fragment>
        ))}
      </div>

      {groups.length > 0 && (
        <div className="mt-8">
          <SubscriptionsCard
            groups={groups}
            onMerchant={onMerchant}
            onCategory={pick(onFilters, "categories")}
          />
        </div>
      )}
    </>
  );
};
