import { useEffect, useState, type RefObject } from "react";
import { isRuleFile } from "../../core/ruleFiles.ts";
import { THEMES, setTheme, type Theme } from "./data.ts";
import type { View } from "./FilterBar.tsx";
import {
  AccountIcon,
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
  subscriptions: "Subscriptions",
  settings: "Settings",
};

export const VIEWS: [View, typeof DashboardIcon][] = [
  ["transactions", TransactionsIcon],
  ["overview", DashboardIcon],
  ["accounts", AccountIcon],
  ["items", ItemsIcon],
  ["subscriptions", RecurringIcon],
  ["settings", SettingsIcon],
];

const THEME_ICONS = {
  system: SystemThemeIcon,
  light: LightThemeIcon,
  dark: DarkThemeIcon,
};

export type Section = { id: string; label: string };

const sectionsIn = (root: HTMLElement): Section[] =>
  [...root.querySelectorAll<HTMLElement>("[data-section]")].map((s) => ({
    id: s.id,
    label: s.dataset.section!,
  }));

export const useSections = (root: RefObject<HTMLElement | null>) => {
  const [sections, setSections] = useState<Section[]>([]);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => {
      const next = sectionsIn(el);
      setSections((prev) =>
        JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
      );
    };
    read();
    const watch = new MutationObserver(read);
    watch.observe(el, {
      childList: true,
      subtree: true,
      attributeFilter: ["data-section"],
    });
    return () => watch.disconnect();
  }, [root]);
  return sections;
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
  sections: Section[];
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
            <SidebarMenu>
              {VIEWS.map(([v, icon], i) => (
                <SidebarMenuItem key={v}>
                  <SidebarMenuButton
                    isActive={view === v}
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
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {view !== "settings" && sections.length > 1 && (
          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel>{VIEW_LABEL[view]}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {sections.map((s) => (
                  <SidebarMenuItem key={s.id}>
                    <SidebarMenuButton
                      size="sm"
                      onClick={() => {
                        document
                          .getElementById(s.id)
                          ?.scrollIntoView({ behavior: "smooth" });
                        close();
                      }}
                    >
                      <span>{s.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
        {view === "settings" &&
          TAB_GROUPS.map(([label, files]) => (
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
                          className={tone}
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
