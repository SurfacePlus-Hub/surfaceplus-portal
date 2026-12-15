import "server-only";
import { liveSource } from "@/lib/live-source";
import { odooConfigured } from "@/lib/policy";
import { sampleSource } from "@/lib/sample-source";
import type { CatalogItem, CompanyOption, JobOption, PortalOrder } from "@/lib/types";

export type PortalSource = {
  mode: "sample" | "live";
  listOrders(companyId: string): Promise<PortalOrder[]>;
  getOrder(companyId: string, orderId: string): Promise<PortalOrder | null>;
  searchProducts(companyId: string, query: string): Promise<CatalogItem[]>;
  listJobs(companyId: string): Promise<JobOption[]>;
  listCompanies(): Promise<CompanyOption[]>;
};

export function usingSampleData(): boolean {
  return !odooConfigured();
}

export function getSource(): PortalSource {
  return odooConfigured() ? liveSource : sampleSource;
}
