import { useState } from "react";
import { pairLabel } from "./format.ts";
import { DropdownIcon, Icon } from "./icons.ts";
import { Button } from "./ui/button.tsx";
import { Input } from "./ui/input.tsx";
import { Popover, PopoverAnchor, PopoverContent } from "./ui/popover.tsx";
import { cn } from "./ui/utils.ts";

interface CategoryInputProps {
  value: string;
  pairs: string[];
  label: string;
  className: string;
  dropUp?: boolean;
  onChange: (value: string) => void;
  onCommit?: (value: string) => void;
}

export const CategoryInput = ({
  value,
  pairs,
  label,
  className,
  dropUp = false,
  onChange,
  onCommit,
}: CategoryInputProps) => {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const q = value.trim().toLowerCase();
  const shown = pairs
    .filter(
      (p) =>
        !q ||
        p.toLowerCase().includes(q) ||
        pairLabel(p).toLowerCase().includes(q),
    )
    .slice(0, 50);
  const choose = (next: string) => {
    onChange(next);
    onCommit?.(next);
    setOpen(false);
  };

  return (
    <Popover open={open && shown.length > 0}>
      <PopoverAnchor asChild>
        <div className="relative min-w-0 flex-1 basis-40">
          <Input
            value={value}
            aria-label={label}
            placeholder={label}
            role="combobox"
            aria-expanded={open}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              onChange(e.target.value);
              setActive(0);
              setOpen(true);
            }}
            onBlur={(e) => {
              setOpen(false);
              onCommit?.(e.target.value.trim());
            }}
            onKeyDown={(e) => {
              if (
                shown.length > 0 &&
                (e.key === "ArrowDown" || e.key === "ArrowUp")
              ) {
                e.preventDefault();
                const by = e.key === "ArrowDown" ? 1 : -1;
                setActive((active + by + shown.length) % shown.length);
              } else if (e.key === "Enter") {
                e.preventDefault();
                const selected = shown[active];
                if (selected) choose(selected);
                else e.currentTarget.blur();
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            className={cn(className, "w-full pr-7")}
          />
          <Icon
            icon={DropdownIcon}
            size={14}
            className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        side={dropUp ? "top" : "bottom"}
        align="start"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="max-h-72 w-(--radix-popover-trigger-width) min-w-56 gap-0 overflow-y-auto p-1"
      >
        {shown.map((pair, i) => (
          <Button
            key={pair}
            type="button"
            variant="ghost"
            ref={
              i === active
                ? (el) => el?.scrollIntoView({ block: "nearest" })
                : undefined
            }
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(pair)}
            className={cn(
              "h-auto w-full flex-col items-stretch justify-start gap-0 rounded-md px-2 py-1.5 text-left text-xs font-normal",
              i === active && "bg-muted",
            )}
          >
            <span className="block truncate font-mono">{pair}</span>
            <span className="block truncate text-muted-foreground">
              {pairLabel(pair)}
            </span>
          </Button>
        ))}
      </PopoverContent>
    </Popover>
  );
};
