import { useState, type ReactNode } from "react";
import { type CategoryDelta } from "../../core/stats.ts";
import { Caret, Empty } from "./Cards.tsx";
import { fmtNOK, toggled, useWidth } from "./format.ts";
import { ExpandIcon, Icon } from "./icons.ts";
import { Button } from "./ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./ui/collapsible.tsx";
import { cn } from "./ui/utils.ts";

interface TipState {
  x: number;
  y: number;
  content: ReactNode;
}

export const useTooltip = () => {
  const [tip, setTip] = useState<TipState | null>(null);

  const show = (e: React.PointerEvent, content: ReactNode) =>
    setTip({ x: e.clientX, y: e.clientY, content });
  const hide = () => setTip(null);

  const bind = (content: ReactNode) => ({
    onPointerMove: (e: React.PointerEvent) => show(e, content),
    onPointerLeave: hide,
  });

  const node = tip ? (
    <div
      className="pointer-events-none fixed z-50 max-w-72 rounded-lg bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10"
      style={{
        left: Math.min(tip.x + 14, window.innerWidth - 300),
        top: Math.min(tip.y + 14, window.innerHeight - 100),
      }}
    >
      {tip.content}
    </div>
  ) : null;

  return { bind, show, hide, node };
};

// SVG has no text-overflow. A character in 11px system-ui is about 5.6px wide.
const ellipsis = (s: string, px: number) => {
  const max = Math.max(Math.floor(px / 5.6), 3);
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
};

export interface BarItem {
  label: string;
  total: number;
  count?: number;
  key?: string;
  subs?: BarItem[];
}

const TONE = {
  spend: ["bg-spend", "bg-spend/55"],
  income: ["bg-income", "bg-income/55"],
} as const;

interface HorizontalBarsProps {
  items: BarItem[];
  onPick?: (key: string, meta: boolean) => void;
  onPickSub?: (key: string, meta: boolean) => void;
  tone?: keyof typeof TONE;
  max?: number;
}

