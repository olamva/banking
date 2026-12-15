import type { Cadence, Recurring } from "../../core/recurring.ts";
import { categoryColor, fmtNOK, fmtShortDate } from "./format.ts";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";

export const CADENCE_LABEL: Record<Cadence, string> = {
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  monthly: "Monthly",
  bimonthly: "Every 2 months",
  quarterly: "Every 3 months",
  halfyearly: "Every 6 months",
  yearly: "Yearly",
  irregular: "Irregular",
};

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
  const cadence = CADENCE_LABEL[item.cadence];
  if (!item.active)
    return `${cadence} · Last charged ${fmtShortDate(item.last)}`;
  if (!item.next) return `${cadence} · Last ${fmtShortDate(item.last)}`;
  return item.next < today
    ? `${cadence} · Expected ${fmtShortDate(item.next)}`
    : `${cadence} · Next ${fmtShortDate(item.next)}, ${whenText(item.next, today)}`;
};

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
      <Dot category={item.category} />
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
