"use client";

import React, { useEffect, useState } from "react";
import { Monitor, Sun, Moon } from "lucide-react";
import { Button, Card, Input, Label } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

export function SettingsView({
  user,
}: {
  user: {
    id: string;
    name: string;
    email: string;
    jobTitle: string;
    weeklyCapacityHours: number;
  };
}) {
  const { toast } = useToast();
  const [name, setName] = useState(user.name);
  const [jobTitle, setJobTitle] = useState(user.jobTitle);
  const [capacity, setCapacity] = useState(String(user.weeklyCapacityHours));
  const [theme, setTheme] = useState<"system" | "light" | "dark">("system");
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("color-scheme");
      setTheme(stored === "light" || stored === "dark" ? stored : "system");
    } catch {
      setTheme("system");
    }
    fetch("/api/notifications/preferences")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => json?.preferences && setPrefs(json.preferences));
  }, []);

  function applyTheme(next: "system" | "light" | "dark") {
    setTheme(next);
    const meta = document.querySelector('meta[name="color-scheme"]');
    try {
      if (next === "system") {
        localStorage.removeItem("color-scheme");
        meta?.setAttribute("content", "light dark");
      } else {
        localStorage.setItem("color-scheme", next);
        meta?.setAttribute("content", next);
      }
    } catch {
      meta?.setAttribute("content", next === "system" ? "light dark" : next);
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          jobTitle: jobTitle.trim(),
          weeklyCapacityHours: Number(capacity) || 40,
        }),
      });
      if (!res.ok) {
        toast("Could not save profile", "error");
        return;
      }
      toast("Profile updated", "success");
    } finally {
      setSaving(false);
    }
  }

  async function togglePref(key: string, val: boolean) {
    setPrefs((prev) => ({ ...prev, [key]: val }));
    await fetch("/api/notifications/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: val }),
    });
  }

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <p className="text-xs text-[var(--fg-muted)] mt-0.5">
          Manage your profile, appearance, capacity, and notification preferences.
        </p>
      </div>

      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold">Profile</h2>
        <form onSubmit={saveProfile} className="space-y-3.5">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Full name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label>Email</Label>
              <Input value={user.email} disabled />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Job title</Label>
              <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
            </div>
            <div>
              <Label>Default weekly capacity (hours)</Label>
              <Input
                type="number"
                min={1}
                max={100}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save profile"}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold">Appearance</h2>
        <p className="text-xs text-[var(--fg-muted)]">
          Choose whether Strata follows your OS theme or pins Light or Dark mode.
        </p>
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          {(
            [
              { id: "system", label: "System", icon: Monitor },
              { id: "light", label: "Light", icon: Sun },
              { id: "dark", label: "Dark", icon: Moon },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => applyTheme(opt.id)}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-medium cursor-pointer transition-colors",
                  theme === opt.id
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] hover:bg-[var(--surface-2)]"
                )}
              >
                <Icon className="h-4 w-4" />
                {opt.label}
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold">Notifications</h2>
        <div className="divide-y divide-[var(--border)]">
          {[
            { key: "inAppAssignments", label: "Task & goal assignments" },
            { key: "inAppMentions", label: "@mentions in comments" },
            { key: "inAppUnblocked", label: "Dependency unblocked alerts" },
            { key: "inAppGoalUpdates", label: "Goal progress & status updates" },
            { key: "inAppDeadlines", label: "Upcoming deadline reminders" },
            { key: "inAppMilestones", label: "Milestone completions" },
            { key: "emailInvites", label: "Email invitations" },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between py-2.5 text-xs cursor-pointer"
            >
              <span>{item.label}</span>
              <input
                type="checkbox"
                checked={prefs[item.key] !== false}
                onChange={(e) => togglePref(item.key, e.target.checked)}
                className="accent-[var(--accent)] h-4 w-4"
              />
            </label>
          ))}
        </div>
      </Card>
    </div>
  );
}
