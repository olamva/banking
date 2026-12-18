import { createContext, useContext } from "react";
import type { Cadence, Recurring } from "../../core/recurring.ts";
import { fmtNOK, fmtShortDate } from "./format.ts";
import { Badge } from "./ui/badge.tsx";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar.tsx";
import { Button } from "./ui/button.tsx";
import { cn } from "./ui/utils.ts";

export const CADENCE_LABEL: Record<Cadence, string> = {
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  monthly: "Monthly",
  bimonthly: "Every 2 months",
  quarterly: "Every 3 months",
  halfyearly: "Every 6 months",
  yearly: "Yearly",
  seasonal: "Some months each year",
  irregular: "Irregular",
};

const MONTH = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  timeZone: "UTC",
});
const monthName = (date: string) => MONTH.format(new Date(`${date}T00:00:00Z`));
const LIST = new Intl.ListFormat("en-GB");

export const cadenceText = (item: Recurring) =>
  item.cadence === "seasonal"
    ? `Every ${LIST.format(item.anchors.map(monthName))}`
    : CADENCE_LABEL[item.cadence];

export const sum = (list: { amount: number }[]) =>
  list.reduce((s, x) => s + x.amount, 0);

export const daysUntil = (date: string, today: string) =>
  Math.round((Date.parse(date) - Date.parse(today)) / 864e5);

export const whenText = (date: string, today: string) => {
  const n = daysUntil(date, today);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n < 0) return `${-n} ${n === -1 ? "day" : "days"} ago`;
  return `in ${n} days`;
};

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
export const nearDate = (date: string, today: string) =>
  Math.abs(daysUntil(date, today)) > 180
    ? fmtShortDate(date)
    : DAY_MONTH.format(new Date(`${date}T00:00:00Z`));

export const approx = (item: Recurring) =>
  `${item.variable ? "≈ " : ""}${fmtNOK(item.amount)}`;

export const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1);

const CHANGE_DAYS = 90;
export const recentChange = (item: Recurring, today: string) =>
  item.active &&
  item.change &&
  daysUntil(item.change.date, today) >= -CHANGE_DAYS
    ? item.change
    : null;

const SideCost = ({ item, today }: { item: Recurring; today: string }) => {
  const change = recentChange(item, today);
  if (!item.active) return <>{fmtNOK(item.paid)} total</>;
  if (change)
    return (
      <span className={change.to > change.from ? "text-bad" : "text-good"}>
        was {fmtNOK(change.from)}
      </span>
    );
  if (item.cadence === "yearly") return <>{fmtNOK(item.monthly)} per month</>;
  return <>{fmtNOK(item.monthly * 12)} per year</>;
};

export const NOT_POSTED = "Not posted";

export const metaText = (item: Recurring, today: string) => {
  const cadence = cadenceText(item);
  if (!item.active || !item.next)
    return `${cadence}, last ${fmtShortDate(item.last)}`;
  return item.late
    ? `${cadence}, due ${nearDate(item.next, today)}, not posted`
    : `${cadence}, next ${nearDate(item.next, today)}`;
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w) && !/^ASA?$/.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || name.slice(0, 1).toUpperCase();

const hueOf = (name: string) =>
  [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

export const LogoSites = createContext<Record<string, string>>({});

export const Logo = ({
  name,
  className,
}: {
  name: string;
  className?: string;
}) => {
  const site = useContext(LogoSites)[name];
  return (
    <Avatar
      aria-hidden
      className={cn("size-9", site && "ring-1 ring-border", className)}
    >
      {site && (
        <AvatarImage
          src={`/api/logo?name=${encodeURIComponent(name)}`}
          className="bg-white object-cover"
        />
      )}
      <AvatarFallback
        className="text-xs font-semibold text-white"
        style={{ background: `oklch(0.58 0.12 ${hueOf(name)})` }}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
};

export const ItemBadges = ({ item }: { item: Recurring }) =>
  item.active && item.fresh && <Badge variant="secondary">New</Badge>;

export const ROW =
  "-mx-2 h-auto w-[calc(100%+1rem)] justify-start gap-3 rounded-md px-2 py-2.5 text-left font-normal whitespace-normal";

export interface RowProps {
  item: Recurring;
  today: string;
  onOpen: (item: Recurring) => void;
}

export const ItemRow = ({ item, today, onOpen }: RowProps) => (
  <li>
    <Button variant="ghost" onClick={() => onOpen(item)} className={ROW}>
      <Logo name={item.name} className={cn(!item.active && "opacity-50")} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="min-w-0 truncate font-medium">{item.name}</span>
          <ItemBadges item={item} />
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {metaText(item, today)}
        </span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className="block font-medium">{approx(item)}</span>
        <span className="block text-xs text-muted-foreground">
          <SideCost item={item} today={today} />
        </span>
      </span>
    </Button>
  </li>
);
