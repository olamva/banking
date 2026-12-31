import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { bulkFilters, type BulkFile } from "../../core/bulkRules.ts";
import { withItems } from "../../core/items.ts";
import { withRecurring } from "../../core/recurring.ts";
import type { RuleFile } from "../../core/ruleFiles.ts";
import {
  accountShown,
  axisBounds,
  clearFilters,
  distinctCategories,
  distinctMonths,
  distinctSubcategories,
  distinctYears,
  groupAt,
  inRange,
  matchesFilters,
  merchantOf,
  period,
  pruneGroups,
  searchAsItem,
  withGroupAt,
  type Filters,
} from "../../core/select.ts";
import type { Categorized } from "../../core/types.ts";
import { AppSidebar, VIEW_LABEL } from "./AppSidebar.tsx";
import { useSections } from "./sections.ts";
import { appShortcuts } from "./appShortcuts.ts";
import { BulkTransactions } from "./BulkTransactions.tsx";
import { Dashboard } from "./Dashboard.tsx";
import {
  mapRules,
  readTheme,
  useHideOnScroll,
  useRefresh,
  useRules,
  useTransactions,
  type Theme,
} from "./data.ts";
import {
  FilterButton,
  axisSpecs,
  activeCount,
  groupLabels,
  type View,
} from "./FilterBar.tsx";
import { FilterChips } from "./FilterChips.tsx";
import type { Scope } from "./FilterPanel.tsx";
import { setCategoryHues, setLabels } from "./format.ts";
import { Header, LoadNote, RefreshButton } from "./Header.tsx";
import { useFilterOptions } from "./options.ts";
import { PeriodPicker } from "./PeriodPicker.tsx";
import { ReleaseNotesDialog } from "./Releases.tsx";
import { useChecks } from "./Checks.tsx";
import { ConflictDialog } from "./ConflictDialog.tsx";
import { useConflictGuard } from "./conflictGuard.ts";
import type { RuleTab } from "./ruleMeta.ts";
import { FileDialog } from "./RuleDialog.tsx";
import { RuleHeading, RuleSearch, RulesView } from "./Rules.tsx";
import { PAGE } from "./pages.ts";
import { PageSearch } from "./SearchBox.tsx";
import { ShortcutsDialog, useShortcuts } from "./Shortcuts.tsx";
import { SubscriptionsView } from "./Subscriptions.tsx";
import { TransactionsView } from "./TransactionsView.tsx";
import { Accounts } from "./Accounts.tsx";
import { Items } from "./Items.tsx";
import { Budgets } from "./Budgets.tsx";
import { Trips, useTrips } from "./Trips.tsx";
import type { Balance } from "../../core/balances.ts";
import { SidebarInset, SidebarProvider } from "./ui/sidebar.tsx";
import { Toaster } from "./ui/sonner.tsx";
import { TooltipProvider } from "./ui/tooltip.tsx";
import { GRAINS, readUrl, writeUrl, type Grain } from "./url.ts";

const NO_TXNS: Categorized[] = [];

const ROWS = {
  noun: "transaction",
  count: (hits: Categorized[]) => hits.length,
};
const MATCH: Partial<Record<View, typeof ROWS>> = {
  recurring: {
    noun: "payee",
    count: (hits) =>
      new Set(hits.filter((t) => t.recurring).map(merchantOf)).size,
  },
};
const matchOf = (view: View) => MATCH[view] ?? ROWS;
const NO_BALANCES: Balance[] = [];

const useNoteToast = (note: string | null, bad: boolean) =>
  useEffect(() => {
    if (note === null) return;
    if (bad) toast.error(note, { duration: Infinity, closeButton: true });
    else toast.success(note);
  }, [note, bad]);

