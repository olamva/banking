import assert from "node:assert/strict";
import { test } from "node:test";
import { findTrips, linkKey, NOT_A_TRIP } from "../../src/core/trips.ts";
import type { Categorized } from "../../src/core/types.ts";

const txn = (
  date: string,
  amount: number,
  counterparty: string,
  country: string,
  category = "kafe_og_restaurant",
  subcategory: string | null = null,
): Categorized => ({
  id: `${date}-${counterparty}`,
  account: "Card",
  accountKey: "card",
  card: true,
  date,
  amount,
  description: counterparty,
  counterparty,
  country,
  bankCategory: null,
  bankSub: null,
  bankCategoryName: null,
  bankSubName: null,
  bankConfidence: null,
  typeText: null,
  remoteAccountNumber: null,
  isPending: false,
  isRecurring: false,
  isSubscription: false,
  excluded: false,
  reason: null,
  category,
  subcategory,
});

const flight = (date: string, amount = -1000) =>
  txn(date, amount, "SAS", "Norway", "reise", "flybilletter");

const japan = [
  txn("2026-03-17", -300, "Lawson", "Japan"),
  txn("2026-03-18", -500, "Ichiran", "Japan"),
  txn("2026-03-20", -200, "Lawson", "Japan"),
];
const early = flight("2025-07-07", -11851);
const repaid = txn("2025-07-03", 11850, "Friend", "Norway", "reise");
const rows = [
  ...japan,
  flight("2026-02-16"),
  flight("2026-03-21"),
  early,
  repaid,
  txn("2026-03-19", -100, "Rema", "Norway"),
];

test("rows abroad form a trip with the flights near it", () => {
  const [trip] = findTrips(rows, {});
  assert.equal(trip!.name, "Japan, Mar 2026");
  assert.deepEqual(
    trip!.rows.map((t) => t.date),
    ["2026-02-16", "2026-03-17", "2026-03-18", "2026-03-20", "2026-03-21"],
  );
  assert.deepEqual(trip!.suggested, [repaid, early]);
});

test("linked rows join the trip and their repayments net the cost", () => {
  const links = {
    [linkKey(early)]: "2026-03-17",
    [linkKey(repaid)]: "2026-03-17",
  };
  const [trip] = findTrips(rows, links);
  assert.deepEqual(trip!.suggested, []);
  assert.equal(trip!.cost, 1000 + 1000 + 1000 + 11851 - 11850);
});

test("a row marked as no trip leaves the trip", () => {
  const [trip] = findTrips(rows, { [linkKey(rows[3]!)]: NOT_A_TRIP });
  assert.equal(trip!.rows.length, 4);
});

test("a few rows abroad are not a trip", () => {
  assert.deepEqual(findTrips(japan.slice(0, 2), {}), []);
});
