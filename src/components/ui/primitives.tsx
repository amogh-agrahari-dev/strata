"use client";

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn, getInitials } from "@/lib/utils";

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "lg" | "icon";
}) {
  const variants = {
    primary:
      "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] border border-transparent shadow-xs",
    secondary:
      "bg-[var(--surface-2)] text-[var(--fg)] hover:bg-[var(--surface-3)] border border-[var(--border)]",
    outline:
      "bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface-2)] border border-[var(--border)]",
    ghost:
      "bg-transparent text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] border border-transparent",
    danger:
      "bg-rose-600 text-white hover:bg-rose-700 border border-transparent",
  };
  const sizes = {
    sm: "h-7.5 px-2.5 text-xs rounded-md gap-1.5",
    md: "h-8.5 px-3 text-[13px] rounded-md gap-1.5",
    lg: "h-10 px-4 text-sm rounded-lg gap-2",
    icon: "h-8 w-8 rounded-md p-0 justify-center",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center font-medium transition-colors whitespace-nowrap disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] cursor-pointer",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-8.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] transition-colors focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15 disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-[13px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] transition-colors focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15 disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-8.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-[13px] text-[var(--fg)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("block text-xs font-medium text-[var(--fg-muted)] mb-1", className)}
      {...props}
    />
  );
}

export function Badge({
  className,
  tone = "slate",
  children,
}: {
  className?: string;
  tone?: "slate" | "zinc" | "indigo" | "amber" | "emerald" | "rose" | "sky";
  children: React.ReactNode;
}) {
  const tones = {
    slate:
      "bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-500/20",
    zinc: "bg-zinc-500/12 text-zinc-700 dark:text-zinc-300 border-zinc-500/20",
    indigo:
      "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
    amber:
      "bg-amber-500/14 text-amber-800 dark:text-amber-300 border-amber-500/25",
    emerald:
      "bg-emerald-500/14 text-emerald-800 dark:text-emerald-300 border-emerald-500/25",
    rose: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25",
    sky: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap leading-4",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Avatar({
  name,
  color = "#4f46e5",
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
    md: "h-8 w-8 text-xs",
    lg: "h-10 w-10 text-sm",
  };
  return (
    <span
      title={name}
      style={{ backgroundColor: color }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-[var(--surface)] select-none",
        sizes[size],
        className
      )}
    >
      {getInitials(name)}
    </span>
  );
}

export function ProgressBar({
  value,
  className,
  color,
  height = "sm",
}: {
  value: number;
  className?: string;
  color?: string;
  height?: "xs" | "sm" | "md";
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const h = height === "xs" ? "h-1" : height === "md" ? "h-2" : "h-1.5";
  const fill =
    color ??
    (clamped >= 100
      ? "#10b981"
      : clamped >= 65
        ? "var(--accent)"
        : clamped >= 30
          ? "#0ea5e9"
          : "#94a3b8");
  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-full bg-[var(--surface-3)]",
        h,
        className
      )}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{ width: `${clamped}%`, backgroundColor: fill }}
      />
    </div>
  );
}

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-lg border border-[var(--border)] bg-[var(--surface)]",
        className
      )}
      {...props}
    />
  );
}

export function Modal({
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
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      style={{ maxWidth: `min(94vw, ${maxWidth})` }}
      onClose={() => {
        if (ref.current) ref.current.returnValue = "";
        onClose();
      }}
      onClick={(e) => {
        // Light-dismiss fallback when clicking backdrop outside dialog rect
        const dialog = ref.current;
        if (!dialog || e.target !== dialog) return;
        const r = dialog.getBoundingClientRect();
        const outside =
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom;
        if (outside) onClose();
      }}
    >
      <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-3.5">
        <div className="min-w-0">
          <h1 id={titleId} className="text-[15px] font-semibold text-[var(--fg)]">
            {title}
          </h1>
          {description && (
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{description}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="rounded-md p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="max-h-[78vh] overflow-y-auto px-5 py-4">{children}</div>
    </dialog>
  );
}

export function EmptyState({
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
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--surface)]/50 px-6 py-12 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--surface-2)] text-[var(--fg-muted)]">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[var(--fg)]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[var(--fg-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
