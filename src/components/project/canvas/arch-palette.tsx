"use client";

import React, { useState } from "react";
import {
  Monitor,
  Smartphone,
  Shield,
  Split,
  Server,
  Cog,
  Database,
  Zap,
  Layers,
  HardDrive,
  Lock,
  Cloud,
  GitBranch,
  X,
  LayoutTemplate,
  Blocks,
} from "lucide-react";
import {
  ARCH_COMPONENTS,
  ARCH_TEMPLATES,
  type ArchComponentPreset,
  type ArchKind,
  type ArchTemplate,
} from "./arch-presets";
import { cn } from "@/lib/utils";

export function ArchIcon({
  kind,
  className,
  style,
}: {
  kind?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const props = { className: cn("h-3.5 w-3.5 shrink-0", className), style };
  switch (kind as ArchKind) {
    case "client":
      return <Monitor {...props} />;
    case "mobile":
      return <Smartphone {...props} />;
    case "gateway":
      return <Shield {...props} />;
    case "lb":
      return <Split {...props} />;
    case "service":
      return <Server {...props} />;
    case "worker":
      return <Cog {...props} />;
    case "database":
      return <Database {...props} />;
    case "cache":
      return <Zap {...props} />;
    case "queue":
      return <Layers {...props} />;
    case "storage":
      return <HardDrive {...props} />;
    case "auth":
      return <Lock {...props} />;
    case "cloud":
      return <Cloud {...props} />;
    case "router":
      return <GitBranch {...props} />;
    default:
      return <Server {...props} />;
  }
}

export function ArchPalette({
  open,
  onClose,
  onAddComponent,
  onInsertTemplate,
}: {
  open: boolean;
  onClose: () => void;
  onAddComponent: (preset: ArchComponentPreset) => void;
  onInsertTemplate: (template: ArchTemplate) => void;
}) {
  const [tab, setTab] = useState<"components" | "templates">("components");

  if (!open) return null;

  const categories = ["Entry", "Compute", "Data", "Infra"] as const;

  return (
    <div className="absolute bottom-20 left-1/2 z-30 w-[min(94vw,440px)] -translate-x-1/2 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
        <div className="inline-flex rounded-md bg-[var(--surface-2)] p-0.5">
          <button
            type="button"
            onClick={() => setTab("components")}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium cursor-pointer",
              tab === "components"
                ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs"
                : "text-[var(--fg-muted)]"
            )}
          >
            <Blocks className="h-3 w-3" /> Components
          </button>
          <button
            type="button"
            onClick={() => setTab("templates")}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium cursor-pointer",
              tab === "templates"
                ? "bg-[var(--surface)] text-[var(--fg)] shadow-xs"
                : "text-[var(--fg-muted)]"
            )}
          >
            <LayoutTemplate className="h-3 w-3" /> Blueprints
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close architecture palette"
          className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {tab === "components" ? (
        <div className="max-h-72 overflow-y-auto p-3 space-y-3">
          <p className="text-[10.5px] text-[var(--fg-muted)]">
            Click or drag any backend block onto the canvas. Connect any two handles in any direction.
          </p>
          {categories.map((cat) => (
            <div key={cat} className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
                {cat}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ARCH_COMPONENTS.filter((c) => c.category === cat).map((preset) => (
                  <button
                    key={preset.kind}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("application/strata-arch", preset.kind);
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onClick={() => {
                      onAddComponent(preset);
                    }}
                    className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-left transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/40 cursor-pointer"
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white"
                      style={{ backgroundColor: preset.color }}
                    >
                      <ArchIcon kind={preset.kind} className="h-3.5 w-3.5 text-white" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[11.5px] font-medium text-[var(--fg)]">
                        {preset.label}
                      </div>
                      <div className="truncate text-[9.5px] text-[var(--fg-subtle)]">
                        {preset.subtitle}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="max-h-72 overflow-y-auto p-3 space-y-2">
          <p className="text-[10.5px] text-[var(--fg-muted)]">
            Insert a pre-wired system architecture blueprint onto the current board.
          </p>
          {ARCH_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                onInsertTemplate(tpl);
                onClose();
              }}
              className="flex w-full flex-col gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-left transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/35 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--fg)]">{tpl.name}</span>
                <span className="text-[10px] font-medium text-[var(--accent)]">Insert →</span>
              </div>
              <span className="text-[11px] text-[var(--fg-muted)]">{tpl.description}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
