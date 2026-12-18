import { useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  dataEnd,
  dueBetween,
  monthEntries,
  nextOn,
  recurring,
  type Cadence,
  type Due,
  type Kind,
  type Recurring,
} from "../../core/recurring.ts";
import { matchesFilters, todayOslo, type Filters } from "../../core/select.ts";
import type { Categorized } from "../../core/types.ts";
import { Caret, Empty, Note, Panel, StatTile } from "./Cards.tsx";
import { ChoiceToggle } from "./ChoiceToggle.tsx";
import { fmtMonth, fmtNOK, fmtShortDate } from "./format.ts";
import {
  CalendarIcon,
  Icon,
  InfoIcon,
  PendingIcon,
  NextIcon,
  PrevIcon,
  RecurringIcon,
  WarningIcon,
} from "./icons.ts";
import { Calendar, MonthList, UpcomingList } from "./SubscriptionCalendar.tsx";
import {
  approx,
  daysUntil,
  ItemRow,
  LogoSites,
  nearDate,
  sum,
  whenText,
} from "./SubscriptionParts.tsx";
import { Detail } from "./SubscriptionSheet.tsx";
import { Button } from "./ui/button.tsx";
import { ButtonGroup } from "./ui/button-group.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./ui/collapsible.tsx";

const UPCOMING_DAYS = 30;
const SOON_DAYS = 7;
const STALE_DAYS = 3;
const CHANGE_DAYS = 90;
const RENEWALS = new Set<Cadence>([
  "quarterly",
  "halfyearly",
  "yearly",
  "seasonal",
]);
const monthOf = (date: string) => date.slice(0, 7);

type Mode = "upcoming" | "calendar";
const MODE_LABEL: Record<Mode, string> = {
  upcoming: "Upcoming",
  calendar: "Calendar",
};

const KINDS: Kind[] = ["subscription", "bill"];
const KIND_LABEL: Record<Kind, string> = {
  subscription: "Subscriptions",
  bill: "Bills",
};

const NO_ITEMS = { items: [], itemsOut: [], kinds: [], kindsOut: [] };
const forRecurring = (f: Filters): Filters => ({
  ...f,
  ...NO_ITEMS,
  withReceipt: false,
  or: f.or.map((g) => ({ ...g, ...NO_ITEMS })),
});

const monthly = (list: Recurring[]) =>
  sum(list.map((i) => ({ amount: i.monthly })));

interface SubscriptionsViewProps {
  txns: Categorized[];
  logos: Record<string, string>;
  filters: Filters;
  onTransactions: (name: string) => void;
  onNot: (txn: Categorized) => void;
}

