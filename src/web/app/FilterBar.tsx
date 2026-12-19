import { Fragment } from "react";
import { topCategory } from "../../core/items.ts";
import type { Filters, Group } from "../../core/select.ts";
import {
  AXES,
  emptyGroup,
  NO_GROUP,
  groupsOf,
  NO_COUNTRY,
} from "../../core/select.ts";
import { FilterPanel, type AxisSpec, type Scope } from "./FilterPanel.tsx";
import { categoryTerms } from "../../core/search.ts";
import { categoryLabel, pairLabel, treeLabel } from "./format.ts";
import { FilterIcon, Icon } from "./icons.ts";
import type { useFilterOptions } from "./options.ts";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover.tsx";
import { Switch } from "./ui/switch.tsx";
import { ToggleGroup, ToggleGroupItem } from "./ui/toggle-group.tsx";
import { cn } from "./ui/utils.ts";

export type View =
  | "transactions"
  | "overview"
  | "accounts"
  | "items"
  | "recurring"
  | "budgets"
  | "trips"
  | "settings";

interface SwitchFieldProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}

export const SwitchField = ({
  label,
  checked,
  onChange,
  className,
}: SwitchFieldProps) => (
  <label
    className={cn(
      "inline-flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-2.5 text-sm whitespace-nowrap hover:bg-muted dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
      className,
    )}
  >
    <Switch checked={checked} onCheckedChange={onChange} />
    {label}
  </label>
);

type Options = ReturnType<typeof useFilterOptions>;

const recurringLabel = (k: string) =>
  k === "bill" ? "Bills" : "Subscriptions";

export const axisSpecs = (o: Options): AxisSpec[] => {
  const subsOf = (category: string) =>
    o.subcategories.filter(
      (pair) => pair.slice(0, pair.indexOf("/")) === category,
    );
  const country = (c: string) => (c === NO_COUNTRY ? "No country" : c);
  const tree = (c: string) => treeLabel(c, subsOf(c));
  const specs: Omit<AxisSpec, "uses" | "total">[] = [
    {
      axis: "categories",
      name: "Category",
      plural: "Categories",
      options: o.categories.toSorted((a, b) => tree(a).localeCompare(tree(b))),
      label: tree,
      fullLabel: (c) =>
        c.includes("/")
          ? `${categoryLabel(c.slice(0, c.indexOf("/")))} › ${pairLabel(c)}`
          : tree(c),
      subs: subsOf,
      subLabel: pairLabel,
      terms: categoryTerms,
    },
    {
      axis: "merchants",
      name: "Merchant",
      plural: "Merchants",
      options: o.merchants,
      people: o.people,
    },
    { axis: "items", name: "Item", plural: "Items", options: o.items },
    {
      axis: "kinds",
      name: "Item category",
      plural: "Item categories",
      options: o.kinds,
      fullLabel: (k) => k.replace("/", " › "),
      subs: (top) => o.kindPairs.filter((p) => topCategory(p) === top),
      subLabel: (k) => k.slice(k.indexOf("/") + 1),
    },
    {
      axis: "accounts",
      name: "Account",
      plural: "Accounts",
      options: o.accounts,
    },
    {
      axis: "countries",
      name: "Country",
      plural: "Countries",
      options: o.countries,
      label: country,
      fullLabel: country,
    },
    {
      axis: "recurring",
      name: "Recurring",
      plural: "Recurring charges",
      options: o.recurring,
      label: recurringLabel,
      fullLabel: recurringLabel,
    },
    { axis: "trips", name: "Trip", plural: "Trips", options: o.trips },
  ];
  return specs.map((s) => ({ ...s, uses: o.uses[s.axis], total: o.total }));
};

interface FilterButtonProps {
  specs: AxisSpec[];
  filters: Filters;
  onFilters: (filters: Filters) => void;
  scope: Scope | null;
  onScope: (scope: Scope | null) => void;
  matching: number;
  noun: string;
  count: number;
  deposit: boolean;
  toggles: boolean;
  group: number;
  groups: string[];
  onGroup: (group: number) => void;
}

