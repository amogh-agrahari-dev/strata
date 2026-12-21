"use client";

import React, { useEffect, useRef } from "react";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Clock,
  Circle,
  PauseCircle,
  Sparkles,
} from "lucide-react";
import { cn, getInitials } from "@/lib/utils";

export function StudioButton({
  className,
  variant = "primary",
  size = "md",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg" | "icon";
}) {
  const variants = {
    primary:
      "bg-[var(--st-accent)] text-[var(--st-accent-fg)] hover:bg-[var(--st-accent-hover)] border border-transparent",
    secondary:
      "bg-[var(--st-surface-2)] text-[var(--st-fg)] hover:bg-[var(--st-surface-3)] border border-[var(--st-border)]",
    outline:
      "bg-[var(--st-surface)] text-[var(--st-fg)] hover:bg-[var(--st-surface-2)] hover:border-[var(--st-border-strong)] border border-[var(--st-border)]",
    ghost:
      "bg-transparent text-[var(--st-fg-muted)] hover:text-[var(--st-fg)] hover:bg-[var(--st-surface-2)] border border-transparent",
    danger:
      "bg-[var(--st-red)] text-white hover:opacity-90 border border-transparent",
  };
  const sizes = {
    sm: "h-7.5 px-2.5 text-[12px] rounded-[6px] gap-1.5",
    md: "h-8.5 px-3 text-[13px] rounded-[6px] gap-1.5",
    lg: "h-10 px-4 text-[14px] rounded-[6px] gap-2",
    icon: "h-8 w-8 rounded-[6px] p-0 justify-center",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center font-medium transition-colors duration-150 whitespace-nowrap disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--st-accent)] cursor-pointer",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