export const App = () => {
  const [load, reload] = useTransactions();
  const [bulk, setBulk] = useState<{
    selected: Categorized[];
    all: Categorized[];
    file: BulkFile;
  } | null>(null);
  const refresh = useRefresh(
    reload,
    load.status === "ready" && load.refreshing,
  );
  const saved = useRules(reload);
  const [filing, setFiling] = useState<{
    txn: Categorized;
    file: RuleFile;
  } | null>(null);
  const [initial] = useState(readUrl);
  const [view, setView] = useState<View>(initial.view);
  const shownView = useDeferredValue(view);
  const [ruleFile, setRuleFile] = useState<RuleTab>(initial.ruleFile);
  const [find, setFind] = useState("");
  const [chosen, setChosen] = useState<string | null>(initial.period);
  const [filters, setFilters] = useState<Filters>(initial.filters);
  const [scope, setScope] = useState<Scope | null>(null);
  const [editing, setEditing] = useState(0);
  const onScope = (next: Scope | null) => {
    setScope(next);
    if (next !== null) return;
    setEditing(0);
    setFilters(pruneGroups);
  };
  const [chosenGrain, setChosenGrain] = useState<Grain>(initial.grain);
  const [group, setGroup] = useState(initial.group);
  const [sort, setSort] = useState(initial.sort);
  const [theme, onTheme] = useState<Theme>(readTheme);
  const [help, setHelp] = useState(false);
  const [releases, setReleases] = useState(false);
  const header = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const sections = useSections(content);
  const hidden = useHideOnScroll(header, filters);
  useNoteToast(refresh.note, refresh.bad);
  useNoteToast(saved.note, saved.bad);

  if (load.status === "ready") {
    setLabels(load.labels);
    setCategoryHues(distinctCategories(load.txns));
  }

  const names = mapRules(saved, "items");
  const loaded = load.status === "ready" ? load.txns : NO_TXNS;
  const anchors = load.status === "ready" ? load.balances : NO_BALANCES;
  const balances = useMemo(
    () => anchors.filter((a) => accountShown(a.account, filters)),
    [anchors, filters],
  );
  const kindRules = mapRules(saved, "item-categories");
  const known = useMemo(
    () => withRecurring(withItems(loaded, names, kindRules)),
    [loaded, names, kindRules],
  );
  const { trips, txns } = useTrips(known, mapRules(saved, "trips"));
  const { rules, pending } = useConflictGuard(saved, txns);
  const ready = txns.length > 0;
  const months = useMemo(() => distinctMonths(txns), [txns]);
  const years = useMemo(() => distinctYears(txns), [txns]);
  const record = useMemo(() => axisBounds(txns, period("all")), [txns]);

  const pairs = useMemo(
    () =>
      [
        ...new Set([
          ...distinctCategories(txns),
          ...distinctSubcategories(txns),
        ]),
      ].sort(),
    [txns],
  );

  const checks = useChecks(rules, txns, view === "settings");
  const { counts } = checks;

  const offered = [...months, ...years, "all"];
  const active =
    chosen &&
    (offered.includes(chosen) ||
      ["custom", "recent"].includes(period(chosen).kind))
      ? chosen
      : (months[months.length - 1] ?? "all");
  const p = useMemo(() => period(active), [active]);

  const grains = GRAINS[p.kind];
  const grain = grains.includes(chosenGrain) ? chosenGrain : grains[0]!;

  useEffect(
    () =>
      writeUrl({ view, ruleFile, period: chosen, grain, group, sort, filters }),
    [view, ruleFile, chosen, grain, group, sort, filters],
  );

  useLayoutEffect(() => window.scrollTo(0, 0), [view]);

  const steps = p.kind === "month" ? months : p.kind === "year" ? years : [];
  const nextStep = (by: number) => steps[steps.indexOf(active) + by];
  const step = (by: number) => {
    const next = nextStep(by);
    if (next) setChosen(next);
  };

  const shortcuts = appShortcuts({
    view,
    setView,
    setRuleFile,
    step,
    kind: p.kind,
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
  });
  useShortcuts(shortcuts);

  const inPeriod = useMemo(
    () => txns.filter((t) => inRange(t, p.from, p.to)),
    [txns, p],
  );
  const previous = useMemo(
    () =>
      p.prev
        ? txns.filter((t) => inRange(t, p.prev!.from, p.prev!.to))
        : NO_TXNS,
    [txns, p],
  );
  const scoped = view === "recurring" ? txns : inPeriod;
  const options = useFilterOptions(scoped, filters, names, kindRules);
  const specs = axisSpecs(options).filter(
    (s) => !PAGE[view].hidden.has(s.axis),
  );
  const matching = useMemo(
    () =>
      scope
        ? matchOf(view).count(scoped.filter((t) => matchesFilters(t, filters)))
        : 0,
    [scope, scoped, filters, view],
  );

  const showRows = (only: Partial<Filters>, within?: string) => {
    setFilters((f) => ({ ...clearFilters(f), ...only }));
    if (within) setChosen(within);
    setView("transactions");
  };

  const views: Record<View, () => ReactNode> = {
    settings: () => (
      <RulesView
        rules={rules}
        txns={txns}
        pairs={pairs}
        file={ruleFile}
        checks={checks}
        find={find}
      />
    ),
    overview: () => (
      <Dashboard
        txns={txns}
        all={inPeriod}
        filters={filters}
        onFilters={setFilters}
        rules={rules}
        period={p}
        onPeriod={setChosen}
        grain={grain}
        offered={grains}
        onGrain={setChosenGrain}
        onTransactions={() => setView("transactions")}
      />
    ),
    accounts: () => (
      <Accounts
        txns={loaded}
        anchors={balances}
        period={p}
        onAccount={(account) => showRows({ accounts: [account] })}
      />
    ),
    items: () => (
      <Items
        rows={inPeriod}
        previous={previous}
        period={p}
        filters={searchAsItem(inPeriod, filters)}
        rules={rules}
        onFilters={setFilters}
      />
    ),
    budgets: () => (
      <Budgets
        txns={txns}
        rows={inPeriod}
        period={p}
        filters={filters}
        rules={rules}
      />
    ),
    trips: () => (
      <Trips
        trips={trips}
        rules={rules}
        onTransactions={(name, within) => showRows({ trips: [name] }, within)}
      />
    ),
    recurring: () => (
      <SubscriptionsView
        txns={txns}
        logos={mapRules(saved, "logos")}
        filters={filters}
        onTransactions={(name) => showRows({ merchants: [name] }, "all")}
        onNot={(txn) => setFiling({ txn, file: "not-subscriptions" })}
      />
    ),
    transactions: () => (
      <TransactionsView
        rows={inPeriod}
        all={txns}
        rules={rules}
        filters={filters}
        onFilters={setFilters}
        onFile={(txn, file) => setFiling({ txn, file })}
        onBulk={(selected, file) => setBulk({ selected, all: txns, file })}
        group={group}
        onGroup={setGroup}
        sort={sort}
        onSort={setSort}
      />
    ),
  };
  const body =
    ready || shownView === "settings" ? (
      views[shownView]()
    ) : (
      <LoadNote
        load={load}
        count={txns.length}
        refresh={refresh}
        list={shownView === "transactions"}
      />
    );

  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider
        defaultOpen={!document.cookie.includes("sidebar_state=false")}
      >
        <AppSidebar
          view={view}
          onView={setView}
          ruleFile={ruleFile}
          onRuleFile={setRuleFile}
          counts={counts}
          theme={theme}
          onTheme={onTheme}
          onHelp={() => setHelp(true)}
          onReleases={() => setReleases(true)}
          sections={sections}
        />
        <SidebarInset className="min-w-0">
          <Header
            ref={header}
            hidden={hidden}
            title={
              {
                ...VIEW_LABEL,
                settings: (
                  <RuleHeading
                    file={ruleFile}
                    onFile={setRuleFile}
                    counts={counts}
                  />
                ),
              }[view]
            }
            action={<RefreshButton refresh={refresh} />}
            controls={
              view === "settings" ? (
                <RuleSearch file={ruleFile} find={find} onFind={setFind} />
              ) : (
                <>
                  {PAGE[view].period && (
                    <PeriodPicker
                      months={months}
                      years={years}
                      period={active}
                      kind={p.kind}
                      from={p.from}
                      to={p.to}
                      earliest={record.from}
                      latest={record.to}
                      onPeriod={setChosen}
                      onStep={step}
                      canStep={(by) => nextStep(by) !== undefined}
                    />
                  )}
                  <FilterButton
                    specs={specs}
                    filters={groupAt(filters, editing)}
                    onFilters={(next) =>
                      setFilters((f) => withGroupAt(f, editing, next))
                    }
                    scope={scope}
                    onScope={onScope}
                    matching={matching}
                    noun={matchOf(view).noun}
                    count={activeCount(specs, filters)}
                    deposit={PAGE[view].deposit}
                    toggles={PAGE[view].toggles}
                    group={editing}
                    groups={groupLabels(specs, filters, editing)}
                    onGroup={setEditing}
                  />
                  <PageSearch
                    hint={PAGE[view].search}
                    value={filters.search}
                    onChange={(search) => setFilters((f) => ({ ...f, search }))}
                  />
                </>
              )
            }
          >
            {view !== "settings" && (
              <FilterChips
                specs={specs}
                rows={scoped}
                filters={filters}
                onFilters={setFilters}
                onEdit={(group, next) => {
                  setEditing(group);
                  setScope(next);
                }}
              />
            )}
          </Header>
          <div
            ref={content}
            className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-6"
          >
            {body}
          </div>
        </SidebarInset>
      </SidebarProvider>

      <ShortcutsDialog
        shortcuts={shortcuts}
        open={help}
        onClose={() => setHelp(false)}
      />
      <ReleaseNotesDialog open={releases} onClose={() => setReleases(false)} />
      {bulk && (
        <BulkTransactions
          {...bulk}
          pairs={pairs}
          rules={rules}
          onClose={() => setBulk(null)}
          onSaved={(file, value) =>
            setFilters((f) => bulkFilters(f, file, value))
          }
        />
      )}
      {filing && (
        <FileDialog
          txn={filing.txn}
          file={filing.file}
          rules={rules}
          txns={txns}
          pairs={pairs}
          onClose={() => setFiling(null)}
        />
      )}
      <ConflictDialog pending={pending} />
      <Toaster theme={theme} position="bottom-right" />
    </TooltipProvider>
  );
};
