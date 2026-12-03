import { DatabaseSync } from "node:sqlite";
import type { Balance } from "./balances.ts";
import { DB_FILE } from "./paths.ts";
import type { Categorized } from "./types.ts";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS transactions (
  id TEXT NOT NULL,
  accountKey TEXT NOT NULL,
  account TEXT NOT NULL,
  card INTEGER NOT NULL DEFAULT 0,
  date TEXT NOT NULL,
  month TEXT NOT NULL,
  amount REAL NOT NULL,
  description TEXT NOT NULL,
  counterparty TEXT,
  originalCounterparty TEXT,
  categorySource TEXT,
  country TEXT,
  bankCategory TEXT,
  bankSub TEXT,
  bankCategoryName TEXT,
  bankSubName TEXT,
  bankConfidence INTEGER,
  typeText TEXT,
  remoteAccountNumber TEXT,
  isPending INTEGER NOT NULL DEFAULT 0,
  isRecurring INTEGER NOT NULL,
  isSubscription INTEGER NOT NULL,
  excluded INTEGER NOT NULL,
  reason TEXT,
  category TEXT NOT NULL,
  subcategory TEXT,
  PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS idx_transactions_month ON transactions(month);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category, subcategory);
CREATE TABLE IF NOT EXISTS receipts (
  txnId TEXT NOT NULL PRIMARY KEY,
  receipt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS balances (
  accountKey TEXT NOT NULL PRIMARY KEY,
  account TEXT NOT NULL,
  balance REAL NOT NULL,
  date TEXT NOT NULL
);
`;

export const readDb = <T>(query: (db: DatabaseSync) => T): T => {
  const db = openDb(DB_FILE);
  try {
    return query(db);
  } finally {
    db.close();
  }
};

export function openDb(path = DB_FILE): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  const columns = db.prepare("PRAGMA table_info(transactions)").all() as {
    name: string;
  }[];
  if (!columns.some(({ name }) => name === "isPending"))
    db.exec(
      "ALTER TABLE transactions ADD COLUMN isPending INTEGER NOT NULL DEFAULT 0",
    );
  if (!columns.some(({ name }) => name === "card"))
    db.exec(
      "ALTER TABLE transactions ADD COLUMN card INTEGER NOT NULL DEFAULT 0",
    );
  for (const field of ["originalCounterparty", "categorySource"])
    if (!columns.some(({ name }) => name === field))
      db.exec(`ALTER TABLE transactions ADD COLUMN ${field} TEXT`);
  return db;
}

const COLUMNS = [
  "id",
  "accountKey",
  "account",
  "card",
  "date",
  "amount",
  "description",
  "counterparty",
  "originalCounterparty",
  "categorySource",
  "country",
  "bankCategory",
  "bankSub",
  "bankCategoryName",
  "bankSubName",
  "bankConfidence",
  "typeText",
  "remoteAccountNumber",
  "isPending",
  "isRecurring",
  "isSubscription",
  "excluded",
  "reason",
  "category",
  "subcategory",
] as const satisfies readonly (keyof Categorized)[];

const UPSERT = `
INSERT INTO transactions (${COLUMNS.join(", ")}, month)
VALUES (${COLUMNS.map(() => "?").join(", ")}, ?)
ON CONFLICT (id) DO UPDATE SET
  ${[...COLUMNS, "month"]
    .filter((key) => key !== "id")
    .map((key) => `${key} = excluded.${key}`)
    .join(", ")}
`;

export function rebuild(
  db: DatabaseSync,
  rows: Categorized[],
  balances: Balance[] = [],
): void {
  const stmt = db.prepare(UPSERT);
  const receipt = db.prepare("INSERT OR REPLACE INTO receipts VALUES (?, ?)");
  const balance = db.prepare(
    "INSERT OR REPLACE INTO balances VALUES (?, ?, ?, ?)",
  );
  db.exec("BEGIN");
  try {
    db.exec("DELETE FROM transactions");
    db.exec("DELETE FROM receipts");
    db.exec("DELETE FROM balances");
    for (const b of balances)
      balance.run(b.accountKey, b.account, b.balance, b.date);
    for (const row of rows) {
      if (row.receipt) receipt.run(row.id, JSON.stringify(row.receipt));
      stmt.run(
        row.id,
        row.accountKey,
        row.account,
        row.card ? 1 : 0,
        row.date,
        row.amount,
        row.description,
        row.counterparty,
        row.originalCounterparty ?? null,
        row.categorySource ?? null,
        row.country,
        row.bankCategory,
        row.bankSub,
        row.bankCategoryName,
        row.bankSubName,
        row.bankConfidence,
        row.typeText,
        row.remoteAccountNumber,
        row.isPending ? 1 : 0,
        row.isRecurring ? 1 : 0,
        row.isSubscription ? 1 : 0,
        row.excluded ? 1 : 0,
        row.reason,
        row.category,
        row.subcategory,
        row.date.slice(0, 7),
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export const queryBalances = (db: DatabaseSync): Balance[] =>
  db
    .prepare("SELECT accountKey, account, balance, date FROM balances")
    .all()
    .map((row) => ({ ...row }) as Balance);

// SB1 changes IDs on each fetch. Sort by content first to keep each day in a stable order.
const ORDER = "ORDER BY month, date, accountKey, amount, description, id";

export function queryRange(
  db: DatabaseSync,
  fromMonth: string,
  toMonth: string,
): Categorized[] {
  const rows = db
    .prepare(
      `SELECT ${COLUMNS.join(", ")}, receipt FROM transactions LEFT JOIN receipts ON txnId = id WHERE month >= ? AND month <= ? ${ORDER}`,
    )
    .all(fromMonth, toMonth) as unknown as Categorized[];
  for (const row of rows) {
    // SQLite returns objects with no prototype and stores flags as integers.
    Object.setPrototypeOf(row, Object.prototype);
    if (row.originalCounterparty === null) delete row.originalCounterparty;
    if (row.categorySource === null) delete row.categorySource;
    if (row.receipt) row.receipt = JSON.parse(row.receipt as unknown as string);
    else delete row.receipt;
    row.isPending = !!row.isPending;
    row.card = !!row.card;
    row.isRecurring = !!row.isRecurring;
    row.isSubscription = !!row.isSubscription;
    row.excluded = !!row.excluded;
  }
  return rows;
}
