"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Layers, ArrowRight, Sparkles } from "lucide-react";
import { Button, Input, Label } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

export function LoginForm({ redirectTo = "/" }: { redirectTo?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Sign in failed", "error");
        return;
      }
      router.push(redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="email">Work email</Label>
        <Input
          id="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <Button type="submit" className="w-full h-9.5" disabled={loading}>
        {loading ? "Signing in..." : "Sign in"}
        {!loading && <ArrowRight className="h-3.5 w-3.5" />}
      </Button>
      <p className="text-center text-xs text-[var(--fg-muted)]">
        New to Strata?{" "}
        <Link href="/register" className="font-medium text-[var(--accent)] hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm({ redirectTo = "/" }: { redirectTo?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [includeSampleProject, setIncludeSampleProject] = useState(true);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          workspaceName: workspaceName || undefined,
          includeSampleProject,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Registration failed", "error");
        return;
      }
      toast("Workspace created successfully", "success");
      router.push(redirectTo);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div>
        <Label htmlFor="name">Full name</Label>
        <Input
          id="name"
          required
          placeholder="Alex Rivera"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="reg-email">Work email</Label>
        <Input
          id="reg-email"
          type="email"
          required
          autoComplete="email"
          placeholder="alex@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="reg-password">Password</Label>
        <Input
          id="reg-password"
          type="password"
          required
          minLength={6}
          autoComplete="new-password"
          placeholder="At least 6 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <div>
        <Label htmlFor="workspace">Workspace name (optional)</Label>
        <Input
          id="workspace"
          placeholder="Acme Product Team"
          value={workspaceName}
          onChange={(e) => setWorkspaceName(e.target.value)}
        />
      </div>
      <label className="flex items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 cursor-pointer">
        <input
          type="checkbox"
          checked={includeSampleProject}
          onChange={(e) => setIncludeSampleProject(e.target.checked)}
          className="mt-0.5 accent-[var(--accent)]"
        />
        <span className="text-xs leading-snug text-[var(--fg)]">
          <span className="inline-flex items-center gap-1 font-medium">
            <Sparkles className="h-3 w-3 text-[var(--accent)]" />
            Include sample E-Commerce Platform project
          </span>
          <span className="block text-[var(--fg-muted)] mt-0.5">
            Pre-populates multi-board canvases, 3-level nested goals, dependencies, and teammates in PostgreSQL.
          </span>
        </span>
      </label>
      <Button type="submit" className="w-full h-9.5" disabled={loading}>
        {loading ? "Creating workspace..." : "Create workspace"}
        {!loading && <ArrowRight className="h-3.5 w-3.5" />}
      </Button>
      <p className="text-center text-xs text-[var(--fg-muted)]">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-[var(--accent)] hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen grid lg:grid-cols-[1.05fr_0.95fr] bg-[var(--bg)]">
      <div className="hidden lg:flex flex-col justify-between border-r border-[var(--border)] bg-[var(--surface)] p-10">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-white">
            <Layers className="h-4.5 w-4.5" />
          </div>
          <span className="text-base font-semibold tracking-tight">Strata</span>
        </div>

        <div className="max-w-md space-y-6">
          <div className="space-y-2.5">
            <h2 className="text-2xl font-semibold tracking-tight leading-tight">
              Visual planning connected directly to execution.
            </h2>
            <p className="text-sm leading-relaxed text-[var(--fg-muted)]">
              Design multi-board project canvases, break objectives into deeply nested goals, enforce typed dependencies, and balance team capacity — backed by a single live source of truth.
            </p>
          </div>
          <div className="grid gap-3 pt-2">
            {[
              {
                title: "Multi-board Infinite Canvas",
                desc: "Frames, 8 block types, semantic connectors, version snapshots, and real-time cursors.",
              },
              {
                title: "Bidirectional Goal Hierarchy",
                desc: "Jump straight from any nested goal or task to its canvas node and back.",
              },
              {
                title: "Dependency & Capacity Engine",
                desc: "FS/SS/FF/SF blocking with cycle prevention and effort-based team utilization.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3"
              >
                <div className="text-[13px] font-semibold text-[var(--fg)]">{item.title}</div>
                <div className="text-xs text-[var(--fg-muted)] mt-0.5">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-[var(--fg-subtle)]">
          Strata Collaborative Planning Platform
        </div>
      </div>

      <div className="flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex items-center gap-2 lg:hidden justify-center">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] text-white">
              <Layers className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold">Strata</span>
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
            <p className="text-xs text-[var(--fg-muted)]">{subtitle}</p>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
