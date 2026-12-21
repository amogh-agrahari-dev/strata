"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Layers,
  LayoutDashboard,
  CheckSquare,
  FolderKanban,
  Share2,
  Users,
  Settings,
  Search,
  Plus,
  LogOut,
  ChevronDown,
  Moon,
  Sun,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { StudioAvatar, StudioButton } from "@/components/ui/studio";
import { useUIStore } from "@/store/ui-store";
import { SearchModal } from "./search-modal";
import { NotificationMenu } from "./notification-menu";
import { CreateProjectDialog } from "@/components/dashboard/create-project-dialog";
import { useToast } from "@/components/ui/toast";

interface WorkspaceSummary {
  id: string;
  name: string;
  role: string;
  isPersonal: boolean;
}

interface MemberOption {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
}

export function AppShell({
  user,
  workspaces,
  activeWorkspaceId,
  workspaceMembers,
  children,
}: {
  user: { id: string; name: string; email: string; avatarColor: string; jobTitle: string };
  workspaces: WorkspaceSummary[];
  activeWorkspaceId: string;
  workspaceMembers: MemberOption[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const {
    mobileNavOpen,
    setMobileNavOpen,
    setSearchOpen,
    createProjectOpen,
    setCreateProjectOpen,
  } = useUIStore();
  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [newWsName, setNewWsName] = useState("");
  const [creatingWs, setCreatingWs] = useState(false);

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const isCanvasRoute = pathname.includes("/canvas");

  useEffect(() => {
    const sync = () => {
      const meta = document.querySelector('meta[name="color-scheme"]')?.getAttribute("content");
      if (meta === "dark") setIsDark(true);
      else if (meta === "light") setIsDark(false);
      else setIsDark(window.matchMedia("(prefers-color-scheme: dark)").matches);
    };
    sync();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", sync);
    window.addEventListener("storage", sync);
    return () => {
      mq.removeEventListener("change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function toggleTheme() {
    const osDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const targetDark = !isDark;
    const targetValue = targetDark ? "dark" : "light";
    const meta = document.querySelector('meta[name="color-scheme"]');

    try {
      if ((targetDark && osDark) || (!targetDark && !osDark)) {
        localStorage.removeItem("color-scheme");
        meta?.setAttribute("content", "light dark");
      } else {
        localStorage.setItem("color-scheme", targetValue);
        meta?.setAttribute("content", targetValue);
      }
    } catch {
      meta?.setAttribute("content", targetValue);
    }
    setIsDark(targetDark);
  }

  async function switchWorkspace(workspaceId: string) {
    setWsMenuOpen(false);
    await fetch("/api/workspaces", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId }),
    });
    router.push("/");
    router.refresh();
  }

  async function createWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setCreatingWs(true);
    try {
      const res = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newWsName.trim() }),
      });
      if (!res.ok) {
        toast("Could not create workspace", "error");
        return;
      }
      setNewWsName("");
      setWsMenuOpen(false);
      toast("Workspace created", "success");
      router.push("/");
      router.refresh();
    } finally {
      setCreatingWs(false);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const navGroups = [
    {
      label: "Workspace",
      items: [
        { href: "/", label: "Dashboard", icon: LayoutDashboard, exact: true },
        { href: "/my-tasks", label: "My Tasks", icon: CheckSquare },
        { href: "/projects", label: "Projects", icon: FolderKanban },
        { href: "/shared", label: "Shared With Me", icon: Share2 },
      ],
    },
    {
      label: "Manage",
      items: [
        { href: "/team", label: "Team & Workload", icon: Users },
        { href: "/settings", label: "Settings", icon: Settings },
      ],
    },
  ];

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname.startsWith(href);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--st-sidebar)] text-[var(--st-sidebar-fg)]">
      {/* Brand mark */}
      <div className="flex h-13 items-center justify-between border-b border-[var(--st-sidebar-border)] px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#3650E0] text-white">
            <Layers className="h-4 w-4" />
          </div>
          <span className="font-display text-[16px] font-semibold tracking-tight text-white">
            Strata
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden rounded-[6px] p-1 text-[var(--st-sidebar-muted)] hover:bg-[var(--st-sidebar-hover)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Workspace switcher */}
      <div className="relative px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={() => setWsMenuOpen(!wsMenuOpen)}
          className="flex w-full items-center justify-between rounded-[6px] border border-[var(--st-sidebar-border)] bg-[var(--st-sidebar-surface)] px-2.5 py-2 text-left transition-colors duration-150 hover:bg-[var(--st-sidebar-hover)] cursor-pointer"
        >
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-white">
              {activeWs?.name ?? "Workspace"}
            </div>
            <div className="text-[11px] capitalize text-[var(--st-sidebar-muted)]">
              {activeWs?.role.replace("_", " ")}
            </div>
          </div>
          <ChevronDown className="h-3.5 w-3.5 text-[var(--st-sidebar-muted)] shrink-0" />
        </button>

        {wsMenuOpen && (
          <div className="absolute left-3 right-3 top-full z-40 mt-1 rounded-[10px] border border-[var(--st-sidebar-border)] bg-[var(--st-sidebar-surface)] p-1.5 shadow-xl">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--st-sidebar-subtle)]">
              Workspaces
            </div>
            {workspaces.map((ws) => (
              <button
                key={ws.id}
                onClick={() => switchWorkspace(ws.id)}
                className={cn(
                  "flex w-full items-center justify-between rounded-[6px] px-2 py-1.5 text-[12px] transition-colors cursor-pointer",
                  ws.id === activeWorkspaceId
                    ? "bg-[var(--st-sidebar-active-bg)] text-white font-medium"
                    : "text-[var(--st-sidebar-muted)] hover:bg-[var(--st-sidebar-hover)] hover:text-white"
                )}
              >
                <span className="truncate">{ws.name}</span>
                <span className="text-[10px] opacity-75 capitalize">
                  {ws.role.replace("_", " ")}
                </span>
              </button>
            ))}
            <form
              onSubmit={createWorkspace}
              className="mt-1.5 flex gap-1 border-t border-[var(--st-sidebar-border)] pt-1.5"
            >
              <input
                value={newWsName}
                onChange={(e) => setNewWsName(e.target.value)}
                placeholder="New workspace..."
                className="h-7 flex-1 rounded-[6px] border border-[var(--st-sidebar-border)] bg-[var(--st-sidebar)] px-2 text-[12px] text-white placeholder:text-[var(--st-sidebar-subtle)] focus:border-[var(--st-sidebar-active-bar)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={creatingWs}
                aria-label="Create workspace"
                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#3650E0] text-white hover:bg-[#445EE8] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3" aria-label="Main navigation">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <div className="px-2.5 pb-0.5 text-[11px] font-medium uppercase tracking-wider text-[var(--st-sidebar-subtle)]">
              {group.label}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href, item.exact);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-[13px] font-medium transition-colors duration-150",
                    active
                      ? "bg-[var(--st-sidebar-active-bg)] text-[var(--st-sidebar-active-fg)]"
                      : "text-[var(--st-sidebar-muted)] hover:bg-[var(--st-sidebar-hover)] hover:text-white"
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[var(--st-sidebar-active-bar)]"
                    />
                  )}
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active ? "text-[var(--st-sidebar-active-bar)]" : "text-[var(--st-sidebar-subtle)]"
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* User profile footer */}
      <div className="border-t border-[var(--st-sidebar-border)] p-3">
        <div className="flex items-center gap-2.5 rounded-[6px] px-2 py-1.5">
          <StudioAvatar
            name={user.name}
            color={user.avatarColor}
            size="sm"
            className="ring-[var(--st-sidebar)]"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-semibold text-white">
              {user.name}
            </div>
            <div className="truncate text-[11px] text-[var(--st-sidebar-muted)]">
              {user.email}
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-[6px] p-1.5 text-[var(--st-sidebar-muted)] transition-colors hover:bg-[var(--st-sidebar-hover)] hover:text-[#F27973] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--st-page)] text-[var(--st-fg)]">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden lg:block shrink-0 border-r border-[var(--st-sidebar-border)] transition-all duration-150",
          isCanvasRoute ? "w-52" : "w-60"
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile navigation drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] border-r border-[var(--st-sidebar-border)]">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Flat studio top bar */}
        <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-[var(--st-border)] bg-[var(--st-surface)] px-4 lg:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-[6px] p-1.5 text-[var(--st-fg-muted)] hover:bg-[var(--st-surface-2)]"
              aria-label="Open navigation"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-8.5 w-52 sm:w-80 items-center gap-2 rounded-[6px] border border-[var(--st-border)] bg-[var(--st-page)] px-2.5 text-[12px] text-[var(--st-fg-muted)] transition-colors duration-150 hover:border-[var(--st-border-strong)] hover:text-[var(--st-fg)] cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-[var(--st-fg-subtle)]" />
              <span className="flex-1 text-left truncate">Search projects, goals, tasks...</span>
              <kbd className="hidden sm:inline-block rounded-[4px] border border-[var(--st-border)] bg-[var(--st-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--st-fg-subtle)]">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <StudioButton
              size="sm"
              onClick={() => setCreateProjectOpen(true)}
              className="h-8"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New project</span>
            </StudioButton>
            <div className="h-4 w-px bg-[var(--st-border)]" />
            <NotificationMenu />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              title={isDark ? "Switch to light theme" : "Switch to dark theme"}
              className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--st-fg-muted)] transition-colors duration-150 hover:bg-[var(--st-surface-2)] hover:text-[var(--st-fg)] cursor-pointer"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main
          className={cn(
            "min-h-0 flex-1 bg-[var(--st-page)]",
            isCanvasRoute ? "overflow-hidden" : "overflow-y-auto"
          )}
        >
          {children}
        </main>
      </div>

      <SearchModal workspaceId={activeWorkspaceId} />
      <CreateProjectDialog
        open={createProjectOpen}
        onClose={() => setCreateProjectOpen(false)}
        workspaceId={activeWorkspaceId}
        members={workspaceMembers}
        currentUserId={user.id}
      />
    </div>
  );
}
