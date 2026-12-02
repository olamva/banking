import { useEffect, useMemo, useState } from "react";
import { compileRule } from "../../core/match.ts";
import { plural } from "../../core/plural.ts";
import { merchantOf } from "../../core/select.ts";
import type { Categorized } from "../../core/types.ts";
import { AMOUNT_SIZE_EXACT, DataTable } from "./DataTable.tsx";
import { useAccountCell } from "./Transactions.tsx";
import {
  categoryColor,
  fmtShortDate,
  fmtNOKExact,
  rowLabel,
  shortDateSizes,
} from "./format.ts";
import { ErrorIcon, Icon, InfoIcon, LoadingIcon } from "./icons.ts";
import { TxnDialog } from "./TxnDialog.tsx";
import { Button } from "./ui/button.tsx";

interface MatchNoteProps {
  pattern: string;
  txns: Categorized[];
  haystacks: string[];
}

interface MatchTableProps {
  txns: Categorized[];
  loading: boolean;
}

export const MatchTable = ({ txns, loading }: MatchTableProps) => {
  const [selected, setSelected] = useState<Categorized | null>(null);
  const accountCell = useAccountCell(txns);

  return (
    <div
      className={`mt-2 transition-opacity ${loading ? "pointer-events-none opacity-70" : ""}`}
    >
      <DataTable
        list
        onRow={(i) => setSelected(txns[i] ?? null)}
        columns={[
          {
            label: "Date",
            min: true,
            sizer: shortDateSizes(txns.map((t) => t.date)),
            phone: "meta",
          },
          { label: "Merchant / description", phone: "title" },
          {
            label: "Category",
            min: true,
            sizer: [
              ...new Set(txns.map((t) => rowLabel(t.category, t.subcategory))),
            ],
            phone: "meta",
          },
          { label: "Account", min: true, phone: "aside" },
          {
            label: "Amount",
            num: true,
            min: true,
            sizer: AMOUNT_SIZE_EXACT,
            phone: "end",
          },
        ]}
        rows={txns.map((txn) => [
          fmtShortDate(txn.date),
          merchantOf(txn),
          <span style={{ color: categoryColor(txn.category) }}>
            {rowLabel(txn.category, txn.subcategory)}
          </span>,
          accountCell(txn),
          <span className="font-semibold">{fmtNOKExact(txn.amount)}</span>,
        ])}
      />
      {selected && (
        <TxnDialog txn={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
};

// What the pattern claims, before it is saved. A regex that reads as narrow and
// matches four hundred rows is the failure this exists to catch.
const PatternMatchNote = ({ pattern, txns, haystacks }: MatchNoteProps) => {
  const [checkedPattern, setCheckedPattern] = useState(pattern);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setCheckedPattern(pattern), 300);
    return () => window.clearTimeout(timer);
  }, [pattern]);

  const result = useMemo(() => {
    if (!checkedPattern.trim()) return null;
    try {
      const rule = compileRule(checkedPattern, "pattern");
      return {
        matches: txns.filter((t, i) => rule.matches(t, haystacks[i])),
        error: null,
      };
    } catch (e) {
      return {
        matches: [],
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }, [checkedPattern, haystacks, txns]);

  if (!pattern.trim()) return null;
  const loading = pattern !== checkedPattern || !result;
  const matches = result?.matches ?? [];
  return (
    <div
      aria-busy={loading}
      className={result?.error ? "text-destructive" : "text-muted-foreground"}
    >
      <div className="flex items-start gap-1.5 text-xs">
        <Icon
          icon={loading ? LoadingIcon : result?.error ? ErrorIcon : InfoIcon}
          size={12}
          className={`mt-px shrink-0 ${loading ? "animate-spin" : ""}`}
        />
        {loading
          ? "Checking matches…"
          : (result?.error ??
            `Matches ${plural(matches.length, "transaction")} on record.`)}
      </div>
      {!loading && !result?.error && matches.length > 0 && (
        <Button
          type="button"
          variant="link"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="mt-1 ml-4.5 h-auto rounded-none p-0 text-xs text-foreground underline-offset-2"
        >
          {open ? "Hide" : "Show"} matching transactions
        </Button>
      )}
      {open && <MatchTable txns={matches} loading={loading} />}
    </div>
  );
};

export const MatchNote = (props: MatchNoteProps) =>
  props.txns.some((t) => t.originalCounterparty === undefined) ? (
    <p className="text-xs text-muted-foreground">
      Rebuild saved transactions to preview matches.
    </p>
  ) : (
    <PatternMatchNote {...props} />
  );
