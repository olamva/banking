import { fmtNOK } from "./format.ts";

interface YTicksProps {
  ticks: number[];
  y: (v: number) => number;
  left: number;
  right: number;
  below: boolean;
}

export const YTicks = ({ ticks, y, left, right, below }: YTicksProps) =>
  ticks.map((v) => {
    const gy = y(v);
    return (
      <g key={v}>
        {/* Zero is a gridline like any other until the axis runs below
            it, and then it is the line the trend is read against. */}
        <line
          x1={left}
          x2={right}
          y1={gy}
          y2={gy}
          className={
            v === 0 && below ? "stroke-foreground/20" : "stroke-border"
          }
        />
        <text
          x={left - 8}
          y={gy + 3}
          textAnchor="end"
          className="fill-muted-foreground text-[11px]"
        >
          {fmtNOK(v).replace(" kr", "")}
        </text>
      </g>
    );
  });

interface XAxisProps {
  labels: { i: number; text: string }[];
  years: { y: string; x: number }[];
  x: (i: number) => number;
  near: number | null;
  left: number;
  right: number;
  top: number;
  bottom: number;
  height: number;
}

export const XAxis = ({
  labels,
  years,
  x,
  near,
  left,
  right,
  top,
  bottom,
  height,
}: XAxisProps) => (
  <>
    {labels.map(({ i, text }) => (
      <text
        key={i}
        x={x(i)}
        y={bottom + 18}
        textAnchor="middle"
        className={
          near === i
            ? "fill-foreground text-[11px] font-semibold"
            : "fill-muted-foreground text-[11px]"
        }
      >
        {text}
      </text>
    ))}
    {years.map(({ y, x }) => (
      <text
        key={y}
        x={x}
        y={height - 5}
        textAnchor="middle"
        className="fill-muted-foreground text-[11px] font-semibold"
      >
        {y}
      </text>
    ))}
    <line
      x1={left}
      x2={left}
      y1={top}
      y2={bottom}
      className="stroke-foreground/20"
    />
    <line
      x1={left}
      x2={right}
      y1={bottom}
      y2={bottom}
      className="stroke-foreground/20"
    />
  </>
);
