import type { SeriesPoint } from "../../core/stats.ts";
import { fmtNOK, pointLabel } from "./format.ts";
import { GroupTipRows, type GroupLine } from "./GroupLines.tsx";

interface SpendTipProps {
  at: number;
  p: SeriesPoint;
  was: SeriesPoint | null;
  spend: boolean;
  income: boolean;
  lines: GroupLine[];
}

export const SpendTip = ({
  at,
  p,
  was,
  spend,
  income,
  lines,
}: SpendTipProps) => (
  <div
    className={`grid gap-x-3 tabular-nums ${was ? "grid-cols-[auto_1fr_1fr]" : "grid-cols-[auto_1fr]"}`}
  >
    {/* The corner names the point, so no title line repeats the first
        column. Its year comes from the columns, or from here where there
        are none. */}
    <span className="font-semibold">
      {was ? pointLabel(p.at) : `${pointLabel(p.at)} ${p.at.slice(0, 4)}`}
    </span>
    {was ? (
      <>
        <span className="text-right text-muted-foreground">
          {p.at.slice(0, 4)}
        </span>
        <span className="text-right text-muted-foreground">
          {was.at.slice(0, 4)}
        </span>
      </>
    ) : (
      <span />
    )}
    {spend && (
      <>
        <span className="text-muted-foreground">Spent</span>
        <span className="text-right">{fmtNOK(p.totalOut)}</span>
        {was && (
          <span className="text-right text-muted-foreground">
            {fmtNOK(was.totalOut)}
          </span>
        )}
      </>
    )}
    {income && (
      <>
        <span className="text-muted-foreground">Income</span>
        <span className="text-right">{fmtNOK(p.totalIn)}</span>
        {was && (
          <span className="text-right text-muted-foreground">
            {fmtNOK(was.totalIn)}
          </span>
        )}
      </>
    )}
    <GroupTipRows lines={lines} at={at} />
  </div>
);
