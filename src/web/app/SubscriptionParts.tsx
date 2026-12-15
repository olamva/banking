import type { Cadence, Recurring } from "../../core/recurring.ts";
import { categoryColor, fmtNOK, fmtShortDate } from "./format.ts";
import { Badge } from "./ui/badge.tsx";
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

export const approx = (item: Recurring) =>
  `${item.variable ? "≈ " : ""}${fmtNOK(item.amount)}`;

export const sideCost = (item: Recurring) =>
  item.cadence === "monthly"
    ? `${fmtNOK(item.monthly * 12)} / year`
    : `${fmtNOK(item.monthly)} / month`;

export const metaText = (item: Recurring, today: string) => {
  const cadence = cadenceText(item);
  if (!item.active)
    return `${cadence}, last charged ${fmtShortDate(item.last)}`;
  if (!item.next) return `${cadence}, last ${fmtShortDate(item.last)}`;
  return item.next < today
    ? `${cadence}, expected ${fmtShortDate(item.next)}`
    : `${cadence}, ${whenText(item.next, today)}`;
};

export const DateChip = ({ date, late }: { date: string; late: boolean }) => (
  <span
    className={cn(
      "flex w-10 shrink-0 flex-col items-center rounded-md border py-0.5 leading-tight",
      late && "border-bad/40 text-bad",
    )}
  >
    <span className="text-[10px] uppercase opacity-70">{monthName(date)}</span>
    <span className="text-sm font-semibold tabular-nums">
      {Number(date.slice(8))}
    </span>
  </span>
);

export const ItemBadges = ({ item }: { item: Recurring }) => (
  <>
    {item.active && item.fresh && <Badge variant="secondary">New</Badge>}
    {item.active && item.change && (
      <Badge
        variant="outline"
        className={item.change.to > item.change.from ? "text-bad" : "text-good"}
      >
        Price {item.change.to > item.change.from ? "up" : "down"}
      </Badge>
    )}
    {item.active && item.variable && <Badge variant="outline">Varies</Badge>}
    {item.late && (
      <Badge variant="outline" className="text-bad">
        Late
      </Badge>
    )}
  </>
);

export const Dot = ({ category }: { category: string }) => (
  <span
    aria-hidden
    className="size-2.5 shrink-0 rounded-full"
    style={{ background: categoryColor(category) }}
  />
);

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
      {item.active && item.next ? (
        <DateChip date={item.next} late={item.late} />
      ) : (
        <span className="flex w-10 shrink-0 justify-center">
          <Dot category={item.category} />
        </span>
      )}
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
          {item.active ? sideCost(item) : `${fmtNOK(item.paid)} in all`}
        </span>
      </span>
    </Button>
  </li>
);
