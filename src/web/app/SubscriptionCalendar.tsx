import {
  addDays,
  addMonths,
  type Due,
  type Recurring,
} from "../../core/recurring.ts";
import { Empty } from "./Cards.tsx";
import { fmtNOK } from "./format.ts";
import {
  Logo,
  nearDate,
  NOT_POSTED,
  ROW,
  sum,
  upper,
  whenText,
} from "./SubscriptionParts.tsx";
import { Button } from "./ui/button.tsx";
import { cn } from "./ui/utils.ts";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const NOK = new Intl.NumberFormat("nb-NO");
const WEEKDAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  timeZone: "UTC",
});
const shortDay = (date: string, today: string) =>
  `${WEEKDAY.format(new Date(`${date}T00:00:00Z`))} ${nearDate(date, today)}`;

const STATE_LABEL: Record<Due["state"], string> = {
  paid: "Paid",
  due: "",
  late: NOT_POSTED,
};

const STATE_TONE: Record<Due["state"], string> = {
  paid: "text-muted-foreground",
  due: "",
  late: "text-muted-foreground",
};

export interface CalendarProps {
  month: string;
  entries: Due[];
  today: string;
}

export const Calendar = ({ month, entries, today }: CalendarProps) => {
  const first = `${month}-01`;
  const days = Number(addDays(addMonths(first, 1), -1).slice(8));
  const offset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const byDay = Map.groupBy(entries, (e) => e.date);
  return (
    <div className="grid grid-cols-7 gap-1 text-center text-xs">
      {WEEKDAYS.map((d) => (
        <div key={d} className="pb-1 text-muted-foreground">
          {d}
        </div>
      ))}
      {Array.from({ length: offset }, (_, i) => (
        <div key={`gap${i}`} />
      ))}
      {Array.from({ length: days }, (_, i) => {
        const date = `${month}-${String(i + 1).padStart(2, "0")}`;
        const list = byDay.get(date) ?? [];
        const tone = list.every((e) => e.state === "paid")
          ? "text-muted-foreground"
          : "text-foreground";
        return (
          <div
            key={date}
            className={cn(
              "flex min-h-12 flex-col items-center gap-0.5 rounded-md py-1",
              list.length > 0 && "bg-muted/60",
              date === today && "ring-1 ring-foreground/40",
            )}
          >
            <span
              className={cn(
                "text-muted-foreground",
                date === today && "font-semibold text-foreground",
              )}
            >
              {i + 1}
            </span>
            {list.length > 0 && (
              <span
                className={cn("text-[11px] font-medium tabular-nums", tone)}
              >
                {NOK.format(Math.round(sum(list)))}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};

export interface MonthListProps {
  entries: Due[];
  today: string;
  empty: string;
  onOpen: (item: Recurring) => void;
}

export const MonthList = ({ entries, today, empty, onOpen }: MonthListProps) =>
  entries.length === 0 ? (
    <Empty>{empty}</Empty>
  ) : (
    <div className="space-y-3">
      {[...Map.groupBy(entries, (e) => e.date)].map(([date, list]) => (
        <section key={date}>
          <h3 className="flex justify-between text-xs text-muted-foreground">
            <span>
              {shortDay(date, today)}
              {date === today && ", today"}
            </span>
            {list.length > 1 && (
              <span className="tabular-nums">{fmtNOK(sum(list))}</span>
            )}
          </h3>
          <ul>
            {list.map((e) => (
              <li key={e.item.name}>
                <Button
                  variant="ghost"
                  onClick={() => onOpen(e.item)}
                  className={cn(ROW, "py-1.5 text-[13px]")}
                >
                  <Logo
                    name={e.item.name}
                    className="size-6 [&_span]:text-[10px]"
                  />
                  <span className="min-w-0 flex-1 truncate">{e.item.name}</span>
                  <span className={cn("shrink-0 text-xs", STATE_TONE[e.state])}>
                    {STATE_LABEL[e.state]}
                  </span>
                  <span
                    className={cn(
                      "w-20 shrink-0 text-right tabular-nums",
                      e.state === "paid" && "text-muted-foreground",
                    )}
                  >
                    {e.state !== "paid" && e.item.variable && "≈ "}
                    {fmtNOK(e.amount)}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );

export interface UpcomingListProps {
  entries: Due[];
  today: string;
  empty: string;
  onOpen: (item: Recurring) => void;
}

export const UpcomingList = ({
  entries,
  today,
  empty,
  onOpen,
}: UpcomingListProps) =>
  entries.length === 0 ? (
    <Empty>{empty}</Empty>
  ) : (
    <ul>
      {entries.map((e) => (
        <li key={`${e.item.name}${e.date}`}>
          <Button
            variant="ghost"
            onClick={() => onOpen(e.item)}
            className={ROW}
          >
            <Logo name={e.item.name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{e.item.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {e.state === "late"
                  ? `${NOT_POSTED}, due ${nearDate(e.date, today)}`
                  : upper(whenText(e.date, today))}
              </span>
            </span>
            <span className="shrink-0 font-medium tabular-nums">
              {e.item.variable && "≈ "}
              {fmtNOK(e.amount)}
            </span>
          </Button>
        </li>
      ))}
    </ul>
  );
