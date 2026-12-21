import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, formatDistanceToNow, isPast, isToday, isTomorrow } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatShortDate(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  if (isToday(d)) return "Today";
  if (isTomorrow(d)) return "Tomorrow";
  return format(d, "MMM d, yyyy");
}

export function formatCompactDate(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return format(d, "MMM d");
}

export function formatRelativeTime(date: string | Date | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return formatDistanceToNow(d, { addSuffix: true });
}

export function isOverdue(date: string | Date | null | undefined, status?: string): boolean {
  if (!date || status === "completed" || status === "archived") return false;
  const d = typeof date === "string" ? new Date(date) : date;
  return !Number.isNaN(d.getTime()) && isPast(d) && !isToday(d);
}

export function safeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const AVATAR_COLORS = [
  "#4f46e5",
  "#0891b2",
  "#059669",
  "#d97706",
  "#e11d48",
  "#7c3aed",
  "#2563eb",
  "#0d9488",
];

export const PROJECT_COVER_COLORS = [
  "#4f46e5",
  "#2563eb",
  "#0891b2",
  "#059669",
  "#d97706",
  "#e11d48",
  "#7c3aed",
  "#334155",
];

export const FRAME_COLORS = [
  "#6366f1",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#f43f5e",
  "#8b5cf6",
  "#64748b",
];

export const STATUS_META = {
  // Task statuses
  backlog: { label: "Backlog", tone: "slate" },
  todo: { label: "To Do", tone: "zinc" },
  in_progress: { label: "In Progress", tone: "indigo" },
  in_review: { label: "In Review", tone: "amber" },
  completed: { label: "Completed", tone: "emerald" },
  // Goal statuses
  not_started: { label: "Not Started", tone: "slate" },
  at_risk: { label: "At Risk", tone: "amber" },
  blocked: { label: "Blocked", tone: "rose" },
  // Project statuses
  planning: { label: "Planning", tone: "slate" },
  active: { label: "Active", tone: "indigo" },
  on_hold: { label: "On Hold", tone: "amber" },
  archived: { label: "Archived", tone: "zinc" },
  // Milestone statuses
  upcoming: { label: "Upcoming", tone: "slate" },
  missed: { label: "Missed", tone: "rose" },
} as const;

export const PRIORITY_META = {
  low: { label: "Low", color: "#64748b" },
  medium: { label: "Medium", color: "#0ea5e9" },
  high: { label: "High", color: "#f59e0b" },
  urgent: { label: "Urgent", color: "#e11d48" },
} as const;

export const ROLE_META = {
  owner: { label: "Owner", level: 5 },
  admin: { label: "Admin", level: 4 },
  project_manager: { label: "Project Manager", level: 3 },
  member: { label: "Member", level: 2 },
  viewer: { label: "Viewer", level: 1 },
} as const;

export function extractMentions(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9._-]+)/g);
  if (!matches) return [];
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))];
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}
