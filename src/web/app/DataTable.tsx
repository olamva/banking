import {
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { DataList } from "./DataList.tsx";
import { fmtNOK, fmtNOKExact } from "./format.ts";
import { highlighting } from "./highlighting.ts";
import { Icon, SortAscIcon, SortDescIcon, SortableIcon } from "./icons.ts";
import { Sizer } from "./Sizer.tsx";
import { Button } from "./ui/button.tsx";
import { cn } from "./ui/utils.ts";

export const AMOUNT_SIZE = [fmtNOK(-100000)];
export const AMOUNT_SIZE_EXACT = [fmtNOKExact(-100000.5)];

export interface Column {
  label: string;
  header?: ReactNode;
  num?: boolean;
  sizer?: string[];
  min?: boolean;
  onClick?: () => void;
  sort?: "asc" | "desc" | null;
  className?: string;
  phone?: "lead" | "title" | "end" | "meta" | "labeled" | "aside";
}

const SortHeader = ({ c }: { c: Column }) => (
  <Button
    variant="ghost"
    size="xs"
    onClick={c.onClick}
    className="h-auto px-0 text-muted-foreground hover:bg-transparent dark:hover:bg-transparent"
  >
    {c.label}
    <Icon
      icon={
        c.sort === "asc"
          ? SortAscIcon
          : c.sort === "desc"
            ? SortDescIcon
            : SortableIcon
      }
      className={cn(!c.sort && "opacity-40")}
    />
  </Button>
);

export interface DataTableProps {
  columns: Column[];
  rows: ReactNode[][];
  scroll?: boolean;
  onRow?: (index: number) => void;
  rowClassName?: (index: number) => string;
  list?: boolean;
  controls?: ReactNode;
  start?: ReactNode;
  group?: {
    of: (index: number) => string;
    label: (key: string) => ReactNode;
    total: (indices: number[]) => ReactNode;
    lead?: (key: string, indices: number[]) => ReactNode;
  };
}

const WINDOW_OVER = 80;
const OVERSCAN = 12;
const VIEWPORT = 460;

const phoneQuery = window.matchMedia("(max-width: 639px)");
const usePhone = () =>
  useSyncExternalStore(
    (change) => {
      phoneQuery.addEventListener("change", change);
      return () => phoneQuery.removeEventListener("change", change);
    },
    () => phoneQuery.matches,
  );

const WideTable = ({
  columns,
  rows,
  scroll,
  onRow,
  rowClassName,
}: DataTableProps) => {
  const [scrollTop, setScrollTop] = useState(0);
  const [rowH, setRowH] = useState(32);
  const probe = useRef<HTMLTableRowElement>(null);
  const box = useRef<HTMLDivElement>(null);

  const windowed = !!scroll && rows.length > WINDOW_OVER;

  useLayoutEffect(() => {
    const h = probe.current?.getBoundingClientRect().height;
    if (h && Math.abs(h - rowH) > 0.5) setRowH(h);
    const t = box.current?.scrollTop ?? 0;
    if (t !== scrollTop) setScrollTop(t);
  });

  const top = Math.min(scrollTop, Math.max(0, rows.length * rowH - VIEWPORT));
  const first = windowed ? Math.max(0, Math.floor(top / rowH) - OVERSCAN) : 0;
  const last = windowed
    ? Math.min(rows.length, Math.ceil((top + VIEWPORT) / rowH) + OVERSCAN)
    : rows.length;

  const spacer = (h: number) =>
    h > 0 ? (
      <tr aria-hidden style={{ height: h }}>
        <td colSpan={columns.length} className="p-0" />
      </tr>
    ) : null;

  const align = (c: Column | undefined) =>
    cn(
      "px-2 first:pl-0 last:pr-0",
      c?.num ? "text-right" : "text-left",
      c?.min && "w-px whitespace-nowrap",
      c?.className,
    );

  return (
    <div
      ref={box}
      onScroll={
        windowed ? (e) => setScrollTop(e.currentTarget.scrollTop) : undefined
      }
      className={cn(
        "overflow-x-auto",
        scroll && "max-h-115 overflow-y-auto pr-2",
      )}
    >
      <table className="w-full border-separate border-spacing-0 text-[13px] tabular-nums">
        <thead className={cn(scroll && "sticky top-0 z-10")}>
          <tr>
            {columns.map((c) => (
              <th
                key={c.label}
                aria-sort={
                  c.sort
                    ? c.sort === "asc"
                      ? "ascending"
                      : "descending"
                    : undefined
                }
                className={cn(
                  "h-8 border-b bg-background text-xs font-medium text-muted-foreground",
                  align(c),
                )}
              >
                {c.sizer && <Sizer of={c.sizer} />}
                {c.onClick ? <SortHeader c={c} /> : (c.header ?? c.label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {spacer(first * rowH)}
          {rows.slice(first, last).map((row, i) => (
            <tr
              key={first + i}
              ref={i === 0 ? probe : undefined}
              onClick={onRow && ((e) => !highlighting(e) && onRow(first + i))}
              className={cn(
                "transition-colors hover:bg-muted/60",
                onRow && "cursor-pointer",
                rowClassName?.(first + i),
              )}
            >
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={cn(
                    "h-8 border-b border-border/70 py-1 whitespace-nowrap",
                    align(columns[j]),
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          {spacer((rows.length - last) * rowH)}
        </tbody>
      </table>
    </div>
  );
};

export const DataTable = (props: DataTableProps) => {
  const phone = usePhone();
  return (props.list || phone) &&
    props.columns.some((c) => c.phone === "title") ? (
    <DataList {...props} />
  ) : (
    <WideTable {...props} />
  );
};
