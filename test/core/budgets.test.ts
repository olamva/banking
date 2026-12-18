import assert from "node:assert/strict";
import { test } from "node:test";
import { budgetPlan } from "../../src/core/budgets.ts";
import type { Categorized } from "../../src/core/types.ts";

const txn = (date: string, amount: number, category: string): Categorized => ({
  id: `${date}-${category}`,
  account: "Card",
  accountKey: "card",
  card: true,
  date,
  amount,
  description: "Purchase",
  counterparty: category,
  country: "Norway",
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
  subcategory: null,
});

const rows = ["2026-01-10", "2026-02-10"].flatMap((d) => [
  txn(d, 10000, "innskudd"),
  txn(d, -4000, "faste_utgifter"),
  txn(d, -6000, "dagligvarer"),
  txn(d, -6000, "kafe_og_restaurant"),
]);

const targets = (set: Record<string, string>) =>
  Object.fromEntries(
    budgetPlan(rows, set, "2026-03").budgets.map((b) => [b.category, b.target]),
  );

test("flexible suggestions shrink to fit the income left after fixed costs", () => {
  assert.deepEqual(targets({}), {
    faste_utgifter: 4000,
    dagligvarer: 3000,
    kafe_og_restaurant: 3000,
  });
});

test("a set target is kept and the rest share what is left", () => {
  assert.deepEqual(targets({ kafe_og_restaurant: "1000" }), {
    faste_utgifter: 4000,
    dagligvarer: 5000,
    kafe_og_restaurant: 1000,
  });
});

test("the current month is not part of the window", () => {
  const plan = budgetPlan(
    [...rows, txn("2026-03-02", -50000, "dagligvarer")],
    {},
    "2026-03",
  );
  assert.deepEqual(plan.months, ["2026-01", "2026-02"]);
  assert.equal(plan.income, 10000);
});
