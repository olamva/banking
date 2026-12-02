import { useMemo, useState } from "react";
import { payeePattern } from "../../core/bulkRules.ts";
import { haystackOf, ruleKey } from "../../core/match.ts";
import {
  CATEGORY_VALUED,
  isMapFile,
  type RuleFile,
} from "../../core/ruleFiles.ts";
import type { Categorized } from "../../core/types.ts";
import type { RulesApi } from "./data.ts";
import { fmtNOKExact, fmtShortDate } from "./format.ts";
import { Checkbox } from "./ui/checkbox.tsx";
import { BackIcon, Icon } from "./icons.ts";
import { CategoryInput } from "./CategoryInput.tsx";
import { MatchNote } from "./MatchNote.tsx";
import { FIELD, PatternField, VALUE_LABEL } from "./RuleFields.tsx";
import { RULE_LABEL, RULE_NOTE } from "./ruleMeta.ts";
import { Button } from "./ui/button.tsx";
import { Input } from "./ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog.tsx";

const suggestPattern = (t: Categorized, file: RuleFile): string =>
  (file === "categories" && payeePattern(t)) ||
  (t.description.split(",")[0] ?? t.description).trim().toLowerCase();

export interface FileDialogProps {
  txn: Categorized;
  file: RuleFile;
  rules: RulesApi;
  txns: Categorized[];
  pairs: string[];
  onClose: () => void;
}

const PatternDialog = ({
  txn,
  file,
  rules,
  txns,
  pairs,
  onClose,
}: FileDialogProps) => {
  const [pattern, setPattern] = useState(() => suggestPattern(txn, file));
  const map = isMapFile(file);
  const [value, setValue] = useState(() => {
    if (CATEGORY_VALUED.has(file))
      return txn.subcategory
        ? `${txn.category}/${txn.subcategory}`
        : txn.category;
    if (file === "payees") return txn.counterparty ?? "";
    if (file === "countries") return txn.country ?? "";
    return "";
  });
  const [type, setType] = useState("");
  const [direction, setDirection] = useState("any");
  const [account, setAccount] = useState("");
  const [once, setOnce] = useState(false);
  const key =
    file === "categories"
      ? ruleKey({
          pattern: pattern.trim(),
          type: type.trim() || undefined,
          direction:
            direction === "any" ? undefined : (direction as "in" | "out"),
          account: account.trim() || undefined,
          date: once ? txn.date : undefined,
          amount: once ? txn.amount.toFixed(2) : undefined,
        })
      : pattern.trim();
  const haystacks = useMemo(() => txns.map(haystackOf), [txns]);
  const ready = pattern.trim() !== "" && (!map || value.trim() !== "");

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-2xl">
        <form
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!ready) return;
            rules.save(file, key, map ? value.trim() : undefined);
            onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{RULE_LABEL[file]}</DialogTitle>
            <DialogDescription className="text-xs">
              {RULE_NOTE[file]}
            </DialogDescription>
          </DialogHeader>

          <label className="flex flex-col gap-1.5 text-xs font-medium">
            Pattern
            <PatternField
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              className={`${FIELD} font-mono font-normal`}
            />
          </label>
          {file === "categories" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1.5 text-xs font-medium">
                Payment type
                <Input
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  placeholder={txn.typeText ?? "Any"}
                  className={`${FIELD} font-mono font-normal`}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium">
                Direction
                <Select value={direction} onValueChange={setDirection}>
                  <SelectTrigger className="w-full font-normal">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="any">Any</SelectItem>
                      <SelectItem value="out">Money out</SelectItem>
                      <SelectItem value="in">Money in</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium">
                Recipient account
                <Input
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  placeholder={txn.remoteAccountNumber ?? "Any"}
                  className={`${FIELD} font-mono font-normal`}
                />
              </label>
              <label className="flex items-center gap-2 text-xs font-medium sm:col-span-3">
                <Checkbox
                  checked={once}
                  onCheckedChange={(c) => setOnce(c === true)}
                />
                Only this transaction
                <span className="font-normal text-muted-foreground tabular-nums">
                  {fmtShortDate(txn.date)} · {fmtNOKExact(txn.amount)}
                </span>
              </label>
            </div>
          )}
          <MatchNote pattern={key} txns={txns} haystacks={haystacks} />

          {map && (
            <label className="flex flex-col gap-1.5 text-xs font-medium [&>div]:basis-auto">
              {VALUE_LABEL[file]}
              {CATEGORY_VALUED.has(file) ? (
                <CategoryInput
                  value={value}
                  pairs={pairs}
                  label={VALUE_LABEL[file]}
                  onChange={setValue}
                  className={`${FIELD} font-normal`}
                  dropUp
                />
              ) : (
                <Input
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className={`${FIELD} font-normal`}
                />
              )}
            </label>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              <Icon icon={BackIcon} size={14} />
              Back
            </Button>
            <Button type="submit" disabled={!ready}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export const FileDialog = PatternDialog;
