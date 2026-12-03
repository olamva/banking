import assert from "node:assert/strict";
import { test } from "node:test";
import { ledgers } from "../../src/core/balances.ts";
import {
  accountShown,
  NO_FILTERS,
  NO_GROUP,
  type Filters,
} from "../../src/core/select.ts";
import type { Txn } from "../../src/core/types.ts";

const row = (date: string, amount: number, isPending = false) =>
  ({ accountKey: "acc", date, amount, isPending }) as Txn;

const rows = [
  row("2026-01-05", 1000),
  row("2026-02-10", -250.4),
  row("2026-03-01", -100),
  row("2026-03-02", -999, true),
];

test("a snapshot taken after the last row gives each earlier day's balance", () => {
  const [book] = ledgers(rows, [
    {
      accountKey: "acc",
      account: "Brukskonto",
      balance: 649.6,
      date: "2026-03-10",
    },
  ]);
  assert.deepEqual(
    ["2026-01-04", "2026-01-05", "2026-02-28", "2026-03-31"].map(book!.at),
    [null, 1000, 749.6, 649.6],
  );
});

test("a stale snapshot still places the rows booked after it", () => {
  const [book] = ledgers(rows, [
    {
      accountKey: "acc",
      account: "Brukskonto",
      balance: 749.6,
      date: "2026-02-15",
    },
  ]);
  assert.equal(book!.at("2026-03-01"), 649.6);
});

test("an account with no rows keeps its snapshot balance", () => {
  const [book] = ledgers(rows, [
    { accountKey: "bsu", account: "BSU", balance: 92737, date: "2026-03-10" },
  ]);
  assert.equal(book!.at("2020-01-01"), 92737);
});

test("a balance account shows when any filter group admits it", () => {
  const shown = (f: Partial<Filters>) =>
    ["Brukskonto", "BSU+"].filter((a) =>
      accountShown(a, { ...NO_FILTERS, ...f }),
    );

  assert.deepEqual(shown({ accountsOut: ["BSU+"] }), ["Brukskonto"]);
  assert.deepEqual(shown({ accounts: ["BSU+"] }), ["BSU+"]);
  assert.deepEqual(shown({ categories: ["reise"] }), ["Brukskonto", "BSU+"]);
  assert.deepEqual(
    shown({
      accounts: ["Brukskonto"],
      or: [{ ...NO_GROUP, accounts: ["BSU+"] }],
    }),
    ["Brukskonto", "BSU+"],
  );
});
