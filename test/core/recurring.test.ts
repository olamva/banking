import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dueBetween,
  monthEntries,
  nextOn,
  recurring,
  withRecurring,
} from "../../src/core/recurring.ts";
import { matchesFilters, NO_FILTERS } from "../../src/core/select.ts";
import type { Categorized } from "../../src/core/types.ts";

let id = 0;
const txn = (
  date: string,
  amount: number,
  partial: Partial<Categorized> = {},
): Categorized => ({
  id: String(id++),
  account: "Brukskonto",
  accountKey: "acc",
  date,
  amount,
  description: "test",
  counterparty: "Netflix",
  country: null,
  bankCategory: null,
  bankSub: null,
  bankCategoryName: null,
  bankSubName: null,
  bankConfidence: null,
  typeText: null,
  remoteAccountNumber: null,
  isPending: false,
  isRecurring: false,
  isSubscription: true,
  excluded: false,
  reason: null,
  category: "medier_og_underholdning",
  subcategory: null,
  ...partial,
});

const monthly = (amounts: number[], day = "05", name = "Netflix") =>
  amounts.map((a, i) =>
    txn(`2026-${String(i + 1).padStart(2, "0")}-${day}`, -a, {
      counterparty: name,
    }),
  );

test("a monthly charge predicts the next date on the same day of the month", () => {
  const [item] = recurring(monthly([129, 129, 129]));
  assert.equal(item!.cadence, "monthly");
  assert.equal(item!.next, "2026-04-05");
  assert.equal(item!.amount, 129);
  assert.equal(item!.active, true);
});

test("one flagged payment alone is not recurring", () => {
  const items = recurring([
    ...monthly([129, 129]),
    txn("2026-09-15", -300, { counterparty: "Padel racket" }),
  ]);
  assert.deepEqual(
    items.map((i) => i.name),
    ["Netflix"],
  );
});

test("a charge on the 31st falls on the last day of shorter months", () => {
  const [item] = recurring([txn("2025-11-30", -50), txn("2025-12-31", -50)]);
  const due = dueBetween([item!], "2026-01-01", "2026-03-31", "2026-01-01");
  assert.deepEqual(
    due.map((d) => d.date),
    ["2026-01-31", "2026-02-28", "2026-03-31"],
  );
});

test("a fixed price that rises reports the old and new price", () => {
  const [item] = recurring(monthly([99, 99, 99, 129]));
  assert.deepEqual(item!.change, { from: 99, to: 129, date: "2026-04-05" });
  assert.equal(item!.variable, false);
});

test("a price rise stays a change after the second charge at the new price", () => {
  const [item] = recurring(monthly([99, 99, 99, 99, 129, 129]));
  assert.deepEqual(item!.change, { from: 99, to: 129, date: "2026-05-05" });
  assert.equal(item!.variable, false);
  assert.equal(item!.amount, 129);
});

test("the next charge moves past a gap in the data, unless it is late", () => {
  const [item] = recurring(monthly([129, 129, 129]));
  assert.equal(nextOn(item!, "2026-05-20"), "2026-06-05");
  const [late] = recurring([
    ...monthly([129, 129, 129]),
    txn("2026-04-08", -50, { counterparty: "Other" }),
  ]);
  assert.equal(nextOn(late!, "2026-05-20"), "2026-04-05");
});

test("fixed costs are bills and media are subscriptions", () => {
  const items = recurring([
    ...monthly([129, 129, 129]),
    ...monthly([249, 249, 249]).map((t) => ({
      ...t,
      counterparty: "Telenor",
      category: "faste_utgifter",
    })),
  ]);
  assert.deepEqual(
    items.map((i) => [i.name, i.kind]),
    [
      ["Telenor", "bill"],
      ["Netflix", "subscription"],
    ],
  );
});

test("the bills filter keeps every row of a bill payee, refunds too", () => {
  const rows = withRecurring([
    ...monthly([129, 129, 129]),
    ...monthly([249, 249, 249]).map((t) => ({
      ...t,
      counterparty: "Telenor",
      category: "faste_utgifter",
    })),
    txn("2026-03-10", 249, {
      counterparty: "Telenor",
      category: "faste_utgifter",
      isSubscription: false,
    }),
    txn("2026-03-11", -80, { counterparty: "Kiwi", isSubscription: false }),
  ]);
  const bills = rows.filter((t) =>
    matchesFilters(t, { ...NO_FILTERS, recurring: ["bill"] }),
  );
  assert.deepEqual(
    bills.map((t) => [t.date, t.amount]),
    [
      ["2026-01-05", -249],
      ["2026-02-05", -249],
      ["2026-03-05", -249],
      ["2026-03-10", 249],
    ],
  );
});

test("a varying bill is priced at the average of its last three charges", () => {
  const [item] = recurring(monthly([300, 900, 400, 500]));
  assert.equal(item!.variable, true);
  assert.equal(item!.change, null);
  assert.equal(item!.amount, 600);
});

