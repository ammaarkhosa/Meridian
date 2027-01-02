"use client";
import { ModuleErrorBoundary } from "@/components/module-error-boundary";

import {
  ActivityIcon,
  BadgeCheckIcon,
  BarChart3Icon,
  BriefcaseBusinessIcon,
  CheckIcon,
  CheckSquareIcon,
  ChevronsUpDownIcon,
  ClockIcon,
  FileTextIcon,
  FolderKanbanIcon,
  GlobeIcon,
  InboxIcon,
  KeyboardIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MenuIcon,
  MonitorIcon,
  MoonIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SunIcon,
  UserIcon,
  UsersIcon,
  WalletIcon,
  ZapIcon,
} from "lucide-react";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";

import { transitions } from "@/components/motion/tokens";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { routes } from "@/config/site";
import { type WorkspaceRole } from "@/db/schema/organizations";
import { NotificationBell } from "@/features/governance/components/notification-bell";
import { switchDefaultOrganizationAction } from "@/features/workspaces/actions";
import { signOut } from "@/lib/auth-client";
import { getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type NotificationListItem } from "@/server/services/notification.service";

import { CreateWorkspaceForm } from "./create-workspace-form";
import { GlobalCommandSearch } from "./global-command-search";
import { MobileQuickFab } from "./mobile-quick-fab";

export type ShellWorkspace = {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
};

export type ShellUser = {
  id: string;
  name: string;
  email: string;
};

type WorkspaceShellProps = {
  workspace: ShellWorkspace;
  workspaces: ShellWorkspace[];
  user: ShellUser;
  canViewClients: boolean;
  canViewTime: boolean;
  canViewFinance: boolean;
  canViewReports: boolean;
  canViewAutomations: boolean;
  canViewActivity: boolean;
  canViewTeam: boolean;
  notifications: NotificationListItem[];
  unreadNotificationsCount: number;
  children: ReactNode;
};

type NavItem = {
  label: string;
  href: string;
  icon: typeof LayoutDashboardIcon;
  exact?: boolean;
};

const ROLE_LABELS: Record<WorkspaceRole, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  member: "Member",
  client: "Client",
};

