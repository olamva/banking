import type { Recurring } from "../../core/recurring.ts";
import type { Categorized } from "../../core/types.ts";
import { categoryLabel, fmtDate, fmtNOK, fmtShortDate } from "./format.ts";
import { ExcludeIcon, Icon, TransactionsIcon } from "./icons.ts";
import { ItemBadges, Logo, approx, cadenceText } from "./SubscriptionParts.tsx";
import { Button } from "./ui/button.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "./ui/sheet.tsx";
import { cn } from "./ui/utils.ts";

export interface DetailProps {
  item: Recurring;
  onClose: () => void;
  onTransactions: (name: string) => void;
  onNot: (txn: Categorized) => void;
}

export const Detail = ({
  item,
  onClose,
  onTransactions,
  onNot,
}: DetailProps) => {
  const charges = item.charges.toReversed();
  const top = Math.max(...item.charges.map((c) => c.amount));
  const facts: [string, string][] = [
    [item.variable ? "Usual amount" : "Amount", approx(item)],
    ["Per month", fmtNOK(item.monthly)],
    ["Per year", fmtNOK(item.monthly * 12)],
    [
      item.active ? (item.late ? "Expected" : "Next charge") : "Status",
      item.active
        ? item.next
          ? fmtDate(item.next)
          : "No fixed date"
        : "Inactive",
    ],
    ["Since", fmtShortDate(item.first)],
    ["Paid in all", fmtNOK(item.paid)],
  ];
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md"
      >
        <SheetHeader className="gap-3 border-b pr-12">
          <div className="min-w-0">
            <SheetTitle className="flex flex-wrap items-center gap-2 text-lg font-semibold wrap-break-word">
              <Logo name={item.name} />
              {item.name}
              <ItemBadges item={item} />
            </SheetTitle>
            <SheetDescription className="mt-1 text-xs">
              {cadenceText(item)}, {categoryLabel(item.category)},{" "}
              {item.account}
            </SheetDescription>
          </div>
          <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-xs">
            {facts.map(([label, fact]) => (
              <div key={label} className="min-w-0">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium tabular-nums">{fact}</dd>
              </div>
            ))}
          </dl>
          {item.change && (
            <p className="text-xs">
              The price went from {fmtNOK(item.change.from)} to{" "}
              {fmtNOK(item.change.to)} on {fmtDate(item.change.date)}.
            </p>
          )}
          {item.late && (
            <p className="text-xs text-muted-foreground">
              The bank shows no charge on the expected date yet. A payment often
              arrives a few days late after a weekend or a holiday.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onTransactions(item.name)}
            >
              <Icon icon={TransactionsIcon} size={14} />
              Show transactions
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNot(item.latest)}
            >
              <Icon icon={ExcludeIcon} size={14} />
              Not recurring
            </Button>
          </div>
        </SheetHeader>
        <section className="p-4">
          <h3 className="mb-2 text-xs font-medium text-muted-foreground">
            {item.charges.length === 1
              ? "1 charge"
              : `${item.charges.length} charges`}
          </h3>
          <ul className="divide-y text-[13px]">
            {charges.map((c, i) => {
              const before = charges[i + 1]?.amount;
              const moved =
                before !== undefined && Math.abs(c.amount - before) >= 1;
              return (
                <li key={c.date} className="flex items-center gap-3 py-1.5">
                  <span className="w-28 shrink-0">{fmtShortDate(c.date)}</span>
                  <span className="h-1.5 min-w-0 flex-1 rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-foreground/30"
                      style={{ width: `${(c.amount / top) * 100}%` }}
                    />
                  </span>
                  <span
                    className={cn(
                      "w-24 shrink-0 text-right tabular-nums",
                      moved &&
                        !item.variable &&
                        (c.amount > before! ? "text-bad" : "text-good"),
                    )}
                  >
                    {fmtNOK(c.amount)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </SheetContent>
    </Sheet>
  );
};
