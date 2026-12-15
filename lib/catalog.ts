import type { CatalogItem, JobOption, PortalOrder } from "@/lib/types";

export function catalogFrom(orders: PortalOrder[], query: string): CatalogItem[] {
  const items = new Map<string, CatalogItem>();
  for (const order of orders) {
    for (const line of order.lines) {
      const id = line.productId || `desc_${line.description}`;
      if (items.has(id)) continue;
      items.set(id, {
        id,
        sku: line.sku,
        description: line.description,
        unit: line.unit,
        lastQty: line.qty,
        lastUnitPriceCents: line.unitPriceCents,
      });
    }
  }
  const needle = query.trim().toLowerCase();
  return [...items.values()]
    .filter((item) => !needle || `${item.description} ${item.sku ?? ""}`.toLowerCase().includes(needle))
    .slice(0, 30);
}

export function jobsFromOrders(orders: PortalOrder[]): JobOption[] {
  const jobs = new Map<string, JobOption>();
  for (const order of orders) {
    const address = order.jobAddress || order.jobName;
    const key = `${order.jobName}|${address}`;
    if (!jobs.has(key)) jobs.set(key, { id: key, label: order.jobName, address });
  }
  return [...jobs.values()];
}
