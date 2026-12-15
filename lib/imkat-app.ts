import "server-only";
import { sql } from "@/lib/db";
import { portal } from "@/lib/imkat-data";

export function appPortal() {
  return portal(sql);
}
