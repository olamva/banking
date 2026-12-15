import { useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  dataEnd,
  dueBetween,
  monthEntries,
  recurring,
  type Recurring,
} from "../../core/recurring.ts";
import { todayOslo } from "../../core/select.ts";
import type { Categorized } from "../../core/types.ts";
import { Caret, Empty, Note, Panel, StatTile } from "./Cards.tsx";
import { ChoiceToggle } from "./ChoiceToggle.tsx";
import { fmtDate, fmtMonth, fmtNOK } from "./format.ts";
import {
  CalendarIcon,
  Icon,
  InfoIcon,
  NextIcon,
  PrevIcon,
  RecurringIcon,
} from "./icons.ts";
import { Calendar, MonthList } from "./SubscriptionCalendar.tsx";
import { ItemRow, sum } from "./SubscriptionParts.tsx";
import { Detail } from "./SubscriptionSheet.tsx";
import { Button } from "./ui/button.tsx";
import { ButtonGroup } from "./ui/button-group.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./ui/collapsible.tsx";

const UPCOMING_DAYS = 30;
const STALE_DAYS = 3;
const monthOf = (date: string) => date.slice(0, 7);

type Order = "next" | "cost";
const ORDER_LABEL: Record<Order, string> = {
  next: "Next charge",
  cost: "Cost",
};

const ORDERS: Record<Order, (a: Recurring, b: Recurring) => number> = {
  next: (a, b) =>
    (a.next ?? "9999").localeCompare(b.next ?? "9999") || b.monthly - a.monthly,
  cost: (a, b) => b.monthly - a.monthly,
};

interface SubscriptionsViewProps {
  txns: Categorized[];
  onTransactions: (name: string) => void;
  onNot: (txn: Categorized) => void;
}

export const SubscriptionsView = ({
  txns,
  onTransactions,
  onNot,
}: SubscriptionsViewProps) => {
  const today = todayOslo();
  const items = useMemo(() => recurring(txns), [txns]);
  const [month, setMonth] = useState(monthOf(today));
  const [order, setOrder] = useState<Order>("next");
  const [open, setOpen] = useState<string | null>(null);
  const [stoppedOpen, setStoppedOpen] = useState(false);

  if (items.length === 0)
    return (
      <Empty>
        No subscriptions yet. Mark a transaction as a subscription to track it
        here.
      </Empty>
    );

  const active = items.filter((i) => i.active).sort(ORDERS[order]);
  const stopped = items
    .filter((i) => !i.active)
    .sort((a, b) => b.last.localeCompare(a.last));
  const perMonth = sum(active.map((i) => ({ amount: i.monthly })));
  const asOf = dataEnd(txns);
  const soon = dueBetween(active, "", addDays(today, UPCOMING_DAYS), asOf);
  const lateCount = soon.filter((d) => d.state === "late").length;
  const entries = monthEntries(items, month, asOf);
  const paid = sum(entries.filter((e) => e.state === "paid"));
  const left = sum(entries.filter((e) => e.state !== "paid"));
  const shown = items.find((i) => i.name === open);

  return (
    <>
      <div className="mb-8 grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-x-10 gap-y-5 max-sm:grid-cols-2 max-sm:[&>*:last-child:nth-child(odd)]:col-span-full">
        <StatTile
          label="Per month"
          value={fmtNOK(perMonth)}
          sub={`${fmtNOK(perMonth * 12)} per year`}
        />
        <StatTile
          label={`Next ${UPCOMING_DAYS} days`}
          value={fmtNOK(sum(soon))}
          sub={[
            soon.length === 1 ? "1 charge" : `${soon.length} charges`,
            lateCount ? `${lateCount} late` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <StatTile
          label="Active"
          value={String(active.length)}
          sub={`${stopped.length} stopped`}
        />
      </div>
      {asOf < addDays(today, -STALE_DAYS) && (
        <Note icon={InfoIcon} className="-mt-4 mb-8">
          The bank data ends on {fmtDate(asOf)}. Refresh to see the charges
          after that date.
        </Note>
      )}

      <Panel
        title={fmtMonth(month)}
        icon={CalendarIcon}
        description={[
          paid ? `${fmtNOK(paid)} paid` : "",
          left ? `${fmtNOK(left)} still to come` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        action={
          <ButtonGroup>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="The month before"
              onClick={() => setMonth(monthOf(addMonths(`${month}-01`, -1)))}
            >
              <Icon icon={PrevIcon} size={14} />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={month === monthOf(today)}
              onClick={() => setMonth(monthOf(today))}
            >
              This month
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="The month after"
              onClick={() => setMonth(monthOf(addMonths(`${month}-01`, 1)))}
            >
              <Icon icon={NextIcon} size={14} />
            </Button>
          </ButtonGroup>
        }
      >
        <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
          <Calendar month={month} entries={entries} today={today} />
          <MonthList
            entries={entries}
            today={today}
            onOpen={(i) => setOpen(i.name)}
          />
        </div>
      </Panel>

      <Panel
        className="mt-8"
        title="Active"
        icon={RecurringIcon}
        description={`${active.length} subscriptions and bills · ${fmtNOK(perMonth)} per month`}
        action={
          <ChoiceToggle
            value={order}
            offered={["next", "cost"]}
            labels={ORDER_LABEL}
            name="Sort by"
            onChange={setOrder}
          />
        }
      >
        <ul>
          {active.map((item) => (
            <ItemRow
              key={item.name}
              item={item}
              today={today}
              onOpen={(i) => setOpen(i.name)}
            />
          ))}
        </ul>
      </Panel>

      {stopped.length > 0 && (
        <Collapsible
          open={stoppedOpen}
          onOpenChange={setStoppedOpen}
          className="mt-8 border-t pt-4"
        >
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="-ml-2">
              <Caret open={stoppedOpen} />
              Stopped ({stopped.length})
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <p className="mt-1 mb-2 text-xs text-muted-foreground">
              No charge came on the expected date. A new charge makes one active
              again.
            </p>
            <ul>
              {stopped.map((item) => (
                <ItemRow
                  key={item.name}
                  item={item}
                  today={today}
                  onOpen={(i) => setOpen(i.name)}
                />
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}

      {shown && (
        <Detail
          item={shown}
          onClose={() => setOpen(null)}
          onTransactions={onTransactions}
          onNot={onNot}
        />
      )}
    </>
  );
};