export const groupLabels = (
  specs: AxisSpec[],
  f: Filters,
  editing: number,
): string[] =>
  [...groupsOf(f), ...(editing > f.or.length ? [NO_GROUP] : [])].map((g) =>
    groupLabel(specs, g),
  );

const groupLabel = (specs: AxisSpec[], g: Group) =>
  specs
    .flatMap((s) => {
      const name = (v: string) =>
        s.subs && s.subLabel && v.includes("/")
          ? s.subLabel(v)
          : (s.label ?? s.fullLabel ?? ((x: string) => x))(v);
      return [
        ...g[s.axis].map(name),
        ...g[AXES[s.axis]].map((v) => `not ${name(v)}`),
      ];
    })
    .join(", ") || "New group";

export const Or = () => (
  <span className="px-0.5 text-xs font-medium text-muted-foreground uppercase">
    or
  </span>
);

export const AddGroup = ({
  onClick,
  disabled,
  className,
}: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) => (
  <Button
    variant="outline"
    disabled={disabled}
    onClick={onClick}
    className={cn(
      "shrink-0 rounded-full border-dashed px-3 font-normal text-muted-foreground",
      className,
    )}
  >
    Also include…
  </Button>
);

const GroupStrip = ({
  group,
  labels,
  onGroup,
  canAdd,
}: {
  group: number;
  labels: string[];
  onGroup: (group: number) => void;
  canAdd: boolean;
}) => (
  <div className="flex flex-wrap items-center gap-1 border-b p-1.5">
    {labels.length > 1 && (
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        spacing={1}
        value={String(group)}
        onValueChange={(v) => v && onGroup(Number(v))}
        aria-label="Edit group"
        className="w-auto min-w-0 flex-wrap"
      >
        {labels.map((label, i) => (
          <Fragment key={i}>
            {i > 0 && <Or />}
            <ToggleGroupItem
              value={String(i)}
              className="max-w-44 min-w-0 shrink rounded-full px-2.5 text-xs font-normal pointer-coarse:h-9"
            >
              <span className="truncate">{label}</span>
            </ToggleGroupItem>
          </Fragment>
        ))}
      </ToggleGroup>
    )}
    <AddGroup
      disabled={!canAdd}
      onClick={() => onGroup(labels.length)}
      className="h-7 text-xs pointer-coarse:h-9"
    />
  </div>
);

export const FilterButton = ({
  specs,
  filters,
  onFilters,
  scope,
  onScope,
  matching,
  noun,
  count,
  deposit,
  toggles,
  group,
  groups,
  onGroup,
}: FilterButtonProps) => {
  const filled = !emptyGroup(filters);
  if (specs.length === 0) return null;
  return (
    <Popover
      open={scope !== null}
      onOpenChange={(open) => onScope(open ? "home" : null)}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label={count ? `Filter, ${count} active` : "Filter"}
          className="relative shrink-0 after:absolute after:inset-x-0 after:-inset-y-1.5"
        >
          <Icon icon={FilterIcon} size={15} />
          Filter
          {count > 0 && (
            <Badge className="h-4.5 min-w-4.5 px-1 tabular-nums">{count}</Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={12}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="max-h-[min(34rem,var(--radix-popover-content-available-height))] w-[min(22rem,calc(100vw-1.5rem))] gap-0 overflow-hidden p-0"
      >
        {(groups.length > 1 || filled) && (
          <GroupStrip
            group={group}
            labels={groups}
            onGroup={onGroup}
            canAdd={filled}
          />
        )}
        {scope && (
          <FilterPanel
            key={group}
            specs={specs}
            filters={filters}
            onFilters={onFilters}
            scope={scope}
            onScope={onScope}
            matching={matching}
            noun={noun}
            active={count > 0}
            deposit={deposit}
            toggles={toggles}
          />
        )}
      </PopoverContent>
    </Popover>
  );
};

export const activeCount = (specs: AxisSpec[], f: Filters) =>
  groupsOf(f).reduce(
    (n, g) =>
      specs.reduce((m, s) => m + g[s.axis].length + g[AXES[s.axis]].length, n),
    0,
  ) +
  Number(f.showExcluded) +
  Number(f.withReceipt);
