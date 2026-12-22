import { plural } from "../../core/plural.ts";
import { merchantOf } from "../../core/select.ts";
import type { Trip } from "../../core/trips.ts";
import type { Categorized } from "../../core/types.ts";
import { categoryLabel, flagOf, fmtNOK, fmtShortDate } from "./format.ts";
import { Icon, TransactionsIcon } from "./icons.ts";
import { Button } from "./ui/button.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "./ui/sheet.tsx";

const TOP = 6;

const RANGE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export const tripDays = (t: Trip): number =>
  (Date.parse(t.to) - Date.parse(t.from)) / 864e5 + 1;

export const tripRange = (t: Trip): string =>
  RANGE.formatRange(new Date(t.from), new Date(t.to));

const totals = (rows: Categorized[], key: (t: Categorized) => string) =>
  Array.from(Map.groupBy(rows, key), ([name, list]) => ({
    name,
    cost: -list.reduce((n, t) => n + t.amount, 0),
  }))
    .filter((g) => g.cost > 0)
    .toSorted((a, b) => b.cost - a.cost)
    .slice(0, TOP);

const Bars = ({
  title,
  list,
}: {
  title: string;
  list: ReturnType<typeof totals>;
}) => (
  <section className="grid gap-2 p-4">
    <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
    <ul className="grid gap-2 text-[13px]">
      {list.map((g) => (
        <li key={g.name} className="grid gap-1">
          <span className="flex justify-between gap-3">
            <span className="min-w-0 truncate">{g.name}</span>
            <span className="tabular-nums">{fmtNOK(g.cost)}</span>
          </span>
          <span className="h-1.5 rounded-full bg-muted">
            <span
              className="block h-full rounded-full bg-foreground/70"
              style={{ width: `${(g.cost / list[0]!.cost) * 100}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  </section>
);

interface RowsProps {
  title: string;
  note: string;
  rows: Categorized[];
  actions: (t: Categorized) => React.ReactNode;
}

const Rows = ({ title, note, rows, actions }: RowsProps) => (
  <section className="grid gap-2 p-4">
    <div>
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground">{note}</p>
    </div>
    <ul className="divide-y text-[13px]">
      {rows.map((t) => (
        <li
          key={`${t.id}-${t.date}-${t.amount}`}
          className="flex items-center gap-3 py-1.5"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate">{merchantOf(t)}</span>
            <span className="block text-xs text-muted-foreground">
              {fmtShortDate(t.date)}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="tabular-nums">{fmtNOK(t.amount)}</span>
            {actions(t)}
          </span>
        </li>
      ))}
    </ul>
  </section>
);

export interface TripSheetProps {
  trip: Trip;
  onClose: () => void;
  onTransactions: () => void;
  onAdd: (txn: Categorized) => void;
  onRemove: (txn: Categorized) => void;
}

export const TripSheet = ({
  trip,
  onClose,
  onTransactions,
  onAdd,
  onRemove,
}: TripSheetProps) => {
  const days = tripDays(trip);
  const outside = trip.rows.filter(
    (t) => t.date < trip.from || t.date > trip.to,
  );
  const facts: [string, string][] = [
    ["Cost", fmtNOK(trip.cost)],
    ["Per day", fmtNOK(trip.cost / days)],
    ["Transactions", String(trip.rows.length)],
  ];
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md"
      >
        <SheetHeader className="gap-3 border-b pr-12">
          <div className="min-w-0">
            <SheetTitle className="flex flex-wrap items-center gap-2 text-lg font-semibold wrap-break-word">
              <span aria-hidden>{trip.countries.map(flagOf).join("")}</span>
              {trip.name}
            </SheetTitle>
            <SheetDescription className="mt-1 text-xs">
              {tripRange(trip)}, {plural(days, "day")}
            </SheetDescription>
          </div>
          <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-xs">
            {facts.map(([label, fact]) => (
              <div key={label} className="min-w-0">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium tabular-nums">{fact}</dd>
              </div>
            ))}
          </dl>
          <div>
            <Button variant="outline" size="sm" onClick={onTransactions}>
              <Icon icon={TransactionsIcon} size={14} />
              Show in Transactions
            </Button>
          </div>
        </SheetHeader>
        {trip.suggested.length > 0 && (
          <Rows
            title="Suggested"
            note="Flights and repayments from before the trip that belong to no trip."
            rows={trip.suggested}
            actions={(t) => (
              <>
                <Button variant="outline" size="xs" onClick={() => onAdd(t)}>
                  Add
                </Button>
                <Button variant="ghost" size="xs" onClick={() => onRemove(t)}>
                  Not a trip
                </Button>
              </>
            )}
          />
        )}
        <Bars
          title="By category"
          list={totals(trip.rows, (t) => categoryLabel(t.category))}
        />
        <Bars title="Top merchants" list={totals(trip.rows, merchantOf)} />
        {outside.length > 0 && (
          <Rows
            title="Before and after"
            note="Bookings and travel days outside the trip dates."
            rows={outside}
            actions={(t) => (
              <Button variant="ghost" size="xs" onClick={() => onRemove(t)}>
                Remove
              </Button>
            )}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};
