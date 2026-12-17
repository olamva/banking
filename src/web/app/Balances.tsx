import { useMemo, useState } from "react";
import { ledgers, type Balance } from "../../core/balances.ts";
import type { Period } from "../../core/select.ts";
import { eachDay, monthsBetween } from "../../core/stats.ts";
import type { Categorized } from "../../core/types.ts";
import type { Bucket } from "./axis.ts";
import { Empty, Panel } from "./Cards.tsx";
import { fmtDate, fmtNOKExact } from "./format.ts";
import { AccountIcon } from "./icons.ts";
import { SpendLines } from "./SpendLines.tsx";
import { Input } from "./ui/input.tsx";

const DAY_LIMIT = 92;

const pointsOf = (from: string, to: string) => {
  const days = eachDay(from, to);
  return days.length <= DAY_LIMIT
    ? { bucket: "day" as Bucket, points: days.map((d) => ({ at: d, date: d })) }
    : {
        bucket: "month" as Bucket,
        points: monthsBetween(from, to).map((m) => ({
          at: m,
          date: `${m}-31`,
        })),
      };
};

interface BalancesProps {
  txns: Categorized[];
  anchors: Balance[];
  period: Period;
}

export const Balances = ({ txns, anchors, period: p }: BalancesProps) => {
  const books = useMemo(() => ledgers(txns, anchors), [txns, anchors]);
  const [picked, setPicked] = useState<string | null>(null);
  if (!anchors.length)
    return <Empty>No balances yet. Refresh to fetch them.</Empty>;

  const dates = [...txns.map((t) => t.date), ...anchors.map((a) => a.date)];
  const first = dates.reduce((a, b) => (b < a ? b : a));
  const latest = dates.reduce((a, b) => (b > a ? b : a));
  const from = p.from && p.from > first ? p.from : first;
  const to = p.to && p.to < latest ? p.to : latest;
  const at = picked ?? to;

  const { bucket, points } = pointsOf(from, to);
  const groups = books
    .map((b) => ({
      name: b.name,
      series: points.map((pt) => ({
        at: pt.at,
        totalIn: 0,
        totalOut: b.at(pt.date) ?? 0,
      })),
    }))
    .filter((g) => g.series.some((pt) => pt.totalOut !== 0));

  const held = books.flatMap((b) => {
    const balance = b.at(at);
    return balance ? [{ name: b.name, balance }] : [];
  });
  const total = held.reduce((sum, b) => sum + Math.round(b.balance * 100), 0);

  return (
    <Panel
      title="Accounts"
      icon={AccountIcon}
      className="mb-8"
      action={
        <Input
          type="date"
          aria-label="Balance date"
          value={at}
          min={first}
          max={latest}
          onChange={(e) => setPicked(e.target.value || null)}
          className="w-auto"
        />
      }
    >
      <div className="grid gap-6 md:grid-cols-[minmax(220px,1fr)_3fr]">
        <div className="text-sm tabular-nums">
          <p className="mb-2 text-xs text-muted-foreground">
            At the end of {fmtDate(at)}
          </p>
          {held.length === 0 ? (
            <p className="text-muted-foreground">No money in any account.</p>
          ) : (
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
              {held.map((b) => (
                <div key={b.name} className="contents">
                  <dt className="truncate text-muted-foreground">{b.name}</dt>
                  <dd className="text-right">{fmtNOKExact(b.balance)}</dd>
                </div>
              ))}
              <div className="col-span-2 flex justify-between gap-4 border-t pt-1.5 font-medium">
                <dt>Total</dt>
                <dd>{fmtNOKExact(total / 100)}</dd>
              </div>
            </dl>
          )}
        </div>
        <SpendLines
          series={points.map((pt) => ({ at: pt.at, totalIn: 0, totalOut: 0 }))}
          bucket={bucket}
          income={false}
          spend={false}
          band={false}
          trend={false}
          groups={groups}
        />
      </div>
    </Panel>
  );
};
