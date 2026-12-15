import "server-only";
import { cookies } from "next/headers";
import { sql } from "@/lib/db";
import { hashEquals, randomCode, randomToken, sha256 } from "@/lib/hash";
import { callerAddress } from "@/lib/caller";
import { contactAllowed, normalizeEmail, odooConfigured, type AccessContact } from "@/lib/policy";
import { ensureStaffContacts } from "@/lib/staff";
import { csrfDecision } from "@/lib/safety";

const SESSION_COOKIE = "sp_session";
const PREVIEW_COOKIE = "sp_preview";
const SESSION_SECONDS = 60 * 60 * 24 * 14;

export type SessionUser = {
  contactId: string;
  email: string;
  name: string;
  role: "customer" | "staff";
  companyId: string | null;
  companyName: string | null;
};

type ContactRow = {
  id: string;
  email: string;
  name: string;
  role: string;
  company_id: string | null;
  company_name: string | null;
  status: string;
};

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "cache-control": "private, no-store" } });
}

export function rejectCrossSite(request: Request): Response | null {
  const decision = csrfDecision(
    { site: request.headers.get("sec-fetch-site"), origin: request.headers.get("origin") },
    request.method,
  );
  return decision === "deny" ? json({ error: "Forbidden" }, 403) : null;
}

function asUser(row: ContactRow): SessionUser | null {
  const access: AccessContact = {
    role: row.role,
    email: row.email,
    companyId: row.company_id,
    status: row.status,
  };
  if (!contactAllowed(access)) return null;
  if (row.role !== "customer" && row.role !== "staff") return null;
  return {
    contactId: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    companyId: row.company_id,
    companyName: row.company_name || null,
  };
}