export const SubscriptionsView = ({
  txns,
  logos,
  filters,
  onTransactions,
  onNot,
}: SubscriptionsViewProps) => {
  const today = todayOslo();
  const found = useMemo(
    () => recurring(txns).map((i) => ({ ...i, next: nextOn(i, today) })),
    [txns, today],
  );
  const items = useMemo(() => {
    const f = forRecurring(filters);
    return found.filter((i) => matchesFilters(i.latest, f));
  }, [found, filters]);
  const [mode, setMode] = useState<Mode>("upcoming");
  const [month, setMonth] = useState(monthOf(today));
  const [open, setOpen] = useState<string | null>(null);
  const [stoppedOpen, setStoppedOpen] = useState(false);

  if (found.length === 0)
    return (
      <Empty>
        No subscriptions or bills yet. Mark a transaction as a subscription to
        add one.
      </Empty>
    );
  if (items.length === 0)
    return <Empty>No subscriptions or bills match the filters.</Empty>;

  const active = items
    .filter((i) => i.active)
    .sort((a, b) => b.monthly - a.monthly);
  const stopped = items
    .filter((i) => !i.active)
    .sort((a, b) => b.last.localeCompare(a.last));
  const groups = KINDS.map(
    (kind) => [kind, active.filter((i) => i.kind === kind)] as const,
  );
  const perMonth = monthly(active);
  const asOf = dataEnd(txns);
  const soon = dueBetween(active, today, addDays(today, UPCOMING_DAYS), asOf);
  const late = active
    .filter((i) => i.late)
    .map((item): Due => ({
      date: item.next!,
      item,
      amount: item.amount,
      state: "late",
    }));
  const changes = active.filter(
    (i) => i.change && i.change.date >= addDays(asOf, -CHANGE_DAYS),
  );
  const cut = addDays(today, SOON_DAYS);
  const upcoming: [string, Due[], string][] = [
    [
      `Next ${SOON_DAYS} days`,
      [...late, ...soon.filter((d) => d.date <= cut)],
      `No charges in the next ${SOON_DAYS} days.`,
    ],
    [
      `In ${SOON_DAYS + 1} to ${UPCOMING_DAYS} days`,
      soon.filter((d) => d.date > cut),
      `No charges in ${SOON_DAYS + 1} to ${UPCOMING_DAYS} days.`,
    ],
  ];
  const ahead = [...late, ...soon];
  const renewals = soon.filter((d) => RENEWALS.has(d.item.cadence));
  const entries = monthEntries(items, month, asOf);
  const paid = sum(entries.filter((e) => e.state === "paid"));
  const left = sum(
    entries.filter(
      (e) => e.state === "late" || (e.state === "due" && e.date >= today),
    ),
  );
  const shown = items.find((i) => i.name === open);
  const openItem = (i: Recurring) => setOpen(i.name);

  return (
    <LogoSites.Provider value={logos}>
      <div className="mb-8 grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-x-10 gap-y-5 max-sm:grid-cols-2">
        <StatTile
          label="Per month"
          value={fmtNOK(perMonth)}
          sub={`${fmtNOK(perMonth * 12)} per year`}
        />
        <StatTile
          label={`Next ${UPCOMING_DAYS} days`}
          value={fmtNOK(sum(ahead))}
          sub={[
            ahead.length === 1 ? "1 charge" : `${ahead.length} charges`,
            late.length ? `${late.length} not posted` : "",
          ]
            .filter(Boolean)
            .join(", ")}
        />
        {groups.every(([, list]) => list.length > 0) &&
          groups.map(([kind, list]) => (
            <StatTile
              key={kind}
              label={KIND_LABEL[kind]}
              value={fmtNOK(monthly(list))}
              sub={`per month, ${list.length} active`}
            />
          ))}
      </div>

      {(changes.length > 0 || renewals.length > 0) && (
        <div className="mb-8 space-y-2 rounded-lg border p-3">
          {changes.map((i) => (
            <Note key={i.name} icon={WarningIcon} className="text-foreground">
              {i.name} went {i.change!.to > i.change!.from ? "up" : "down"} from{" "}
              {fmtNOK(i.change!.from)} to {fmtNOK(i.change!.to)} on{" "}
              {fmtShortDate(i.change!.date)}.
            </Note>
          ))}
          {renewals.map((d) => (
            <Note
              key={`${d.item.name}${d.date}`}
              icon={CalendarIcon}
              className="text-foreground"
            >
              {d.item.name} {d.item.kind === "bill" ? "is due" : "renews"}{" "}
              {daysUntil(d.date, today) > 1
                ? `on ${nearDate(d.date, today)}`
                : whenText(d.date, today)}
              , {approx(d.item)}.
            </Note>
          ))}
        </div>
      )}

      {asOf < addDays(today, -STALE_DAYS) && (
        <Note icon={InfoIcon} className="-mt-4 mb-8">
          Transactions end on {fmtShortDate(asOf)}. Refresh to check for newer
          charges.
        </Note>
      )}

      <div className="grid items-start gap-x-10 gap-y-8 xl:grid-cols-2">
        <Panel
          title={mode === "upcoming" ? "Charges" : fmtMonth(month)}
          icon={CalendarIcon}
          description={
            mode === "calendar"
              ? [
                  paid ? `${fmtNOK(paid)} paid` : "",
                  left ? `${fmtNOK(left)} left` : "",
                ]
                  .filter(Boolean)
                  .join(", ")
              : undefined
          }
          action={
            <div className="flex flex-wrap gap-2">
              {mode === "calendar" && (
                <ButtonGroup>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="The month before"
                    onClick={() =>
                      setMonth(monthOf(addMonths(`${month}-01`, -1)))
                    }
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
                    onClick={() =>
                      setMonth(monthOf(addMonths(`${month}-01`, 1)))
                    }
                  >
                    <Icon icon={NextIcon} size={14} />
                  </Button>
                </ButtonGroup>
              )}
              <ChoiceToggle
                value={mode}
                offered={["upcoming", "calendar"]}
                labels={MODE_LABEL}
                name="Charges view"
                onChange={setMode}
              />
            </div>
          }
        >
          {mode === "upcoming" ? (
            <div className="space-y-6">
              {upcoming.map(([title, list, empty]) => (
                <section key={title}>
                  <h3 className="mb-2 flex justify-between gap-3 text-sm font-medium">
                    <span>{title}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {fmtNOK(sum(list))}
                    </span>
                  </h3>
                  <UpcomingList
                    entries={list}
                    today={today}
                    empty={empty}
                    onOpen={openItem}
                  />
                </section>
              ))}
            </div>
          ) : (
            <div className="@container">
              <div className="grid gap-x-10 gap-y-6 @xl:grid-cols-2">
                <Calendar month={month} entries={entries} today={today} />
                <MonthList
                  entries={entries}
                  today={today}
                  empty={`No charges in ${fmtMonth(month)}.`}
                  onOpen={openItem}
                />
              </div>
            </div>
          )}
        </Panel>

        <Panel title="Active" icon={RecurringIcon}>
          {active.length === 0 && (
            <Empty>No active subscriptions or bills.</Empty>
          )}
          <div className="space-y-4">
            {groups.map(
              ([kind, list]) =>
                list.length > 0 && (
                  <section key={kind}>
                    <h3 className="text-xs text-muted-foreground">
                      {KIND_LABEL[kind]}
                    </h3>
                    <ul>
                      {list.map((item) => (
                        <ItemRow
                          key={item.name}
                          item={item}
                          today={today}
                          onOpen={openItem}
                        />
                      ))}
                    </ul>
                  </section>
                ),
            )}
          </div>
        </Panel>
      </div>

      {stopped.length > 0 && (
        <Collapsible open={stoppedOpen} onOpenChange={setStoppedOpen}>
          <Panel
            className="mt-8"
            icon={PendingIcon}
            info="No charge came for longer than the usual gap. A new charge moves the item back to Active."
            title={
              <>
                Inactive
                <span className="text-muted-foreground">{stopped.length}</span>
              </>
            }
            action={
              <CollapsibleTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="-my-1 -mr-2 text-muted-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted"
                >
                  {stoppedOpen ? "Hide" : "Show"}
                  <Caret open={stoppedOpen} />
                </Button>
              </CollapsibleTrigger>
            }
          >
            <CollapsibleContent>
              <ul>
                {stopped.map((item) => (
                  <ItemRow
                    key={item.name}
                    item={item}
                    today={today}
                    onOpen={openItem}
                  />
                ))}
              </ul>
            </CollapsibleContent>
          </Panel>
        </Collapsible>
      )}

      {shown && (
        <Detail
          item={shown}
          today={today}
          onClose={() => setOpen(null)}
          onTransactions={onTransactions}
          onNot={onNot}
        />
      )}
    </LogoSites.Provider>
  );
};
