import type { Axis } from "../../core/select.ts";
import type { View } from "./FilterBar.tsx";
import { SearchBox } from "./SearchBox.tsx";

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
  subscriptions: {
    hidden: new Set(["items", "kinds"]),
    search: "Search merchants",
    period: false,
    toggles: false,
    deposit: false,
  },
  balances: {
    hidden: new Set([
      "categories",
      "merchants",
      "items",
      "kinds",
      "countries",
      "recurring",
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
    toggles: true,
    deposit: true,
  },
  settings: {
    hidden: new Set(),
    search: null,
    period: false,
    toggles: false,
    deposit: false,
  },
};

interface PageSearchProps {
  hint: string | null;
  value: string;
  onChange: (value: string) => void;
}

export const PageSearch = ({ hint, value, onChange }: PageSearchProps) =>
  hint && (
    <SearchBox
      hotkey
      value={value}
      onChange={onChange}
      placeholder={hint}
      className="max-sm:order-last max-sm:basis-full sm:w-64 lg:w-80"
    />
  );
