import "server-only";
import { sql } from "@/lib/db";
import { randomToken } from "@/lib/hash";
import { normalizeEmail } from "@/lib/policy";

const cache = globalThis as unknown as { staffSeed?: Promise<void> };

/** Comma, semicolon, or whitespace separated staff logins. Empty when unset. */
export function staffEmailList(): string[] {
  const raw = process.env.STAFF_EMAILS?.trim() ?? "";
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;\s]+/)) {
    const email = normalizeEmail(part);
    if (!email.includes("@") || email.length > 200 || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
    if (out.length >= 20) break;
  }
  return out;
}

async function seedStaff(): Promise<void> {
  for (const email of staffEmailList()) {
    const existing = await sql<{ id: string }>("select id from contacts where email = $1", [email]);
    if (existing.length) continue;
    try {
      await sql(
        `insert into contacts (id, company_id, company_name, name, email, role, status)
         values ($1, null, 'Surface Plus', 'Surface Plus staff', $2, 'staff', 'active')`,
        [`ct_${randomToken().slice(0, 12)}`, email],
      );
    } catch {
      const again = await sql<{ id: string }>("select id from contacts where email = $1", [email]);
      if (!again.length) throw new Error("staff_seed_failed");
    }
  }
}

export function ensureStaffContacts(): Promise<void> {
  cache.staffSeed ??= seedStaff().catch((error: unknown) => {
    cache.staffSeed = undefined;
    throw error;
  });
  return cache.staffSeed;
}
