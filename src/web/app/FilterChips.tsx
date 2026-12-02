import { Fragment, type ReactNode } from "react";
import type { Filters, Group } from "../../core/select.ts";
import {
  AXES,
  clearFilters,
  groupsOf,
  matchesFilters,
  NO_FILTERS,
  pruneGroups,
  withGroupAt,
} from "../../core/select.ts";
import type { Categorized } from "../../core/types.ts";
import { AddGroup, Or } from "./FilterBar.tsx";
import type { AxisSpec, Scope } from "./FilterPanel.tsx";
import { CloseIcon, Icon } from "./icons.ts";
import { kept } from "./options.ts";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";

interface ChipProps {
  children: ReactNode;
}

const Chip = ({ children }: ChipProps) => (
  <Badge
    variant="secondary"
    className="h-8 max-w-full gap-0 overflow-visible rounded-full p-0 text-sm font-normal transition-colors has-[[data-chip=body]:hover]:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_6%)]"
  >
    {children}
  </Badge>
);

const CHIP_BODY =
  "h-full min-w-0 shrink justify-start gap-1 rounded-none py-0 pr-1 pl-3 font-normal hover:bg-transparent active:not-aria-[haspopup]:translate-y-0 dark:hover:bg-transparent";

interface XProps {
  label: string;
  onClick: () => void;
}

const X = ({ label, onClick }: XProps) => (
  <Button
    variant="ghost"
    size="icon-xs"
    aria-label={label}
    onClick={onClick}
    className="relative mr-1.5 size-5 rounded-full text-muted-foreground after:absolute after:-inset-2 hover:bg-foreground/10 dark:hover:bg-foreground/15"
  >
    <Icon icon={CloseIcon} size={12} />
  </Button>
);

interface AxisChipProps {
  spec: AxisSpec;
  filters: Filters;
  onFilters: (filters: Filters) => void;
  onEdit: () => void;
}

const AxisChip = ({ spec, filters, onFilters, onEdit }: AxisChipProps) => {
  const outKey = AXES[spec.axis];
  const inn = filters[spec.axis];
  const out = filters[outKey];
  const name = spec.fullLabel ?? ((v: string) => v);
  const words = [...inn, ...out].toSorted(
    (a, b) =>
      Number(out.includes(a)) - Number(out.includes(b)) ||
      kept(spec, a, out.includes(a)) - kept(spec, b, out.includes(b)),
  );
  const sep = (i: number) => (i === 0 ? "" : i < inn.length ? " or " : ", ");
  const not = (i: number) => i >= inn.length;
  const parts = words
    .map((v, i) => `${sep(i)}${not(i) ? "not " : ""}${name(v)}`)
    .join("");

  return (
    <Chip>
      <Button
        variant="ghost"
        data-chip="body"
        onClick={onEdit}
        aria-label={`${spec.name}: ${parts}. Edit`}
        className={CHIP_BODY}
      >
        <span className="text-muted-foreground">{spec.name}:</span>
        <span className="truncate">
          {words.slice(0, 2).map((v, i) => (
            <Fragment key={v}>
              {sep(i)}
              {not(i) && <span className="text-destructive">NOT </span>}
              {name(v)}
            </Fragment>
          ))}
          {words.length > 2 && ` +${words.length - 2}`}
        </span>
      </Button>
      <X
        label={`Remove every ${spec.name.toLowerCase()} filter`}
        onClick={() => onFilters({ ...filters, [spec.axis]: [], [outKey]: [] })}
      />
    </Chip>
  );
};

interface PlainChipProps {
  children: ReactNode;
  label: string;
  onRemove: () => void;
}

const PlainChip = ({ children, label, onRemove }: PlainChipProps) => (
  <Chip>
    <span className="min-w-0 truncate pr-1 pl-3">{children}</span>
    <X label={label} onClick={onRemove} />
  </Chip>
);

interface FilterChipsProps {
  specs: AxisSpec[];
  rows: Categorized[];
  filters: Filters;
  onFilters: (filters: Filters) => void;
  onEdit: (group: number, scope: Scope) => void;
}

export const FilterChips = ({
  specs,
  rows,
  filters,
  onFilters,
  onEdit,
}: FilterChipsProps) => {
  const only = (s: AxisSpec, g: Group): Filters => ({
    ...NO_FILTERS,
    [s.axis]: g[s.axis],
    [AXES[s.axis]]: g[AXES[s.axis]],
  });
  const groups = groupsOf(filters)
    .map((g, i) => ({
      i,
      g,
      axes: specs
        .filter((s) => g[s.axis].length + g[AXES[s.axis]].length > 0)
        .map((s) => ({
          s,
          n: rows.filter((t) => matchesFilters(t, only(s, g))).length,
        }))
        .toSorted((a, b) => a.n - b.n)
        .map(({ s }) => s),
    }))
    .filter(({ axes }) => axes.length > 0);
  const chips = groups.reduce((n, { axes }) => n + axes.length, 0);
  const count =
    chips + Number(filters.showExcluded) + Number(filters.withReceipt);
  if (count === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {groups.map(({ i, g, axes }, at) => (
        <Fragment key={i}>
          {at > 0 && <Or />}
          {axes.map((spec) => (
            <AxisChip
              key={spec.axis}
              spec={spec}
              filters={g}
              onFilters={(next) =>
                onFilters(pruneGroups(withGroupAt(filters, i, next)))
              }
              onEdit={() => onEdit(i, spec.axis)}
            />
          ))}
        </Fragment>
      ))}
      {chips > 0 && (
        <AddGroup onClick={() => onEdit(filters.or.length + 1, "home")} />
      )}
      {filters.showExcluded && (
        <PlainChip
          label="Hide internal transfers"
          onRemove={() => onFilters({ ...filters, showExcluded: false })}
        >
          Internal transfers shown
        </PlainChip>
      )}
      {filters.withReceipt && (
        <PlainChip
          label="Show transactions without a receipt"
          onRemove={() => onFilters({ ...filters, withReceipt: false })}
        >
          With receipts
        </PlainChip>
      )}
      {count > 1 && (
        <Button
          variant="ghost"
          onClick={() => onFilters(clearFilters(filters))}
          className="shrink-0 text-muted-foreground"
        >
          Clear all
        </Button>
      )}
    </div>
  );
};
