import { axisPairs, type Axis } from "../../core/select.ts";
import type { View } from "./FilterBar.tsx";

export type Page = {
  hidden: ReadonlySet<Axis>;
  search: string | null;
  period: boolean;
  toggles: boolean;
  deposit: boolean;
};

const MIXED = "Search merchants and items";

export const PAGE: Record<View, Page> = {
  transactions: {
    hidden: new Set(),
    search: MIXED,
    period: true,
    toggles: true,
    deposit: false,
  },
  overview: {
    hidden: new Set(),
    search: MIXED,
    period: true,
    toggles: true,
    deposit: true,
  },
  accounts: {
    hidden: new Set([
      "categories",
      "merchants",
      "items",
      "kinds",
      "countries",
      "recurring",
      "trips",
    ]),
    search: null,
    period: true,
    toggles: false,
    deposit: false,
  },
  items: {
    hidden: new Set(["recurring"]),
    search: "Search items and stores",
    period: true,
    toggles: false,
    deposit: true,
  },
  recurring: {
    hidden: new Set(["items", "kinds", "trips"]),
    search: "Search subscriptions and bills",
    period: false,
    toggles: false,
    deposit: false,
  },
  budgets: {
    hidden: new Set([
      "categories",
      "merchants",
      "items",
      "kinds",
      "countries",
      "recurring",
      "trips",
    ]),
    search: null,
    period: true,
    toggles: false,
    deposit: false,
  },
  trips: {
    hidden: new Set(axisPairs().map(([axis]) => axis)),
    search: null,
    period: false,
    toggles: false,
    deposit: false,
  },
  settings: {
    hidden: new Set(),
    search: null,
    period: false,
    toggles: false,
    deposit: false,
  },
};
