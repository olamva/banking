import type { ReactNode } from "react";
import type { monthStats, yearStats } from "../../core/stats.ts";
import { StatTile, deltaInfo } from "./Cards.tsx";
import { fmtNOK, perMonth } from "./format.ts";
import type { Labels } from "./person.ts";

export type Stats = ReturnType<typeof monthStats>;

interface TotalsProps extends Labels {
  stats: Stats;
  prev: Stats;
  yearly: ReturnType<typeof yearStats> | null;
  vsLabel?: string;
  info?: ReactNode;
}

// Spent and Income each hide when that side of the period is empty. Net needs
// both sides, or it only repeats the one tile above it.
const TILES = [
  ["totalOut", "Spent", false],
  ["totalIn", "Income", true],
  ["net", "Net", true],
] as const;

const tileSub = (
  key: (typeof TILES)[number][0],
  stats: Stats,
  yearly: TotalsProps["yearly"],
) =>
  [
    key === "totalOut" && stats.refunded > 0
      ? `after ${fmtNOK(stats.refunded)} refunded`
      : "",
    yearly ? perMonth(yearly.averageMonth[key]) : "",
  ]
    .filter(Boolean)
    .join(" · ") || undefined;

export const Totals = ({
  stats,
  prev,
  yearly,
  vsLabel,
  info,
  names,
}: TotalsProps) => (
  <div className="mb-8 grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-x-10 gap-y-5 max-sm:grid-cols-2 max-sm:[&>*:last-child:nth-child(odd)]:col-span-full">
    {TILES.map(([key, label, goodIfUp]) =>
      (
        key === "net"
          ? stats.totalIn > 0 && stats.totalOut !== 0
          : stats[key] !== 0
      )
        ? [
            <StatTile
              key={key}
              label={names?.[key] ?? label}
              value={fmtNOK(stats[key])}
              sub={tileSub(key, stats, yearly)}
              info={key === "totalOut" && info}
              vs={vsLabel}
              delta={
                vsLabel ? deltaInfo(stats[key], prev[key], goodIfUp) : undefined
              }
            />,
          ]
        : [],
    )}
  </div>
);