export async function lookupContact(email: string): Promise<{ user: SessionUser | null; disabled: boolean }> {
  await ensureStaffContacts();
  const rows = await sql<ContactRow>(
    "select id, email, name, role, company_id, company_name, status from contacts where email = $1",
    [normalizeEmail(email)],
  );
  const row = rows[0];
  if (!row) return { user: null, disabled: false };
  if (row.status === "disabled") return { user: null, disabled: true };
  return { user: asUser(row), disabled: false };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (!raw || raw.length < 20 || raw.length > 200) return null;
  const rows = await sql<ContactRow>(
    `select c.id, c.email, c.name, c.role, c.company_id, c.company_name, c.status
     from sessions s
     join contacts c on c.id = s.contact_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(raw)],
  );
  return rows[0] ? asUser(rows[0]) : null;
}

export async function companyIsKnown(companyId: string): Promise<boolean> {
  if (!/^[A-Za-z0-9:_-]{1,80}$/.test(companyId)) return false;
  const contacts = await sql("select 1 as ok from contacts where company_id = $1 limit 1", [companyId]);
  if (contacts.length) return true;
  if (odooConfigured()) return false;
  const companies = await sql("select 1 as ok from companies where id = $1 limit 1", [companyId]);
  return companies.length > 0;
}

export type PortalContext = {
  user: SessionUser;
  companyId: string | null;
  companyName: string | null;
  preview: boolean;
};

export async function getPortalContext(): Promise<PortalContext | null> {
  const user = await getSessionUser();
  if (!user) return null;
  if (user.role === "customer") {
    return { user, companyId: user.companyId, companyName: user.companyName, preview: false };
  }
  const requested = (await cookies()).get(PREVIEW_COOKIE)?.value ?? "";
  if (requested && (await companyIsKnown(requested))) {
    const names = await sql<{ company_name: string }>(
      "select company_name from contacts where company_id = $1 and company_name <> '' limit 1",
      [requested],
    );
    let companyName = names[0]?.company_name ?? null;
    if (!companyName && !odooConfigured()) {
      const companies = await sql<{ name: string }>("select name from companies where id = $1", [requested]);
      companyName = companies[0]?.name ?? null;
    }
    return { user, companyId: requested, companyName, preview: true };
  }
  return { user, companyId: null, companyName: null, preview: false };
}

function secureCookie(request?: Request): boolean {
  if ((process.env.CURSOR_APP_ID?.trim() ?? "") !== "") return true;
  return request?.headers.get("x-forwarded-proto") === "https";
}

export async function startSession(contactId: string, request?: Request): Promise<void> {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  await sql("insert into sessions (token_hash, contact_id, expires_at) values ($1, $2, $3)", [
    sha256(token),
    contactId,
    expires,
  ]);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(request),
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (raw) await sql("delete from sessions where token_hash = $1", [sha256(raw)]);
  jar.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  jar.set(PREVIEW_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export async function setPreviewCompany(companyId: string | null, request?: Request): Promise<void> {
  const jar = await cookies();
  if (!companyId) {
    jar.set(PREVIEW_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
    return;
  }
  jar.set(PREVIEW_COOKIE, companyId, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(request),
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function revokeSessions(contactId: string): Promise<void> {
  await sql("delete from sessions where contact_id = $1", [contactId]);
}

const ATTEMPT_WINDOW = "15 minutes";
const CODE_GUESSES = 5;
const CODES_PER_WINDOW = 5;

async function pruneAuthState(): Promise<void> {
  await sql(`delete from auth_attempts where created_at < now() - interval '${ATTEMPT_WINDOW}'`);
  await sql("delete from login_codes where expires_at < now() - interval '1 day'");
}

export async function tooManyAttempts(email: string, kind: string, limit: number): Promise<boolean> {
  const rows = await sql<{ count: string }>(
    `select count(*)::text as count from auth_attempts
     where email = $1 and kind = $2 and created_at > now() - interval '${ATTEMPT_WINDOW}'`,
    [normalizeEmail(email), kind],
  );
  return Number(rows[0]?.count ?? 0) >= limit;
}

export async function recordAttempt(email: string, kind: string): Promise<void> {
  await sql("insert into auth_attempts (id, email, kind) values ($1, $2, $3)", [
    randomToken(),
    normalizeEmail(email),
    kind,
  ]);
}

const AUTH_LIMITS = {
  request: { email: 5, ip: 20 },
  verify: { email: 8, ip: 30 },
  confirm: { email: 8, ip: 20 },
  reorder: { email: 5, ip: 12 },
  handoff: { email: 5, ip: 10 },
} as const;

export type AuthKind = keyof typeof AUTH_LIMITS;

function callerKey(request: Request): string {
  return `ip:${sha256(callerAddress(request.headers)).slice(0, 32)}`;
}

export async function authLimited(request: Request, email: string, kind: AuthKind): Promise<boolean> {
  await pruneAuthState();
  const limits = AUTH_LIMITS[kind];
  const normalized = normalizeEmail(email);
  if (normalized && (await tooManyAttempts(normalized, kind, limits.email))) return true;
  if (await tooManyAttempts(callerKey(request), `${kind}-ip`, limits.ip)) return true;
  return false;
}

export async function noteAuth(request: Request, email: string, kind: AuthKind): Promise<void> {
  await pruneAuthState();
  const normalized = normalizeEmail(email);
  if (normalized) await recordAttempt(normalized, kind);
  await recordAttempt(callerKey(request), `${kind}-ip`);
}

export async function issueLogin(contactId: string): Promise<{ code: string; token: string } | null> {
  const recent = await sql<{ count: string }>(
    `select count(*)::text as count from login_codes
     where contact_id = $1 and created_at > now() - interval '${ATTEMPT_WINDOW}'`,
    [contactId],
  );
  if (Number(recent[0]?.count ?? 0) >= CODES_PER_WINDOW) return null;
  await sql("update login_codes set consumed_at = now() where contact_id = $1 and consumed_at is null", [contactId]);
  const code = randomCode();
  const token = randomToken();
  const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  await sql(
    "insert into login_codes (id, contact_id, code_hash, token_hash, expires_at, failures) values ($1, $2, $3, $4, $5, 0)",
    [randomToken(), contactId, sha256(code), sha256(token), expires],
  );
  return { code, token };
}

export async function consumeCode(email: string, code: string): Promise<{ user: SessionUser | null; locked: boolean }> {
  const { user } = await lookupContact(email);
  if (!user || !/^\d{6}$/.test(code)) return { user: null, locked: false };
  const rows = await sql<{ id: string; code_hash: string; failures: number }>(
    `select id, code_hash, failures from login_codes
     where contact_id = $1 and consumed_at is null and expires_at > now()
     order by created_at desc limit 1`,
    [user.contactId],
  );
  const current = rows[0];
  if (!current) return { user: null, locked: false };
  if (hashEquals(current.code_hash, sha256(code))) {
    await sql("update login_codes set consumed_at = now() where contact_id = $1 and consumed_at is null", [user.contactId]);
    return { user, locked: false };
  }
  const failures = Number(current.failures) + 1;
  if (failures >= CODE_GUESSES) {
    await sql("update login_codes set failures = $2, consumed_at = now() where id = $1", [current.id, failures]);
    return { user: null, locked: true };
  }
  await sql("update login_codes set failures = $2 where id = $1", [current.id, failures]);
  return { user: null, locked: false };
}

export async function consumeToken(token: string): Promise<SessionUser | null> {
  if (token.length < 20 || token.length > 200) return null;
  const rows = await sql<{ id: string; contact_id: string }>(
    `select id, contact_id from login_codes
     where token_hash = $1 and consumed_at is null and expires_at > now()`,
    [sha256(token)],
  );
  const row = rows[0];
  if (!row) return null;
  await sql("update login_codes set consumed_at = now() where id = $1", [row.id]);
  const contacts = await sql<ContactRow>(
    "select id, email, name, role, company_id, company_name, status from contacts where id = $1",
    [row.contact_id],
  );
  return contacts[0] ? asUser(contacts[0]) : null;
}

export async function requireUser(request: Request): Promise<SessionUser | Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    const denied = rejectCrossSite(request);
    if (denied) return denied;
  }
  const user = await getSessionUser();
  if (!user) return json({ error: "Sign in required." }, 401);
  return user;
}

export async function requireStaff(request: Request): Promise<SessionUser | Response> {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (user.role !== "staff") return json({ error: "That page is for Surface Plus staff." }, 403);
  return user;
}

export async function requireCompany(request: Request): Promise<PortalContext | Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    const denied = rejectCrossSite(request);
    if (denied) return denied;
  }
  const context = await getPortalContext();
  if (!context) return json({ error: "Sign in required." }, 401);
  if (!context.companyId) return json({ error: "Choose a customer to preview first." }, 403);
  if (context.preview && request.method !== "GET" && request.method !== "HEAD") {
    return json({ error: "You're previewing this account. Exit preview before sending anything." }, 403);
  }
  return context;
}
