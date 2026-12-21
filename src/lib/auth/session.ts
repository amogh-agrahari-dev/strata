import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { nanoid } from "nanoid";
import { getDb, schema } from "@/db";
import { generateToken, hashToken } from "./password";

export const SESSION_COOKIE_NAME = "strata_session";
export const ACTIVE_WORKSPACE_COOKIE = "strata_workspace";
const SESSION_DAYS = 14;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  avatarUrl: string | null;
  jobTitle: string;
  weeklyCapacityHours: number;
}

function isSecureCookie(): boolean {
  const url = process.env.NEXT_PUBLIC_APP_URL ?? "";
  return url.startsWith("https://");
}

export async function createSession(userId: string): Promise<string> {
  const db = await getDb();
  const rawToken = generateToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  await db.insert(schema.sessions).values({
    id: `ses_${nanoid(16)}`,
    userId,
    tokenHash,
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookie(),
    path: "/",
    expires: expiresAt,
  });

  return rawToken;
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const db = await getDb();
    await db
      .delete(schema.sessions)
      .where(eq(schema.sessions.tokenHash, hashToken(token)));
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(ACTIVE_WORKSPACE_COOKIE);
}

export async function getSessionUser(): Promise<AuthUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const db = await getDb();
    const tokenHash = hashToken(token);
    const rows = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        avatarColor: schema.users.avatarColor,
        avatarUrl: schema.users.avatarUrl,
        jobTitle: schema.users.jobTitle,
        weeklyCapacityHours: schema.users.weeklyCapacityHours,
      })
      .from(schema.sessions)
      .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
      .where(
        and(
          eq(schema.sessions.tokenHash, tokenHash),
          gt(schema.sessions.expiresAt, new Date())
        )
      )
      .limit(1);

    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function getActiveWorkspaceId(userId: string): Promise<string | null> {
  const cookieStore = await cookies();
  const preferred = cookieStore.get(ACTIVE_WORKSPACE_COOKIE)?.value;
  const db = await getDb();

  if (preferred) {
    const membership = await db
      .select({ workspaceId: schema.workspaceMembers.workspaceId })
      .from(schema.workspaceMembers)
      .where(
        and(
          eq(schema.workspaceMembers.workspaceId, preferred),
          eq(schema.workspaceMembers.userId, userId)
        )
      )
      .limit(1);
    if (membership[0]) return preferred;
  }

  const first = await db
    .select({ workspaceId: schema.workspaceMembers.workspaceId })
    .from(schema.workspaceMembers)
    .where(eq(schema.workspaceMembers.userId, userId))
    .limit(1);

  return first[0]?.workspaceId ?? null;
}

export async function setActiveWorkspaceCookie(workspaceId: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_WORKSPACE_COOKIE, workspaceId, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookie(),
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export class UnauthorizedError extends Error {
  status = 401;
  constructor(message = "Authentication required") {
    super(message);
  }
}

export class ForbiddenError extends Error {
  status = 403;
  constructor(message = "You do not have permission to perform this action") {
    super(message);
  }
}

export class NotFoundError extends Error {
  status = 404;
  constructor(message = "Resource not found") {
    super(message);
  }
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getSessionUser();
  if (!user) throw new UnauthorizedError();
  return user;
}
