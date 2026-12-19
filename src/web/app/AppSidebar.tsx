import type { ReactNode } from "react";
import { isRuleFile } from "../../core/ruleFiles.ts";
import { THEMES, setTheme, type Theme } from "./data.ts";
import type { View } from "./FilterBar.tsx";
import {
  AccountIcon,
  BudgetIcon,
  TripIcon,
  DarkThemeIcon,
  DashboardIcon,
  Icon,
  ItemsIcon,
  KeyboardIcon,
  LightThemeIcon,
  RecurringIcon,
  ReleaseIcon,
  SettingsIcon,
  SystemThemeIcon,
  TransactionsIcon,
} from "./icons.ts";
import { CURRENT_RELEASE } from "./Releases.tsx";
import type { PageSections } from "./sections.ts";
import { Slide, useSlide } from "./ui/slide.tsx";
import {
  CHECK_ICON,
  RULE_LABEL,
  TAB_GROUPS,
  checkTone,
  type Check,
  type RuleTab,
} from "./ruleMeta.ts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";
import { Kbd } from "./ui/kbd.tsx";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "./ui/sidebar.tsx";

export const VIEW_LABEL: Record<View, string> = {
  transactions: "Transactions",
  overview: "Overview",
  accounts: "Accounts",
  items: "Items",
  recurring: "Recurring",
  budgets: "Budgets",
  trips: "Trips",
  settings: "Settings",
};

export const VIEWS: [View, typeof DashboardIcon][] = [
  ["transactions", TransactionsIcon],
  ["overview", DashboardIcon],
  ["accounts", AccountIcon],
  ["items", ItemsIcon],
  ["recurring", RecurringIcon],
  ["budgets", BudgetIcon],
  ["trips", TripIcon],
  ["settings", SettingsIcon],
];

const THEME_ICONS = {
  system: SystemThemeIcon,
  light: LightThemeIcon,
  dark: DarkThemeIcon,
};

const ACTIVE = "[data-active=true]";
const ITEM = "[data-sidebar=menu-button]";
const SLID =
  "data-active:bg-transparent hover:bg-transparent active:bg-transparent";

const SlideMenu = ({
  active,
  children,
}: {
  active: string | null;
  children: ReactNode;
}) => {
  const [root, box] = useSlide<HTMLUListElement>(ACTIVE, ITEM, active);
  return (
    <SidebarMenu ref={root} className="relative">
      <Slide box={box} className="rounded-md bg-sidebar-accent" />
      {children}
    </SidebarMenu>
  );
};

const title = (s: string) => s[0]!.toUpperCase() + s.slice(1);

interface AppSidebarProps {
  view: View;
  onView: (view: View) => void;
  ruleFile: RuleTab;
  onRuleFile: (file: RuleTab) => void;
  counts: Partial<Record<RuleTab, number>>;
  theme: Theme;
  onTheme: (theme: Theme) => void;
  onHelp: () => void;
  onReleases: () => void;
  sections: PageSections;
}

export const AppSidebar = ({
  view,
  onView,
  ruleFile,
  onRuleFile,
  counts,
  theme,
  onTheme,
  onHelp,
  onReleases,
  sections,
}: AppSidebarProps) => {
  const { isMobile, setOpenMobile } = useSidebar();
  const close = () => isMobile && setOpenMobile(false);
  const [tabs, tabBox] = useSlide<HTMLDivElement>(
    ACTIVE,
    ITEM,
    `${view}${ruleFile}`,
  );

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              onClick={() => {
                onView("transactions");
                close();
              }}
              tooltip="Spending"
            >
              <img
                src="/icon.svg"
                alt=""
                className="size-8 shrink-0 rounded-lg"
              />
              <span className="grid leading-tight">
                <span className="font-semibold">Spending</span>
                <span className="text-xs text-muted-foreground">
                  SpareBank 1
                </span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Views</SidebarGroupLabel>
          <SidebarGroupContent>
            <SlideMenu active={view}>
              {VIEWS.map(([v, icon], i) => (
                <SidebarMenuItem key={v}>
                  <SidebarMenuButton
                    isActive={view === v}
                    className={SLID}
                    aria-current={view === v ? "page" : undefined}
                    tooltip={VIEW_LABEL[v]}
                    onClick={() => {
                      onView(v);
                      close();
                    }}
                  >
                    <Icon icon={icon} />
                    <span>{VIEW_LABEL[v]}</span>
                  </SidebarMenuButton>
                  <SidebarMenuBadge className="max-md:hidden">
                    <Kbd className="bg-transparent">{i + 1}</Kbd>
                  </SidebarMenuBadge>
                </SidebarMenuItem>
              ))}
            </SlideMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {view !== "settings" &&
          sections.scrolls &&
          sections.list.length > 1 && (
            <SidebarGroup className="group-data-[collapsible=icon]:hidden">
              <SidebarGroupLabel>{VIEW_LABEL[view]}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SlideMenu active={sections.active}>
                  {sections.list.map((s) => (
                    <SidebarMenuItem key={s.id}>
                      <SidebarMenuButton
                        size="sm"
                        isActive={sections.active === s.id}
                        className={SLID}
                        onClick={() => {
                          sections.go(s.id);
                          close();
                        }}
                      >
                        <span>{s.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SlideMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}
        {view === "settings" && (
          <div ref={tabs} className="relative">
            <Slide box={tabBox} className="rounded-md bg-sidebar-accent" />
            {TAB_GROUPS.map(([label, files]) => (
              <SidebarGroup
                key={label}
                className="group-data-[collapsible=icon]:hidden"
              >
                <SidebarGroupLabel>
                  {files.every(isRuleFile) ? `${label} rules` : label}
                </SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {files.map((f) => {
                      const tone = checkTone(f, counts[f]);
                      return (
                        <SidebarMenuItem key={f}>
                          <SidebarMenuButton
                            size="sm"
                            isActive={ruleFile === f}
                            className={`${tone} ${SLID}`}
                            onClick={() => {
                              onRuleFile(f);
                              close();
                            }}
                          >
                            {f in CHECK_ICON && (
                              <Icon icon={CHECK_ICON[f as Check]} />
                            )}
                            <span>{RULE_LABEL[f]}</span>
                          </SidebarMenuButton>
                          {counts[f] !== undefined && (
                            <SidebarMenuBadge
                              className={tone || "text-muted-foreground"}
                            >
                              {counts[f]}
                            </SidebarMenuBadge>
                          )}
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </div>
        )}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton tooltip={`Theme: ${title(theme)}`}>
                  <Icon icon={THEME_ICONS[theme]} />
                  <span>Theme: {title(theme)}</span>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-48">
                <DropdownMenuLabel>Theme</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={theme}
                  onValueChange={(v) => {
                    onTheme(v as Theme);
                    setTheme(v as Theme);
                  }}
                >
                  {THEMES.map((t) => (
                    <DropdownMenuRadioItem key={t} value={t}>
                      <Icon icon={THEME_ICONS[t]} />
                      {title(t)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Keyboard shortcuts"
              onClick={() => {
                close();
                onHelp();
              }}
            >
              <Icon icon={KeyboardIcon} />
              <span>Keyboard shortcuts</span>
            </SidebarMenuButton>
            <SidebarMenuBadge className="max-md:hidden">
              <Kbd className="bg-transparent">?</Kbd>
            </SidebarMenuBadge>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Release notes"
              onClick={() => {
                close();
                onReleases();
              }}
            >
              <Icon icon={ReleaseIcon} />
              <span>
                Version {CURRENT_RELEASE.version}
                <span className="text-muted-foreground"> · Release notes</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
};
