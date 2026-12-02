import type { Dispatch, SetStateAction } from "react";
import {
  clearFilters,
  todayOslo,
  type Filters,
  type PeriodKind,
} from "../../core/select.ts";
import { VIEWS, VIEW_LABEL } from "./AppSidebar.tsx";
import { GROUP_SHORTCUT } from "./chartGroup.ts";
import { THEMES, setTheme, type Refresh, type Theme } from "./data.ts";
import type { View } from "./FilterBar.tsx";
import type { Scope } from "./FilterPanel.tsx";
import { RULE_TABS, type RuleTab } from "./ruleMeta.ts";
import type { Shortcut } from "./Shortcuts.tsx";
import type { Grain } from "./url.ts";

interface AppState {
  view: View;
  setView: (view: View) => void;
  setRuleFile: Dispatch<SetStateAction<RuleTab>>;
  step: (by: number) => void;
  kind: PeriodKind;
  active: string;
  offered: string[];
  months: string[];
  years: string[];
  setChosen: (period: string) => void;
  grains: Grain[];
  grain: Grain;
  setChosenGrain: (grain: Grain) => void;
  setScope: (scope: Scope) => void;
  setFilters: Dispatch<SetStateAction<Filters>>;
  theme: Theme;
  onTheme: (theme: Theme) => void;
  refresh: Refresh;
  setHelp: (open: boolean) => void;
}

export const appShortcuts = ({
  view,
  setView,
  setRuleFile,
  step,
  kind,
  active,
  offered,
  months,
  years,
  setChosen,
  grains,
  grain,
  setChosenGrain,
  setScope,
  setFilters,
  theme,
  onTheme,
  refresh,
  setHelp,
}: AppState): Shortcut[] => {
  const stepBy = (by: number) => {
    if (view !== "settings") return step(by);
    setRuleFile(
      (f) =>
        RULE_TABS[
          (RULE_TABS.indexOf(f) + by + RULE_TABS.length) % RULE_TABS.length
        ]!,
    );
  };

  const inView = active.slice(0, 4);
  const year = years.includes(inView) ? inView : years[years.length - 1];
  const lastMonthOf = (y: string) =>
    months.filter((m) => m.startsWith(`${y}-`)).at(-1);

  const changeTheme = (next: Theme) => {
    onTheme(next);
    setTheme(next);
  };

  return [
    ...VIEWS.map(([v], i): Shortcut => ({
      keys: [String(i + 1)],
      cap: String(i + 1),
      what: VIEW_LABEL[v],
      run: () => setView(v),
    })),
    {
      keys: ["ArrowLeft"],
      cap: "←",
      what:
        view === "settings"
          ? "The settings tab before"
          : "The month or year before",
      run: () => stepBy(-1),
    },
    {
      keys: ["ArrowRight"],
      cap: "→",
      what:
        view === "settings"
          ? "The settings tab after"
          : "The month or year after",
      run: () => stepBy(1),
    },
    {
      keys: ["t"],
      cap: "t",
      what: "Today — this month, or this year in a year view",
      run: () => {
        if (view === "settings") return;
        const now = todayOslo();
        const it = kind === "year" ? now.slice(0, 4) : now.slice(0, 7);
        if (offered.includes(it)) setChosen(it);
      },
    },
    { keys: ["a"], cap: "a", what: "All time", run: () => setChosen("all") },
    {
      keys: ["y"],
      cap: "y",
      what: "The whole year — the latest, from all time",
      run: () => year && setChosen(year),
    },
    {
      keys: ["m"],
      cap: "m",
      what: "The last month of that year",
      run: () => {
        const m = year && lastMonthOf(year);
        if (m) setChosen(m);
      },
    },
    {
      keys: ["g"],
      cap: "g",
      what: "Next grain on the spending chart",
      run: () =>
        setChosenGrain(grains[(grains.indexOf(grain) + 1) % grains.length]!),
    },
    { cap: "G", what: GROUP_SHORTCUT },
    {
      keys: ["f"],
      cap: "f",
      what: "Open the filter panel",
      run: () => view !== "settings" && setScope("home"),
    },
    {
      keys: ["e"],
      cap: "e",
      what: "Show or hide internal transfers",
      run: () => setFilters((f) => ({ ...f, showExcluded: !f.showExcluded })),
    },
    {
      keys: ["r"],
      cap: "r",
      what: "Clear every filter",
      run: () => setFilters(clearFilters),
    },
    {
      keys: ["c"],
      cap: "c",
      what: "Next theme",
      run: () =>
        changeTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]!),
    },
    {
      keys: ["R"],
      cap: "R",
      what: "Refresh from the bank",
      run: () => {
        if (!refresh.busy) refresh.run();
      },
    },
    { cap: "⌘ B", what: "Show or hide the sidebar" },
    { cap: "/ ⌘F", what: "Search merchants, items or rules" },
    { keys: ["?"], cap: "?", what: "This list", run: () => setHelp(true) },
  ];
};
