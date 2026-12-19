import { useMemo, useState } from "react";
import { plural } from "../../core/plural.ts";
import type { RuleMap } from "../../core/ruleFiles.ts";
import {
  findTrips,
  linkKey,
  NOT_A_TRIP,
  withTrips,
  type Trip,
} from "../../core/trips.ts";
import type { Categorized } from "../../core/types.ts";
import { Empty, Section, StatTile } from "./Cards.tsx";
import type { RulesApi } from "./data.ts";
import { flagOf, fmtMonth, fmtNOK } from "./format.ts";
import { TripSheet, tripDays, tripRange } from "./TripSheet.tsx";
import { Button } from "./ui/button.tsx";

const TripRow = ({ trip, onOpen }: { trip: Trip; onOpen: () => void }) => {
  const days = tripDays(trip);
  const extra = trip.suggested.length
    ? `, ${plural(trip.suggested.length, "suggestion")}`
    : "";
  return (
    <li>
      <Button
        variant="ghost"
        onClick={onOpen}
        className="h-auto w-full min-w-0 justify-between gap-4 px-2 py-2.5 text-left font-normal whitespace-normal"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className="shrink-0 text-xl leading-none whitespace-nowrap"
          >
            {trip.countries.map(flagOf).join("")}
          </span>
          <span className="min-w-0">
            <span className="block font-medium">{trip.name}</span>
            <span className="block text-xs text-muted-foreground">
              {tripRange(trip)}, {plural(days, "day")}
              {extra}
            </span>
          </span>
        </span>
        <span className="shrink-0 text-right tabular-nums">
          <span className="block font-medium">{fmtNOK(trip.cost)}</span>
          <span className="block text-xs text-muted-foreground">
            {fmtNOK(trip.cost / days)} per day
          </span>
        </span>
      </Button>
    </li>
  );
};

export const useTrips = (known: Categorized[], links: RuleMap) => {
  const trips = useMemo(() => findTrips(known, links), [known, links]);
  const txns = useMemo(() => withTrips(known, trips), [known, trips]);
  return { trips, txns };
};

interface TripsProps {
  trips: Trip[];
  rules: RulesApi;
  onTransactions: (name: string, within: string) => void;
}

export const Trips = ({ trips, rules, onTransactions }: TripsProps) => {
  const [open, setOpen] = useState<string | null>(null);
  if (trips.length === 0)
    return (
      <Empty>No trips yet. A trip needs three card payments abroad.</Empty>
    );
  const newest = trips.toReversed();
  const days = trips.reduce((n, t) => n + tripDays(t), 0);
  const cost = trips.reduce((n, t) => n + t.cost, 0);
  const shown = trips.find((t) => t.id === open);
  return (
    <>
      <Section
        title="Summary"
        info="A trip is three or more card payments abroad with at most three days between them, or seven days in the same country. Flights and travel costs paid in Norway join a trip from two days before to two days after it. Flights booked up to 60 days before a trip join it too. Repayments that you add subtract from the cost."
      >
        <div className="grid grid-cols-2 gap-x-10 gap-y-5 sm:grid-cols-4">
          <StatTile
            label="Trips"
            value={String(trips.length)}
            sub={`since ${fmtMonth(trips[0]!.from.slice(0, 7))}`}
          />
          <StatTile label="Cost" value={fmtNOK(cost)} />
          <StatTile label="Days away" value={String(days)} />
          <StatTile label="Per day" value={fmtNOK(cost / days)} />
        </div>
      </Section>
      <Section title="Trips" description="Select a trip to see its costs.">
        <ul className="-mx-2 flex max-w-3xl flex-col gap-0.5">
          {newest.map((t) => (
            <TripRow key={t.id} trip={t} onOpen={() => setOpen(t.id)} />
          ))}
        </ul>
      </Section>
      {shown && (
        <TripSheet
          trip={shown}
          onClose={() => setOpen(null)}
          onTransactions={() => {
            setOpen(null);
            onTransactions(
              shown.name,
              `${shown.rows[0]!.date}..${shown.rows.at(-1)!.date}`,
            );
          }}
          onAdd={(t) => rules.save("trips", linkKey(t), shown.id)}
          onRemove={(t) => rules.save("trips", linkKey(t), NOT_A_TRIP)}
        />
      )}
    </>
  );
};
