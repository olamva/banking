import type { Txn } from "./types.ts";

export type Balance = {
  accountKey: string;
  account: string;
  balance: number;
  date: string;
};

export type Ledger = {
  key: string;
  name: string;
  at: (date: string) => number | null;
};

const after = (dates: string[], date: string): number => {
  let lo = 0;
  let hi = dates.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid]! <= date) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};

export function ledgers(rows: Txn[], anchors: Balance[]): Ledger[] {
  const booked = Map.groupBy(
    rows.filter((t) => !t.isPending),
    (t) => t.accountKey,
  );
  return anchors.map((a) => {
    const own = (booked.get(a.accountKey) ?? []).toSorted((x, y) =>
      x.date.localeCompare(y.date),
    );
    const dates = own.map((t) => t.date);
    const sums = [0];
    for (const t of own) sums.push(sums.at(-1)! + Math.round(t.amount * 100));
    const base = Math.round(a.balance * 100) - sums[after(dates, a.date)]!;
    return {
      key: a.accountKey,
      name: a.account,
      at: (date) =>
        dates.length && date < dates[0]!
          ? null
          : (base + sums[after(dates, date)]!) / 100,
    };
  });
}
