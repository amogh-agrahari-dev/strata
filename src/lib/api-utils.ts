import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "@/lib/auth/session";
import { CyclicDependencyError } from "@/lib/domain/dependencies";

export function apiError(err: unknown) {
  if (err instanceof UnauthorizedError) {
    return NextResponse.json({ error: err.message }, { status: 401 });
  }
  if (err instanceof ForbiddenError) {
    return NextResponse.json({ error: err.message }, { status: 403 });
  }
  if (err instanceof NotFoundError) {
    return NextResponse.json({ error: err.message }, { status: 404 });
  }
  if (err instanceof CyclicDependencyError) {
    return NextResponse.json(
      { error: err.message, cyclePath: err.cyclePath },
      { status: 409 }
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: err.issues[0]?.message ?? "Invalid input", issues: err.issues },
      { status: 400 }
    );
  }
  console.error("[API Error]", err);
  const message = err instanceof Error ? err.message : "Internal server error";
  return NextResponse.json({ error: message }, { status: 500 });
}

export function parseOptionalDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(d.getTime()) ? null : d;
}