test("a bill that settles on one price for three charges no longer varies", () => {
  const [item] = recurring(monthly([1050, 1290, 249, 249, 249]));
  assert.equal(item!.variable, false);
  assert.equal(item!.amount, 249);
});

test("a charge that misses its date past the grace period stops", () => {
  const rows = [
    ...monthly([129, 129, 129]),
    txn("2026-05-20", -10, {
      counterparty: "Kiwi",
      isSubscription: false,
    }),
  ];
  const [item] = recurring(rows);
  assert.equal(item!.active, false);
  assert.deepEqual(
    dueBetween([item!], "2026-01-01", "2026-12-31", "2026-05-20"),
    [],
  );
});

test("a late charge stays active while the data has not passed its grace", () => {
  const [item] = recurring([
    ...monthly([129, 129, 129]),
    txn("2026-04-08", -10, { counterparty: "Kiwi", isSubscription: false }),
  ]);
  assert.equal(item!.active, true);
  assert.equal(item!.late, true);
});

test("a charge is not late until the data passes its date", () => {
  const [item] = recurring([
    ...monthly([129, 129, 129]),
    txn("2026-04-05", -10, { counterparty: "Kiwi", isSubscription: false }),
  ]);
  assert.equal(item!.late, false);
});

test("excluded rows and refunds are no charges, and same-day rows merge", () => {
  const [item] = recurring([
    ...monthly([100, 100]),
    txn("2026-02-05", -20),
    txn("2026-02-10", 100),
    txn("2026-03-05", -500, { excluded: true, reason: "transfer" }),
  ]);
  assert.deepEqual(item!.charges, [
    { date: "2026-01-05", amount: 100 },
    { date: "2026-02-05", amount: 120 },
  ]);
});

test("a payee with no flagged row is not recurring", () => {
  assert.deepEqual(
    recurring(
      monthly([50, 50, 50]).map((t) => ({ ...t, isSubscription: false })),
    ),
    [],
  );
});

test("a weekly charge repeats inside the window, and per month spans a year", () => {
  const [item] = recurring([
    txn("2026-03-02", -70),
    txn("2026-03-09", -70),
    txn("2026-03-16", -70),
  ]);
  assert.equal(item!.cadence, "weekly");
  assert.equal(item!.monthly, 304.38);
  assert.deepEqual(
    dueBetween([item!], "2026-03-17", "2026-04-06", "2026-03-17").map(
      (d) => d.date,
    ),
    ["2026-03-23", "2026-03-30", "2026-04-06"],
  );
});

test("an uneven rhythm is irregular, with a year of charges as per month", () => {
  const [item] = recurring([
    txn("2026-01-03", -120),
    txn("2026-04-20", -120),
    txn("2026-05-01", -120),
  ]);
  assert.equal(item!.cadence, "irregular");
  assert.equal(item!.next, null);
  assert.equal(item!.monthly, 30);
});

test("charges in the same months each year repeat on those dates", () => {
  const [item] = recurring(
    [
      "2024-02-16",
      "2024-10-16",
      "2025-02-07",
      "2025-10-20",
      "2026-02-16",
      "2026-10-19",
    ].map((d) => txn(d, -150)),
  );
  assert.equal(item!.cadence, "seasonal");
  assert.equal(item!.monthly, 25);
  assert.equal(item!.next, "2027-02-16");
  assert.deepEqual(
    dueBetween([item!], "2027-01-01", "2027-12-31", "2026-10-19").map(
      (d) => d.date,
    ),
    ["2027-02-16", "2027-10-19"],
  );
});

test("uneven gaps around half a year still repeat every 6 months", () => {
  const [item] = recurring(
    [
      "2023-07-17",
      "2023-12-05",
      "2024-06-19",
      "2024-12-02",
      "2025-07-30",
      "2026-01-02",
      "2026-06-15",
    ].map((d) => txn(d, -700)),
  );
  assert.equal(item!.cadence, "halfyearly");
  assert.equal(item!.next, "2026-12-15");
});

test("a month lists paid charges, and expected ones as late before today", () => {
  const items = recurring([
    txn("2026-01-05", -129),
    txn("2026-02-05", -129),
    txn("2026-01-20", -40, { counterparty: "Gym" }),
    txn("2026-02-20", -40, { counterparty: "Gym" }),
  ]);
  const entries = monthEntries(items, "2026-03", "2026-03-10");
  assert.deepEqual(
    entries.map((e) => [e.date, e.item.name, e.state]),
    [
      ["2026-03-05", "Netflix", "late"],
      ["2026-03-20", "Gym", "due"],
    ],
  );
  assert.deepEqual(
    monthEntries(items, "2026-02", "2026-03-10").map((e) => e.state),
    ["paid", "paid"],
  );
});