export function WorkspaceShell({
  workspace,
  workspaces,
  user,
  canViewClients,
  canViewTime,
  canViewFinance,
  canViewReports,
  canViewAutomations,
  canViewActivity,
  canViewTeam,
  notifications,
  unreadNotificationsCount,
  children,
}: WorkspaceShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const primaryNav: NavItem[] = [
    {
      label: "Overview",
      href: routes.workspace(workspace.slug),
      icon: LayoutDashboardIcon,
      exact: true,
    },
    {
      label: "Inbox",
      href: routes.workspaceInbox(workspace.slug),
      icon: InboxIcon,
    },
    {
      label: "Projects",
      href: routes.workspaceProjects(workspace.slug),
      icon: FolderKanbanIcon,
    },
    {
      label: "Tasks",
      href: routes.workspaceTasks(workspace.slug),
      icon: CheckSquareIcon,
    },
    ...(canViewClients
      ? [
          {
            label: "Clients",
            href: routes.workspaceClients(workspace.slug),
            icon: BriefcaseBusinessIcon,
          },
        ]
      : []),
    ...(canViewTime
      ? [
          {
            label: "Time",
            href: routes.workspaceTime(workspace.slug),
            icon: ClockIcon,
          },
        ]
      : []),
    ...(canViewFinance
      ? [
          {
            label: "Budgets",
            href: routes.workspaceBudgets(workspace.slug),
            icon: WalletIcon,
          },
        ]
      : []),
    {
      label: "Documents",
      href: routes.workspaceDocuments(workspace.slug),
      icon: FileTextIcon,
    },
    {
      label: "Approvals",
      href: routes.workspaceApprovals(workspace.slug),
      icon: BadgeCheckIcon,
    },
    ...(canViewReports
      ? [
          {
            label: "Reports",
            href: routes.workspaceReports(workspace.slug),
            icon: BarChart3Icon,
          },
        ]
      : []),
    ...(canViewAutomations
      ? [
          {
            label: "Automations",
            href: routes.workspaceAutomations(workspace.slug),
            icon: ZapIcon,
          },
        ]
      : []),
    {
      label: "Client Portal",
      href: routes.workspacePortal(workspace.slug),
      icon: GlobeIcon,
    },
  ];

  const orgNav: NavItem[] = [
    ...(canViewTeam
      ? [{ label: "Team & Roles", href: routes.workspaceTeam(workspace.slug), icon: UsersIcon }]
      : []),
    ...(canViewActivity
      ? [
          {
            label: "Activity Log",
            href: routes.workspaceActivity(workspace.slug),
            icon: ActivityIcon,
          },
        ]
      : []),
    { label: "Settings", href: routes.workspaceSettings(workspace.slug), icon: SettingsIcon },
  ];

  const allNav = [...primaryNav, ...orgNav];

  // Three destinations, quick actions, search and navigation (>=44px).
  const mobileTabNav: NavItem[] = [
    {
      label: "Home",
      href: routes.workspace(workspace.slug),
      icon: LayoutDashboardIcon,
      exact: true,
    },
    {
      label: "Projects",
      href: routes.workspaceProjects(workspace.slug),
      icon: FolderKanbanIcon,
    },
    {
      label: "Tasks",
      href: routes.workspaceTasks(workspace.slug),
      icon: CheckSquareIcon,
    },
  ];

  useEffect(() => {
    let chordTimer: number | null = null;
    let awaitingGoto = false;

    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return;
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!e.repeat) setCommandOpen((open) => !open);
        return;
      }

      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        isEditableTarget(e.target) ||
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]',
        )
      ) {
        return;
      }

      if (e.key === "/") {
        e.preventDefault();
        setCommandOpen(true);
        return;
      }

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((open) => !open);
        return;
      }

      const key = e.key.toLowerCase();
      if (awaitingGoto) {
        awaitingGoto = false;
        if (chordTimer) window.clearTimeout(chordTimer);
        const destMap: Record<string, string | null> = {
          o: routes.workspace(workspace.slug),
          i: routes.workspaceInbox(workspace.slug),
          p: routes.workspaceProjects(workspace.slug),
          t: routes.workspaceTasks(workspace.slug),
          c: canViewClients ? routes.workspaceClients(workspace.slug) : null,
          b: canViewFinance ? routes.workspaceBudgets(workspace.slug) : null,
          d: routes.workspaceDocuments(workspace.slug),
          a: routes.workspaceApprovals(workspace.slug),
          r: canViewReports ? routes.workspaceReports(workspace.slug) : null,
        };
        const targetHref = destMap[key];
        if (targetHref) {
          e.preventDefault();
          router.push(targetHref);
        }
        return;
      }

      if (!e.shiftKey && (key === "j" || key === "k")) {
        const rows = Array.from(
          document.querySelectorAll<HTMLElement>("main [data-queue-item]:not(:disabled)"),
        ).filter((item) => item.getClientRects().length);
        if (!rows.length) return;
        e.preventDefault();
        const here = rows.findIndex((row) => row === document.activeElement);
        const next =
          key === "j"
            ? Math.min(here + 1, rows.length - 1)
            : here === -1
              ? rows.length - 1
              : Math.max(0, here - 1);
        rows[next].focus({ preventScroll: true });
        rows[next].scrollIntoView({ block: "nearest", behavior: "instant" });
        return;
      }

      if (key === "g") {
        awaitingGoto = true;
        chordTimer = window.setTimeout(() => {
          awaitingGoto = false;
        }, 900);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (chordTimer) window.clearTimeout(chordTimer);
    };
  }, [canViewClients, canViewFinance, canViewReports, router, workspace.slug]);

  function isActive(item: NavItem): boolean {
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }

  function getBreadcrumbLabel(): string {
    if (pathname.startsWith(routes.workspaceProfile(workspace.slug))) {
      return "Profile";
    }
    const active = allNav.find((item) => isActive(item));
    return active?.label ?? "Workspace";
  }

  async function handleSwitchWorkspace(target: ShellWorkspace) {
    setMobileOpen(false);
    setCommandOpen(false);
    if (target.id === workspace.id) return;
    try {
      const result = await switchDefaultOrganizationAction(target.id);
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
    } catch {
      toast.error("Could not switch workspaces. Check your connection and retry.");
      return;
    }
    router.push(routes.workspace(target.slug));
    router.refresh();
  }

  async function handleSignOut() {
    try {
      const result = await signOut();
      if (result.error) {
        toast.error("Could not sign out. Try again.");
        return;
      }
    } catch {
      toast.error("Check your connection and try signing out again.");
      return;
    }
    toast.success("Signed out");
    router.push(routes.signIn);
    router.refresh();
  }

  function chooseTheme(next: string) {
    if (next === theme) return;
    const previous = theme ?? "system";
    setTheme(next);
    toast.success(
      next === "system"
        ? "Following device appearance"
        : next === "dark"
          ? "Dark theme applied"
          : "Light theme applied",
      {
        id: "appearance",
        action: { label: "Undo", onClick: () => setTheme(previous) },
      },
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Workspace switcher */}
      <div className="flex h-14 items-center border-b border-sidebar-border px-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-brand text-[11px] font-semibold tracking-tight text-brand-foreground">
                {getInitials(workspace.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] leading-tight font-semibold text-foreground">
                  {workspace.name}
                </span>
                <span className="block truncate text-[11px] leading-tight text-muted-foreground">
                  {ROLE_LABELS[workspace.role]}
                </span>
              </span>
              <ChevronsUpDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60">
            <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
              Workspaces
            </DropdownMenuLabel>
            <DropdownMenuGroup>
              {workspaces.map((item) => (
                <DropdownMenuItem
                  key={item.id}
                  onSelect={() => handleSwitchWorkspace(item)}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded bg-secondary text-[10px] font-semibold text-secondary-foreground">
                      {getInitials(item.name)}
                    </span>
                    <span className="truncate">{item.name}</span>
                  </span>
                  {item.id === workspace.id ? (
                    <CheckIcon className="size-3.5 shrink-0 text-brand" />
                  ) : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setCreateDialogOpen(true)}>
              <PlusIcon />
              Create workspace
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Quick command search */}
      <div className="px-2.5 pt-2.5">
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="flex min-h-11 w-full items-center justify-between rounded-md border border-sidebar-border bg-background/60 px-2.5 text-xs text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none md:min-h-9"
        >
          <span className="flex items-center gap-2">
            <SearchIcon className="size-3.5" />
            <span>Search workspace</span>
          </span>
          <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Workspace navigation" className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <div className="space-y-0.5">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            const showInboxBadge = item.label === "Inbox" && unreadNotificationsCount > 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                prefetch={true}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "relative -mx-2 flex min-h-11 items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] font-medium transition-colors md:min-h-9",
                  active
                    ? "text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
                )}
              >
                {active ? (
                  <m.span
                    layoutId="sidebar-active-bg"
                    transition={transitions.spring}
                    className="absolute inset-0 rounded-lg bg-sidebar-accent"
                  />
                ) : null}
                <Icon
                  className={cn(
                    "relative z-10 size-4 shrink-0",
                    active ? "text-brand" : "text-muted-foreground",
                  )}
                />
                <span className="relative z-10 flex-1 truncate">{item.label}</span>
                {showInboxBadge ? (
                  <span className="relative z-10 rounded-sm bg-brand px-1.5 py-0.5 font-mono text-[10px] leading-none font-semibold text-brand-foreground tabular">
                    {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>

        <div className="space-y-1">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Organization
          </p>
          <div className="space-y-0.5">
            {orgNav.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  prefetch={true}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "relative -mx-2 flex min-h-11 items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] font-medium transition-colors md:min-h-9",
                    active
                      ? "text-sidebar-accent-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
                  )}
                >
                  {active ? (
                    <m.span
                      layoutId="sidebar-active-bg"
                      transition={transitions.spring}
                      className="absolute inset-0 rounded-lg bg-sidebar-accent"
                    />
                  ) : null}
                  <Icon
                    className={cn(
                      "relative z-10 size-4 shrink-0",
                      active ? "text-brand" : "text-muted-foreground",
                    )}
                  />
                  <span className="relative z-10 truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Account footer */}
      <div className="border-t border-sidebar-border p-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
            >
              <Avatar className="size-7">
                <AvatarFallback className="text-[11px] font-medium">
                  {getInitials(user.name)}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] leading-tight font-medium text-foreground">
                  {user.name}
                </span>
                <span className="block truncate text-[11px] leading-tight text-muted-foreground">
                  {user.email}
                </span>
              </span>
              <ChevronsUpDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="truncate text-xs font-medium text-foreground">{user.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={routes.workspaceProfile(workspace.slug)}>
                <UserIcon />
                Profile &amp; security
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <SunIcon className="dark:hidden" />
                <MoonIcon className="hidden dark:block" />
                Appearance
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup value={theme} onValueChange={chooseTheme}>
                  <DropdownMenuRadioItem value="light">
                    <SunIcon /> Light
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="dark">
                    <MoonIcon /> Dark
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="system">
                    <MonitorIcon /> System
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={handleSignOut}>
              <LogOutIcon />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-svh bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden w-[218px] shrink-0 border-r border-sidebar-border md:block xl:w-[242px]">
        <div className="sticky top-0 h-svh">{sidebarContent}</div>
      </aside>

      {/* Mobile sidebar sheet */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-[264px] p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
          {sidebarContent}
        </SheetContent>
      </Sheet>

      {/* Main viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between border-b bg-background/95 px-4 pt-safe backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-11 md:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <MenuIcon />
            </Button>
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="hidden truncate text-muted-foreground sm:inline">
                {workspace.name}
              </span>
              <span className="hidden text-muted-foreground/50 sm:inline">/</span>
              <span className="truncate font-medium text-foreground">{getBreadcrumbLabel()}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-11 text-muted-foreground sm:hidden"
              onClick={() => setCommandOpen(true)}
              aria-label="Search workspace"
            >
              <SearchIcon className="size-4.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="hidden h-8 gap-2 bg-surface-1/60 text-xs text-muted-foreground hover:text-foreground sm:inline-flex"
              onClick={() => setCommandOpen(true)}
            >
              <SearchIcon className="size-3.5" />
              <span>Search...</span>
              <kbd className="rounded border bg-background px-1 py-0.5 font-mono text-[10px]">
                Ctrl K
              </kbd>
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden text-muted-foreground sm:inline-flex"
              onClick={() => setShortcutsOpen(true)}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              <KeyboardIcon className="size-4" />
            </Button>
            <NotificationBell
              organizationId={workspace.id}
              workspaceSlug={workspace.slug}
              notifications={notifications}
              unreadCount={unreadNotificationsCount}
            />
          </div>
        </header>

        <main className="meridian-workspace mx-auto w-full max-w-[1360px] min-w-0 flex-1 px-4 pt-7 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 md:pb-8 lg:px-8">
          <ModuleErrorBoundary key={pathname} moduleName={getBreadcrumbLabel()}>
            {children}
          </ModuleErrorBoundary>
        </main>

        {/* Native-style Mobile Bottom Navigation Bar (44px+ touch targets for Android TWA / mobile web) */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-safe backdrop-blur-md md:hidden"
        >
          <div className="grid h-16 grid-cols-6 items-center px-0.5">
            {mobileTabNav.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-medium transition-colors",
                    active ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {active ? (
                    <m.span
                      layoutId="mobile-bottom-pill"
                      transition={transitions.spring}
                      className="absolute inset-x-2 top-1 h-0.5 rounded-full bg-brand"
                    />
                  ) : null}
                  <Icon className={cn("size-4.5", active && "text-brand")} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
            <MobileQuickFab
              workspaceSlug={workspace.slug}
              canCreateProject={["owner", "admin", "manager"].includes(workspace.role)}
              onOpenSearch={() => setCommandOpen(true)}
            />

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-medium text-muted-foreground transition-colors active:text-foreground"
            >
              <SearchIcon className="size-4.5" />
              <span>Search</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-medium text-muted-foreground transition-colors active:text-foreground"
            >
              <MenuIcon className="size-4.5" />
              <span>More</span>
            </button>
          </div>
        </nav>
      </div>

      {/* 0ms 2-Layer Global Search & Command Palette */}
      {commandOpen && (
        <GlobalCommandSearch
          key={[workspace.id, user.id, workspace.role].join(":")}
          currentUserId={user.id}
          open={commandOpen}
          onOpenChange={setCommandOpen}
          workspace={workspace}
          workspaces={workspaces}
          navItems={allNav}
          onSwitchWorkspace={handleSwitchWorkspace}
          onOpenCreateWorkspace={() => setCreateDialogOpen(true)}
          onSelectTheme={chooseTheme}
        />
      )}

      {/* Keyboard Shortcuts Cheatsheet Dialog (Plane / Huly style) */}
      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>Navigate workspaces without leaving the keyboard.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-xs">
            {[
              { keys: "Ctrl K / /", label: "Open global search & commands" },
              { keys: "J / K", label: "Next or previous inbox item" },
              { keys: "?", label: "Toggle shortcuts help" },
              { keys: "G then O", label: "Go to Overview" },
              { keys: "G then I", label: "Go to Inbox" },
              { keys: "G then P", label: "Go to Projects" },
              { keys: "G then T", label: "Go to Tasks" },
              { keys: "G then C", label: "Go to Clients & CRM" },
              { keys: "G then B", label: "Go to Budgets" },
              { keys: "G then D", label: "Go to Documents" },
              { keys: "G then A", label: "Go to Approvals" },
              { keys: "G then R", label: "Go to Reports" },
            ].map((row) => (
              <div
                key={row.keys}
                className="flex items-center justify-between rounded-md border bg-muted/25 px-3 py-2"
              >
                <span className="text-muted-foreground">{row.label}</span>
                <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
                  {row.keys}
                </kbd>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Workspace Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Create a new workspace</DialogTitle>
            <DialogDescription>
              Set up a dedicated workspace for a separate organization, agency, or business unit.
            </DialogDescription>
          </DialogHeader>
          <CreateWorkspaceForm
            onSuccess={(org) => {
              setCreateDialogOpen(false);
              router.push(routes.workspace(org.slug));
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
