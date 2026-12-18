import type { ReactNode } from "react";
import { plural } from "../../core/plural.ts";
import type { Categorized } from "../../core/types.ts";
import { fmtMonth, fmtNOK, fmtPct } from "./format.ts";
import {
  DownIcon,
  ExpandIcon,
  FlatIcon,
  Icon,
  InfoIcon,
  LoadingIcon,
  UpIcon,
  type IconSvgElement,
} from "./icons.ts";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";
import { cn } from "./ui/utils.ts";

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="py-10 text-center text-sm text-muted-foreground">
    {children}
  </div>
);

interface NoMatchesProps {
  elsewhere: Categorized[];
  onPeriod: (period: string) => void;
}

export const NoMatches = ({ elsewhere, onPeriod }: NoMatchesProps) => {
  const last = elsewhere
    .reduce((d, t) => (t.date > d ? t.date : d), "")
    .slice(0, 7);
  return last ? (
    <Empty>
      No transactions match the current filters in this period. They match{" "}
      {plural(elsewhere.length, "transaction")} in other periods.
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button variant="outline" size="sm" onClick={() => onPeriod(last)}>
          Go to {fmtMonth(last)}
        </Button>
        <Button variant="outline" size="sm" onClick={() => onPeriod("all")}>
          Show all time
        </Button>
      </div>
    </Empty>
  ) : (
    <Empty>No transactions match the current filters.</Empty>
  );
};

interface NoteProps {
  icon: IconSvgElement;
  className?: string;
  children: ReactNode;
}

export const Note = ({ icon, className = "", children }: NoteProps) => (
  <p
    className={cn(
      "flex items-start gap-1.5 text-xs text-muted-foreground",
      className,
    )}
  >
    <Icon icon={icon} size={13} className="mt-px shrink-0" />
    <span>{children}</span>
  </p>
);

interface InfoTipProps {
  label: string;
  className?: string;
  children: ReactNode;
}

export const InfoTip = ({ label, className, children }: InfoTipProps) => (
  <Popover>
    <PopoverTrigger asChild>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={label}
        className={cn("text-muted-foreground", className)}
      >
        <Icon icon={InfoIcon} size={14} />
      </Button>
    </PopoverTrigger>
    <PopoverContent
      align="start"
      collisionPadding={12}
      className="text-xs leading-relaxed font-normal text-muted-foreground"
    >
      {children}
    </PopoverContent>
  </Popover>
);

export const Caret = ({ open }: { open: boolean }) => (
  <Icon
    icon={ExpandIcon}
    size={12}
    className={cn("transition-transform", open && "rotate-90")}
  />
);

export const Loading = () => (
  <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
    <Icon icon={LoadingIcon} size={16} className="animate-spin" />
    Loading…
  </div>
);

interface PanelProps {
  title: ReactNode;
  icon?: IconSvgElement;
  description?: ReactNode;
  info?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

interface SectionProps {
  title: string;
  description?: ReactNode;
  info?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

export const Section = ({
  title,
  description,
  info,
  action,
  children,
}: SectionProps) => (
  <section
    id={`section-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
    data-section={title}
    className="mt-14 min-w-0 scroll-mt-20 first:mt-0"
  >
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 className="flex items-center gap-1 text-lg font-semibold tracking-tight">
          {title}
          {info && <InfoTip label={`About ${title}`}>{info}</InfoTip>}
        </h2>
        {description && (
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      {action}
    </div>
    {children}
  </section>
);

export const Panel = ({
  title,
  icon,
  description,
  info,
  action,
  className,
  children,
}: PanelProps) => (
  <section
    className={cn("flex min-w-0 flex-col gap-3 border-t pt-4", className)}
  >
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 className="flex min-h-6 items-center gap-2 text-sm font-medium">
          {icon && (
            <Icon
              icon={icon}
              size={16}
              className="shrink-0 text-muted-foreground"
            />
          )}
          {title}
          {info && <InfoTip label="More information">{info}</InfoTip>}
        </h2>
        {description && (
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      {action}
    </div>
    <div className="flex min-w-0 flex-1 flex-col">{children}</div>
  </section>
);

export interface Delta {
  raw: number;
  pct: number | null;
  good: boolean;
}

export const deltaInfo = (
  current: number,
  previous: number,
  goodIfUp: boolean,
): Delta => {
  const raw = Math.round((current - previous) * 100) / 100;
  const pct = previous > 0 && current >= 0 ? raw / previous : null;
  return { raw, pct, good: raw === 0 ? true : goodIfUp === raw > 0 };
};

const deltaTone = (delta: Delta) =>
  Math.abs(delta.raw) < 0.5
    ? "text-muted-foreground"
    : delta.good
      ? "text-good"
      : "text-bad";

const DeltaIcon = ({ delta }: { delta: Delta }) => (
  <Icon
    aria-hidden={false}
    role="img"
    aria-label={delta.raw > 0 ? "up" : delta.raw < 0 ? "down" : "unchanged"}
    icon={delta.raw > 0 ? UpIcon : delta.raw < 0 ? DownIcon : FlatIcon}
    size={13}
    className="shrink-0"
  />
);

interface StatTileProps {
  label: string;
  value: string;
  delta?: Delta;
  vs?: string;
  sub?: string;
  info?: ReactNode;
}

export const StatTile = ({
  label,
  value,
  delta,
  vs,
  sub,
  info,
}: StatTileProps) => (
  <div className="flex min-w-0 flex-col gap-1">
    <div className="flex min-h-5 items-center justify-between gap-2 text-xs text-muted-foreground">
      <span className="flex min-w-0 items-center gap-0.5">
        <span className="truncate">{label}</span>
        {info}
      </span>
      {delta?.pct != null && (
        <Badge variant="outline" className={cn("gap-0.5", deltaTone(delta))}>
          <DeltaIcon delta={delta} />
          {fmtPct(Math.abs(delta.pct))}
        </Badge>
      )}
    </div>
    <div className="min-w-0 text-xl leading-snug font-semibold tracking-tight break-words tabular-nums sm:text-[26px]">
      {value}
    </div>
    {(sub || delta) && (
      <div className="space-y-0.5 text-xs text-muted-foreground">
        {delta && (
          <div className={deltaTone(delta)}>
            {delta.raw > 0 ? "+" : delta.raw < 0 ? "−" : "±"}
            {fmtNOK(Math.abs(delta.raw))} vs {vs}
          </div>
        )}
        {sub && <div>{sub}</div>}
      </div>
    )}
  </div>
);

export const CARD_GRID =
  "grid grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] gap-x-10 gap-y-8 [&>*:last-child:nth-child(odd)]:col-span-full";
