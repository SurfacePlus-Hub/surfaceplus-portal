import "server-only";
import { mergeShop, readTaskSignals, type ShopSignals } from "@/lib/signals";

const TEAM_ID = "9009003906";
const LIST_IDS = [
  "901310662934",
  "901310662942",
  "901310662951",
  "901312097776",
  "1400600000005984",
];

const cache = globalThis as unknown as { clickupCache?: Map<string, { at: number; value: Map<string, ShopSignals> }> };

export async function shopSignalsFor(orderNumbers: string[]): Promise<Map<string, ShopSignals>> {
  const token = process.env.CLICKUP_API_TOKEN?.trim();
  const wanted = [...new Set(orderNumbers.map((number) => number.toUpperCase()))].sort();
  if (!token || !wanted.length) return new Map();
  const key = wanted.join(",");
  cache.clickupCache ??= new Map();
  const hit = cache.clickupCache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.value;
  const want = new Set(wanted);
  const found = new Map<string, ShopSignals>();
  for (const listId of LIST_IDS) {
    for (let page = 0; page < 2; page += 1) {
      const url = new URL(`https://api.clickup.com/api/v2/team/${TEAM_ID}/task`);
      url.searchParams.append("list_ids[]", listId);
      url.searchParams.set("page", String(page));
      url.searchParams.set("include_closed", "true");
      url.searchParams.set("subtasks", "true");
      url.searchParams.set("order_by", "updated");
      url.searchParams.set("reverse", "true");
      let tasks: unknown[] = [];
      try {
        const response = await fetch(url, {
          headers: { authorization: token },
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) break;
        const body = (await response.json()) as { tasks?: unknown[] };
        tasks = body.tasks ?? [];
      } catch {
        break;
      }
      if (!tasks.length) break;
      for (const task of tasks) {
        if (!task || typeof task !== "object") continue;
        const read = readTaskSignals(task as { name?: string; custom_fields?: [] });
        for (const number of read.soNumbers) {
          if (!want.has(number)) continue;
          const previous = found.get(number);
          found.set(number, previous ? mergeShop(previous, read.signals) : read.signals);
        }
      }
    }
  }
  cache.clickupCache.set(key, { at: Date.now(), value: found });
  return found;
}
