"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ToastItem {
  id: string;
  message: string;
  tone: "success" | "error" | "info";
}

interface ToastContextValue {
  toast: (message: string, tone?: "success" | "error" | "info") => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback(
    (message: string, tone: "success" | "error" | "info" = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-4), { id, message, tone }]);
      setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, 3800);
    },
    []
  );

  const dismiss = (id: string) =>
    setItems((prev) => prev.filter((item) => item.id !== id));

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2 max-w-sm w-full"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              "pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-[13px] shadow-lg bg-[var(--surface)]",
              item.tone === "error"
                ? "border-rose-500/40 text-rose-700 dark:text-rose-300"
                : item.tone === "success"
                  ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                  : "border-[var(--border)] text-[var(--fg)]"
            )}
          >
            {item.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-500" />
            ) : item.tone === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-500" />
            ) : (
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent)]" />
            )}
            <span className="flex-1 leading-snug text-[var(--fg)]">{item.message}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="text-[var(--fg-subtle)] hover:text-[var(--fg)] cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
