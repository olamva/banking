import { useMemo, useState } from "react";
import { budgetPlan, type Budget } from "../../core/budgets.ts";
import { plural } from "../../core/plural.ts";
import {
  matchesFilters,
  todayOslo,
  type Filters,
  type Period,
} from "../../core/select.ts";
import { eachDay, monthStats } from "../../core/stats.ts";
import type { Categorized } from "../../core/types.ts";
import { Empty, Section, StatTile } from "./Cards.tsx";
import { mapRules, type RulesApi } from "./data.ts";
import { categoryLabel, fmtNOK } from "./format.ts";
import { Button } from "./ui/button.tsx";
import { Input } from "./ui/input.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";
import { cn } from "./ui/utils.ts";

const MONTH_DAYS = 365.25 / 12;

const NO_BUDGET: Omit<Budget, "category"> = {
  median: 0,
  suggested: 0,
  target: 0,
  set: false,
  fixed: false,
};

const spanOf = (p: Period, rows: Categorized[], today: string) => {
  const dates = rows.map((t) => t.date).sort();
  const from = p.from ?? dates[0] ?? today;
  const end = p.to && p.to < today ? p.to : today;
  const days = eachDay(from, end).length;
  const total = p.to ? eachDay(from, p.to).length : days;
  return {
    months: p.kind === "month" ? 1 : Math.max(days / MONTH_DAYS, 1),
    elapsed: total > 0 ? Math.min(days / total, 1) : 1,
  };
};

interface TargetProps {
  budget: Budget;
  months: number;
  onSave: (amount: number) => void;
  onReset: () => void;
}

const Target = ({ budget, months, onSave, onReset }: TargetProps) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const amount = Number(draft.replace(/\s/g, "").replace(",", "."));
  const valid = draft.trim() !== "" && Number.isFinite(amount) && amount >= 0;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setDraft(String(budget.target));
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="ghost" size="xs" className="-mr-2 tabular-nums">
          {fmtNOK(budget.target * months)}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64">
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            onSave(Math.round(amount));
            setOpen(false);
          }}
        >
          <label className="grid gap-1.5 text-xs text-muted-foreground">
            Target per month for {categoryLabel(budget.category)}
            <Input
              autoFocus
              inputMode="numeric"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Suggested {fmtNOK(budget.suggested)}. Your usual month is{" "}
            {fmtNOK(budget.median)}.
          </p>
          <div className="flex justify-end gap-2">
            {budget.set && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onReset();
                  setOpen(false);
                }}
              >
                Use suggestion
              </Button>
            )}
            <Button type="submit" size="sm" disabled={!valid}>
              Save
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
};

interface RowProps extends Omit<TargetProps, "budget"> {
  budget: Budget;
  spent: number;
  elapsed: number;
}

const Row = ({ budget, spent, elapsed, months, onSave, onReset }: RowProps) => {
  const target = budget.target * months;
  const share = target > 0 ? spent / target : spent > 0 ? 1 : 0;
  const over = spent > target;
  return (
    <li className="grid gap-1.5 py-2.5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="min-w-0 truncate">
          {categoryLabel(budget.category)}
          {budget.set && (
            <span className="ml-2 text-xs text-muted-foreground">Set</span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-muted-foreground tabular-nums">
          <span className={cn(over ? "text-bad" : "text-foreground")}>
            {fmtNOK(spent)}
          </span>
          of
          <Target
            budget={budget}
            months={months}
            onSave={onSave}
            onReset={onReset}
          />
        </span>
      </div>
      <div className="relative h-1.5 rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full",
            over ? "bg-bad" : "bg-foreground/70",
          )}
          style={{ width: `${Math.min(share, 1) * 100}%` }}
        />
        {elapsed < 1 && (
          <div
            aria-hidden
            className="absolute -top-0.5 h-2.5 w-px bg-muted-foreground"
            style={{ left: `${elapsed * 100}%` }}
          />
        )}
      </div>
    </li>
  );
};

interface BudgetsProps {
  txns: Categorized[];
  rows: Categorized[];
  period: Period;
  filters: Filters;
  rules: RulesApi;
}

export const Budgets = ({
  txns,
  rows,
  period: p,
  filters,
  rules,
}: BudgetsProps) => {
  const set = mapRules(rules, "budgets");
  const today = todayOslo();
  const plan = useMemo(
    () => budgetPlan(txns, set, today.slice(0, 7)),
    [txns, set, today],
  );
  const shown = rows.filter((t) => matchesFilters(t, filters));
  const actual = new Map(
    monthStats(p.label, shown).categories.map((c) => [c.category, c.total]),
  );
  if (plan.months.length === 0)
    return <Empty>Budgets need one full month of transactions.</Empty>;

  const { months, elapsed } = spanOf(p, rows, today);
  const spentOf = (b: Budget) => actual.get(b.category) ?? 0;
  const known = new Set(plan.budgets.map((b) => b.category));
  const budgets = [
    ...plan.budgets,
    ...[...actual]
      .filter(([category, total]) => total > 0 && !known.has(category))
      .map(([category]) => ({ ...NO_BUDGET, category })),
  ];
  const planned = budgets.reduce((n, b) => n + b.target, 0) * months;
  const spent = budgets.reduce((n, b) => n + spentOf(b), 0);
  const row = (b: Budget) => (
    <Row
      key={b.category}
      budget={b}
      spent={spentOf(b)}
      elapsed={elapsed}
      months={months}
      onSave={(amount) => rules.save("budgets", b.category, String(amount))}
      onReset={() => rules.remove("budgets", b.category)}
    />
  );
  const groups = [
    {
      title: "Flexible",
      description: "Scaled down when your usual spending passes your income.",
      list: budgets.filter((b) => !b.fixed),
    },
    {
      title: "Fixed",
      description:
        "Mostly bills and subscriptions. These follow your usual month.",
      list: budgets.filter((b) => b.fixed),
    },
  ];

  return (
    <>
      <Section
        title="Summary"
        info={`Each suggestion is the median month of the category over the last ${plural(plan.months.length, "full month")}. When the flexible suggestions together pass your average income, they shrink by the same share. Set a target to replace the suggestion. The tick on each bar marks how much of the period has passed.`}
      >
        <div className="grid grid-cols-2 gap-x-10 gap-y-5 sm:grid-cols-4">
          <StatTile label="Planned" value={fmtNOK(planned)} />
          <StatTile label="Spent" value={fmtNOK(spent)} />
          <StatTile label="Left" value={fmtNOK(planned - spent)} />
          <StatTile
            label="Average income"
            value={fmtNOK(plan.income * months)}
            sub={`over ${plural(plan.months.length, "month")}`}
          />
        </div>
      </Section>
      {groups.map(
        (g) =>
          g.list.length > 0 && (
            <Section key={g.title} title={g.title} description={g.description}>
              <ul className="divide-y">{g.list.map(row)}</ul>
            </Section>
          ),
      )}
    </>
  );
};
