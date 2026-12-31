import { useState } from "react";
import {
  CATEGORY_VALUED,
  isMapFile,
  type RuleFile,
} from "../../core/ruleFiles.ts";
import type { Categorized } from "../../core/types.ts";
import { CategoryInput } from "./CategoryInput.tsx";
import type { RulesApi } from "./data.ts";
import { CloseIcon, Icon } from "./icons.ts";
import { MatchNote } from "./MatchNote.tsx";
import { Button } from "./ui/button.tsx";
import { Input } from "./ui/input.tsx";
import { Textarea } from "./ui/textarea.tsx";

export const KEY_LABEL: Record<RuleFile, string> = {
  categories: "Pattern",
  giro: "Pattern",
  payees: "Pattern",
  branches: "Pattern",
  countries: "Pattern",
  items: "Pattern",
  "item-categories": "Pattern",
  prices: "Pattern",
  labels: "Slug",
  logos: "Payee",
  budgets: "Category",
  trips: "Transaction",
  family: "Name or account number",
  subscriptions: "Pattern",
  "not-subscriptions": "Pattern",
};

export const VALUE_LABEL: Record<RuleFile, string> = {
  categories: "category/sub",
  giro: "category/sub",
  payees: "Name",
  branches: "Branch",
  countries: "Country",
  items: "Name",
  "item-categories": "category/sub",
  prices: "Item",
  labels: "Name",
  logos: "Website or image link",
  budgets: "Kroner per month",
  trips: "Trip start or none",
  family: "",
  subscriptions: "",
  "not-subscriptions": "",
};

export const FIELD = "min-h-8 py-1.5 text-sm leading-5";

export const CELL =
  "h-auto min-h-0 rounded-md border-transparent bg-transparent px-2 py-1 text-[13px] leading-5 hover:border-input focus-visible:bg-background md:text-[13px] dark:bg-transparent dark:focus-visible:bg-background";

interface RemoveButtonProps {
  onClick: () => void;
  disabled: boolean;
  label: string;
  size: number;
}

export const RemoveButton = ({
  onClick,
  disabled,
  label,
  size,
}: RemoveButtonProps) => (
  <Button
    type="button"
    variant="ghost"
    size={size < 14 ? "icon-xs" : "icon-sm"}
    onClick={onClick}
    disabled={disabled}
    aria-label={`Remove ${label}`}
    className="text-muted-foreground hover:text-destructive"
  >
    <Icon icon={CloseIcon} size={size} />
  </Button>
);

// A pattern is longer than its box, and an input hides the rest of it behind a
// sideways scroll. A textarea wraps, and `field-sizing: content` gives it the
// height that the wrapped text needs. Enter keeps the meaning it has on an
// input: it submits the form, or it commits the field through the blur.
export const PatternField = ({
  className = "",
  onChange,
  onKeyDown,
  ...props
}: React.ComponentProps<"textarea">) => (
  <Textarea
    rows={1}
    spellCheck={false}
    onChange={(e) => {
      // A pasted line break reaches a textarea. An input drops it, and a rule
      // holds one line.
      e.currentTarget.value = e.currentTarget.value.replace(/[\r\n]+/g, " ");
      onChange?.(e);
    }}
    onKeyDown={(e) => {
      if (e.key !== "Enter") return onKeyDown?.(e);
      e.preventDefault();
      const form = e.currentTarget.form;
      if (form) form.requestSubmit();
      else e.currentTarget.blur();
    }}
    className={`min-h-0 resize-none wrap-anywhere ${className}`}
    {...props}
  />
);

interface EntryProps {
  file: RuleFile;
  entryKey: string;
  value: string | null;
  rules: RulesApi;
}

export const rowsFor = (map: boolean): string =>
  `sm:grid sm:items-center sm:gap-2 ${
    map ? "sm:grid-cols-[1.4fr_1fr_auto]" : "sm:grid-cols-[1fr_auto]"
  }`;

export const Entry = ({ file, entryKey, value, rules }: EntryProps) => (
  <li
    className={`flex flex-wrap items-center gap-2 border-b py-1 last:border-0 ${rowsFor(value !== null)}`}
  >
    <PatternField
      key={entryKey}
      defaultValue={entryKey}
      aria-label={KEY_LABEL[file]}
      onBlur={(e) => {
        const next = e.target.value.trim();
        if (next && next !== entryKey)
          rules.save(file, next, value ?? undefined, entryKey);
      }}
      className={`${CELL} flex-1 basis-40 font-mono`}
    />
    {value !== null && (
      <Input
        key={`${entryKey}=${value}`}
        defaultValue={value}
        aria-label={VALUE_LABEL[file]}
        onBlur={(e) => {
          const next = e.target.value.trim();
          if (next && next !== value) rules.save(file, entryKey, next);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className={`${CELL} flex-1 basis-40 text-muted-foreground`}
      />
    )}
    <RemoveButton
      onClick={() => rules.remove(file, entryKey)}
      disabled={rules.busy}
      label={entryKey}
      size={14}
    />
  </li>
);

interface AddFormProps {
  file: RuleFile;
  rules: RulesApi;
  txns: Categorized[];
  haystacks: string[];
  pairs: string[];
}

export const AddForm = ({
  file,
  rules,
  txns,
  haystacks,
  pairs,
}: AddFormProps) => {
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const map = isMapFile(file);
  const ready = key.trim() !== "" && (!map || value.trim() !== "");

  return (
    <form
      className="mb-4 flex flex-col gap-2 border-b pb-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        rules.save(file, key.trim(), map ? value.trim() : undefined);
        setKey("");
        setValue("");
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <PatternField
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={KEY_LABEL[file]}
          aria-label={KEY_LABEL[file]}
          className={`${FIELD} flex-1 basis-40 font-mono`}
        />
        {map &&
          (CATEGORY_VALUED.has(file) ? (
            <CategoryInput
              value={value}
              pairs={pairs}
              label={VALUE_LABEL[file]}
              onChange={setValue}
              className={FIELD}
            />
          ) : (
            <Input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={VALUE_LABEL[file]}
              aria-label={VALUE_LABEL[file]}
              className={`${FIELD} flex-1 basis-40`}
            />
          ))}
        <Button type="submit" disabled={!ready || rules.busy}>
          Add
        </Button>
      </div>
      {file !== "items" && (
        <MatchNote pattern={key} txns={txns} haystacks={haystacks} />
      )}
    </form>
  );
};