export function StudioInput({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-8.5 w-full rounded-[6px] border border-[var(--st-border)] bg-[var(--st-surface)] px-2.5 text-[13px] text-[var(--st-fg)] placeholder:text-[var(--st-fg-subtle)] transition-colors duration-150 focus:outline-none focus:border-[var(--st-accent)] focus:ring-2 focus:ring-[var(--st-accent)]/18 disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

export function StudioSelect({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-8.5 w-full rounded-[6px] border border-[var(--st-border)] bg-[var(--st-surface)] px-2 text-[13px] text-[var(--st-fg)] transition-colors duration-150 focus:outline-none focus:border-[var(--st-accent)] focus:ring-2 focus:ring-[var(--st-accent)]/18",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function StudioTextarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-[6px] border border-[var(--st-border)] bg-[var(--st-surface)] px-2.5 py-2 text-[13px] text-[var(--st-fg)] placeholder:text-[var(--st-fg-subtle)] transition-colors duration-150 focus:outline-none focus:border-[var(--st-accent)] focus:ring-2 focus:ring-[var(--st-accent)]/18 disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

export function StudioLabel({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("block text-[12px] font-medium text-[var(--st-fg-muted)] mb-1", className)}
      {...props}
    />
  );
}

export type StudioTone = "neutral" | "cobalt" | "green" | "amber" | "red" | "violet";

export function StudioBadge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: StudioTone;
  className?: string;
  children: React.ReactNode;
}) {
  const styles: Record<StudioTone, string> = {
    neutral:
      "bg-[var(--st-surface-2)] text-[var(--st-fg-muted)] border-[var(--st-border)]",
    cobalt:
      "bg-[var(--st-accent-soft)] text-[var(--st-accent)] border-[var(--st-accent)]/25",
    green:
      "bg-[var(--st-green-soft)] text-[var(--st-green)] border-[var(--st-green-border)]",
    amber:
      "bg-[var(--st-amber-soft)] text-[var(--st-amber)] border-[var(--st-amber-border)]",
    red:
      "bg-[var(--st-red-soft)] text-[var(--st-red)] border-[var(--st-red-border)]",
    violet:
      "bg-[var(--st-violet-soft)] text-[var(--st-violet)] border-[var(--st-violet-border)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap",
        styles[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/**
 * Accessible status badge that ALWAYS combines an icon/shape with text (never color alone).
 */
export function StatusPill({ status }: { status: string }) {
  switch (status) {
    case "completed":
      return (
        <StudioBadge tone="green">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          Completed
        </StudioBadge>
      );
    case "active":
    case "in_progress":
      return (
        <StudioBadge tone="cobalt">
          <Clock className="h-3 w-3 shrink-0" />
          {status === "active" ? "Active" : "In Progress"}
        </StudioBadge>
      );
    case "in_review":
      return (
        <StudioBadge tone="violet">
          <Sparkles className="h-3 w-3 shrink-0" />
          In Review
        </StudioBadge>
      );
    case "at_risk":
    case "on_hold":
      return (
        <StudioBadge tone="amber">
          {status === "on_hold" ? (
            <PauseCircle className="h-3 w-3 shrink-0" />
          ) : (
            <AlertTriangle className="h-3 w-3 shrink-0" />
          )}
          {status === "on_hold" ? "On Hold" : "At Risk"}
        </StudioBadge>
      );
    case "blocked":
    case "missed":
      return (
        <StudioBadge tone="red">
          <AlertOctagon className="h-3 w-3 shrink-0" />
          {status === "missed" ? "Missed" : "Blocked"}
        </StudioBadge>
      );
    default:
      return (
        <StudioBadge tone="neutral">
          <Circle className="h-2.5 w-2.5 shrink-0" />
          {status.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())}
        </StudioBadge>
      );
  }
}

export function StudioPanel({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-[10px] border border-[var(--st-border)] bg-[var(--st-surface)]",
        className
      )}
      {...props}
    />
  );
}

export function StudioAvatar({
  name,
  color = "#3650E0",
  size = "sm",
  className,
}: {
  name: string;
  color?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const sizes = {
    xs: "h-5 w-5 text-[9px]",
    sm: "h-6.5 w-6.5 text-[10px]",
    md: "h-8 w-8 text-[12px]",
    lg: "h-10 w-10 text-[13px]",
  };
  return (
    <span
      title={name}
      style={{ backgroundColor: color }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-[var(--st-surface)] select-none",
        sizes[size],
        className
      )}
    >
      {getInitials(name)}
    </span>
  );
}

export function StudioProgress({
  value,
  color,
  className,
}: {
  value: number;
  color?: string;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const fill =
    color ??
    (clamped >= 100
      ? "var(--st-green)"
      : clamped >= 50
        ? "var(--st-accent)"
        : "var(--st-fg-subtle)");
  return (
    <div
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-[var(--st-surface-3)]", className)}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full transition-all duration-200"
        style={{ width: `${clamped}%`, backgroundColor: fill }}
      />
    </div>
  );
}

export function StudioSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn("animate-pulse rounded-[6px] bg-[var(--st-surface-2)]", className)}
      aria-hidden="true"
    />
  );
}

export function StudioEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-[var(--st-border-strong)] bg-[var(--st-surface)] px-6 py-12 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-[6px] border border-[var(--st-border)] bg-[var(--st-surface-2)] text-[var(--st-fg-muted)]">
        {icon}
      </div>
      <h3 className="text-[14px] font-semibold text-[var(--st-fg)]">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] text-[var(--st-fg-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function StudioDialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidth = "560px",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = React.useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="studio-dialog"
      style={{ maxWidth: `min(94vw, ${maxWidth})` }}
      onClose={() => {
        if (ref.current) ref.current.returnValue = "";
        onClose();
      }}
      onClick={(e) => {
        const dialog = ref.current;
        if (!dialog || e.target !== dialog) return;
        const r = dialog.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        ) {
          onClose();
        }
      }}
    >
      <div className="flex items-start justify-between gap-4 border-b border-[var(--st-border)] px-5 py-3.5">
        <div className="min-w-0">
          <h1 id={titleId} className="font-display text-[16px] font-semibold text-[var(--st-fg)]">
            {title}
          </h1>
          {description && (
            <p className="mt-0.5 text-[12px] text-[var(--st-fg-muted)]">{description}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="rounded-[6px] p-1 text-[var(--st-fg-muted)] hover:bg-[var(--st-surface-2)] hover:text-[var(--st-fg)] cursor-pointer transition-colors duration-150"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="max-h-[78vh] overflow-y-auto px-5 py-4">{children}</div>
    </dialog>
  );
}