export const HorizontalBars = ({
  items,
  onPick,
  onPickSub,
  tone = "spend",
  max = 10,
}: HorizontalBarsProps) => {
  const { bind, node } = useTooltip();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const maxVal = Math.max(...items.map((i) => i.total), 1);

  if (items.length === 0) return <Empty>Nothing in this range.</Empty>;

  const visible = showAll ? items : items.slice(0, max);
  const hidden = items.length - visible.length;

  const toggle = (key: string) => setOpen((prev) => toggled(prev, key));

  const bar = (
    item: BarItem,
    depth: number,
    pick?: (key: string, meta: boolean) => void,
  ) => {
    const id = item.key ?? item.label;
    const row = (
      <>
        <span
          className="shrink-0 truncate text-left text-muted-foreground"
          style={{ width: `min(${132 - depth * 12}px, 36%)` }}
        >
          {item.label}
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="flex h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
            <span
              className={`h-full min-w-0.5 rounded-full ${TONE[tone][depth ? 1 : 0]}`}
              style={{ width: `${(Math.max(item.total, 0) / maxVal) * 100}%` }}
            />
          </span>
          {item.count ? (
            <span className="w-8 shrink-0 text-right text-muted-foreground tabular-nums">
              {item.count}×
            </span>
          ) : null}
          <span
            className={cn(
              "w-20 shrink-0 text-right font-medium tabular-nums",
              item.total < 0 && "text-income",
            )}
          >
            {fmtNOK(item.total)}
          </span>
        </span>
      </>
    );
    const tip = bind(
      <>
        <div className="text-muted-foreground">{item.label}</div>
        <div className="font-semibold">
          {fmtNOK(item.total)}
          {item.count ? ` · ${item.count} txns` : ""}
        </div>
      </>,
    );
    const shared =
      "flex h-7 min-w-0 flex-1 items-center gap-3 rounded-md px-1.5 text-xs";
    return pick ? (
      <Button
        type="button"
        variant="ghost"
        onClick={(e) => pick(id, e.metaKey)}
        className={`${shared} justify-start font-normal whitespace-normal hover:bg-muted/70`}
        {...tip}
      >
        {row}
      </Button>
    ) : (
      <div className={shared} {...tip}>
        {row}
      </div>
    );
  };

  return (
    <>
      <div className="-mx-1.5 flex flex-col">
        {visible.map((item) => {
          const id = item.key ?? item.label;
          const subs = item.subs && item.subs.length > 1 ? item.subs : [];
          const expanded = open.has(id);
          return (
            <Collapsible
              key={id}
              open={expanded}
              onOpenChange={() => toggle(id)}
              className="flex flex-col"
            >
              <div className="flex items-center">
                {subs.length > 0 ? (
                  <CollapsibleTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`${expanded ? "Hide" : "Show"} ${item.label} breakdown`}
                      className="relative flex h-7 w-4 rounded-none p-0 text-muted-foreground before:absolute before:-inset-2 before:content-[''] hover:bg-transparent hover:text-foreground aria-expanded:bg-transparent"
                    >
                      <Caret open={expanded} />
                    </Button>
                  </CollapsibleTrigger>
                ) : (
                  <span className="w-4 shrink-0" />
                )}
                {bar(item, 0, onPick)}
              </div>
              <CollapsibleContent>
                {subs.map((sub) => (
                  <div key={sub.key ?? sub.label} className="flex items-center">
                    <span className="w-4 shrink-0" />
                    <span className="w-3 shrink-0" />
                    {bar(sub, 1, onPickSub)}
                  </div>
                ))}
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </div>
      {/* Gated on the whole list, not on what is still hidden: a filter can
          shrink the list under the cut while it is open, and `hidden > 0` would
          then leave a "Show less" that closes nothing. A list of nine keeps no
          button in either state. */}
      {items.length > max && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => setShowAll((s) => !s)}
          aria-expanded={showAll}
          className="mt-1 flex h-7 w-full gap-1 rounded-md text-xs font-normal text-muted-foreground hover:bg-muted/70 hover:text-foreground aria-expanded:bg-transparent aria-expanded:hover:bg-muted/70"
        >
          <Icon
            icon={ExpandIcon}
            size={12}
            className={`transition-transform ${showAll ? "-rotate-90" : "rotate-90"}`}
          />
          {showAll ? "Show less" : `Show ${hidden} more`}
        </Button>
      )}
      {node}
    </>
  );
};

interface DivergingBarsProps {
  deltas: CategoryDelta[];
  onPick?: (category: string, meta: boolean) => void;
}

export const DivergingBars = ({
  deltas: shown,
  onPick,
}: DivergingBarsProps) => {
  const [ref, width] = useWidth();
  const { bind, node } = useTooltip();

  const rowH = 26;
  const mid = width / 2;
  const halfW = Math.max(width / 2 - 90, 20);
  const height = shown.length * rowH + 8;
  const maxAbs = Math.max(...shown.map((d) => Math.abs(d.delta)), 1);

  return (
    <div ref={ref}>
      {shown.length === 0 ? (
        <Empty>No change worth drawing.</Empty>
      ) : (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          {/* Only the zero line. The gridlines that used to flank it were for
              comparing bars against each other, back when the bar was the sole
              encoding of its size — every bar now prints its own number at its
              end, which answers that better than counting rules. This one stays:
              it is the zero the chart diverges from, and without it nothing says
              which side of it a bar is on. */}
          <line
            x1={mid}
            x2={mid}
            y1={0}
            y2={height}
            className="stroke-border"
          />
          {shown.map((d, i) => {
            const y = i * rowH + 4;
            const w = Math.max((Math.abs(d.delta) / maxAbs) * halfW, 1);
            const positive = d.delta > 0;
            return (
              <g key={d.category}>
                <rect
                  x={positive ? mid : mid - w}
                  y={y + 4}
                  width={w}
                  height={14}
                  rx={3}
                  onClick={onPick && ((e) => onPick(d.category, e.metaKey))}
                  className={`hover:opacity-85 ${onPick ? "cursor-pointer" : "cursor-default"} ${positive ? "fill-spend" : "fill-income"}`}
                  {...bind(
                    <>
                      <div className="text-muted-foreground">{d.category}</div>
                      <div className="font-semibold">
                        {positive ? "+" : ""}
                        {fmtNOK(d.delta)}
                      </div>
                      <div className="text-muted-foreground">
                        was {fmtNOK(d.previous)}
                      </div>
                    </>,
                  )}
                />
                <text
                  x={positive ? mid - w - 8 : mid + w + 8}
                  y={y + 16}
                  textAnchor={positive ? "end" : "start"}
                  className="fill-muted-foreground text-[11px]"
                >
                  <title>{d.category}</title>
                  {ellipsis(
                    d.category,
                    (positive ? mid - w : width - mid - w) - 8,
                  )}
                </text>
                {/* The exact number at the bar's own end — the gridlines are for comparing, this is for reading. */}
                <text
                  x={positive ? mid + w + 6 : mid - w - 6}
                  y={y + 16}
                  textAnchor={positive ? "start" : "end"}
                  className="fill-foreground text-[11px] font-medium tabular-nums"
                >
                  {positive ? "+" : ""}
                  {fmtNOK(d.delta)}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {node}
    </div>
  );
};
