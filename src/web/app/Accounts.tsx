import { useMemo, useState } from "react";
import { ledgers, type Balance, type Ledger } from "../../core/balances.ts";
import { shiftDay, type Period } from "../../core/select.ts";
import { eachDay, monthsBetween } from "../../core/stats.ts";
import type { Categorized } from "../../core/types.ts";
import type { Bucket } from "./axis.ts";
import { Empty, Panel, Section, StatTile, deltaInfo } from "./Cards.tsx";
import { ChoiceToggle } from "./ChoiceToggle.tsx";
import { DataTable, type Column } from "./DataTable.tsx";
import { fmtNOK, fmtShortDate } from "./format.ts";
import { MonthlyIcon } from "./icons.ts";
import { SpendLines } from "./SpendLines.tsx";

const DAY_LIMIT = 92;

const pointsOf = (from: string, to: string) => {
  const days = eachDay(from, to);
  return days.length <= DAY_LIMIT
    ? { bucket: "day" as Bucket, points: days.map((d) => ({ at: d, date: d })) }
    : {
        bucket: "month" as Bucket,
        points: monthsBetween(from, to).map((m) => ({
          at: m,
          date: `${m}-31` < to ? `${m}-31` : to,
        })),
      };
};

const totalAt = (books: Ledger[], date: string) =>
  books.reduce((sum, b) => sum + Math.round((b.at(date) ?? 0) * 100), 0) / 100;

type Chart = "total" | "accounts";
const CHART_LABEL: Record<Chart, string> = {
  total: "Total",
  accounts: "Accounts",
};

const COLUMNS: Column[] = [
  { label: "Account", phone: "title" },
  { label: "Start", num: true, phone: "labeled" },
  { label: "In", num: true, phone: "labeled" },
  { label: "Out", num: true, phone: "labeled" },
  { label: "End", num: true, phone: "end" },
  { label: "Change", num: true, phone: "labeled" },
];

const signed = (n: number) => `${n > 0 ? "+" : ""}${fmtNOK(n)}`;

interface AccountsProps {
  txns: Categorized[];
  anchors: Balance[];
  period: Period;
  onAccount: (account: string) => void;
}

export const Accounts = ({
  txns,
  anchors,
  period: p,
  onAccount,
}: AccountsProps) => {
  const books = useMemo(() => ledgers(txns, anchors), [txns, anchors]);
  const [chart, setChart] = useState<Chart>("total");
  if (!anchors.length)
    return <Empty>No balances yet. Refresh to fetch them.</Empty>;

  const dates = [...txns.map((t) => t.date), ...anchors.map((a) => a.date)];
  const first = dates.reduce((a, b) => (b < a ? b : a));
  const latest = dates.reduce((a, b) => (b > a ? b : a));
  const from = p.from && p.from > first ? p.from : first;
  const to = p.to && p.to < latest ? p.to : latest;
  if (from > to) return <Empty>No balances in this period.</Empty>;

  const flows = Map.groupBy(
    txns.filter((t) => !t.isPending && t.date >= from && t.date <= to),
    (t) => t.accountKey,
  );
  const rows = books.flatMap((b) => {
    const end = b.at(to);
    if (end === null || (end === 0 && !flows.has(b.key))) return [];
    const cents = (flows.get(b.key) ?? []).map((t) =>
      Math.round(t.amount * 100),
    );
    const moneyIn = cents.filter((c) => c > 0).reduce((n, c) => n + c, 0);
    const moneyOut = cents.filter((c) => c < 0).reduce((n, c) => n + c, 0);
    const start = Math.round(end * 100) - moneyIn - moneyOut;
    return [
      {
        name: b.name,
        start: start / 100,
        in: moneyIn / 100,
        out: moneyOut / 100,
        end,
      },
    ];
  });

  const days = eachDay(from, to).map((d) => ({ d, total: totalAt(books, d) }));
  const low = days.reduce((a, b) => (b.total < a.total ? b : a));
  const high = days.reduce((a, b) => (b.total > a.total ? b : a));
  const end = totalAt(books, to);
  const start = rows.reduce((n, r) => n + Math.round(r.start * 100), 0) / 100;

  const { bucket, points } = pointsOf(from, to);
  const flat = points.map((pt) => ({ at: pt.at, totalIn: 0, totalOut: 0 }));
  const groups =
    chart === "total"
      ? [
          {
            name: "Total",
            series: points.map((pt) => ({
              at: pt.at,
              totalIn: 0,
              totalOut: totalAt(books, pt.date),
            })),
          },
        ]
      : books
          .map((b) => ({
            name: b.name,
            series: points.map((pt) => ({
              at: pt.at,
              totalIn: 0,
              totalOut: b.at(pt.date) ?? 0,
            })),
          }))
          .filter((g) => g.series.some((pt) => pt.totalOut !== 0));

  return (
    <>
      <Section
        title="Summary"
        info="Each balance counts back from the last balance that Refresh fetched. A pending row does not count."
      >
        <div className="mb-8 grid grid-cols-2 gap-x-10 gap-y-5 sm:grid-cols-4">
          <StatTile
            label="Start"
            value={fmtNOK(start)}
            sub={`on ${fmtShortDate(shiftDay(from, -1))}`}
          />
          <StatTile
            label="End"
            value={fmtNOK(end)}
            sub={`on ${fmtShortDate(to)}`}
            delta={deltaInfo(end, start, true)}
            vs="start"
          />
          <StatTile
            label="Lowest"
            value={fmtNOK(low.total)}
            sub={`on ${fmtShortDate(low.d)}`}
          />
          <StatTile
            label="Highest"
            value={fmtNOK(high.total)}
            sub={`on ${fmtShortDate(high.d)}`}
          />
        </div>
        <Panel
          title={chart === "total" ? "Total balance" : "Balance by account"}
          icon={MonthlyIcon}
          action={
            <ChoiceToggle
              value={chart}
              offered={books.length > 1 ? ["total", "accounts"] : ["total"]}
              labels={CHART_LABEL}
              name="Chart lines"
              onChange={setChart}
            />
          }
        >
          <SpendLines
            series={flat}
            bucket={bucket}
            income={false}
            spend={false}
            band={false}
            trend={false}
            groups={groups}
          />
        </Panel>
      </Section>

      <Section
        title="In and out"
        description="Internal transfers count. Select an account to see its transactions."
      >
        <DataTable
          scroll
          columns={COLUMNS}
          rows={rows.map((r) => [
            r.name,
            fmtNOK(r.start),
            fmtNOK(r.in),
            fmtNOK(r.out),
            fmtNOK(r.end),
            signed(r.end - r.start),
          ])}
          onRow={(index) => onAccount(rows[index]!.name)}
        />
      </Section>
    </>
  );
};
