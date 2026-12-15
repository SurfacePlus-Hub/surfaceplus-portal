import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export type CoverageItem = { value: string; coverage?: number; unit?: string; customerProvided?: boolean };
export type ColumnDef = {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  options?: string;
  min?: number;
  default?: number;
  readOnly?: boolean;
  note?: string;
  help?: string;
};
export type FixedRow = {
  label: string;
  code?: string;
  coverageList?: string;
  unit?: string;
  stickLength?: number;
  input?: string;
  manual?: boolean;
  size?: string;
};
export type GroupDef = {
  id: string;
  title: string;
  kind: "rows" | "fixedRows" | "single";
  columns?: ColumnDef[];
  rows?: FixedRow[];
  calc?: { type: string; numerator: string; divisor: number | string; output: string; skipWhen?: string[] };
  visibleWhen?: string;
  help?: string;
};
export type ChoiceDef = { key: string; label: string; type?: string; options?: string; required?: boolean; help?: string };
export type StageDef = {
  id: string;
  number: number;
  title: string;
  description?: string;
  mode?: "form" | "trackOnly";
  choices?: ChoiceDef[];
  groups?: GroupDef[];
  trackOnly?: { status?: boolean; neededBy?: boolean; notes?: boolean; attachments?: boolean };
};
export type ClientConfig = {
  schemaVersion: number;
  client: { id: string; name: string; version: number; displayNameInPortal?: string };
  optionLists: Record<string, string[]>;
  coverageLists: Record<string, CoverageItem[]>;
  stages: StageDef[];
};

const cache = globalThis as unknown as { portalConfigs?: ClientConfig[] };

export function validateConfig(value: ClientConfig): string[] {
  const errors: string[] = [];
  if (value.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (!value.client?.id || !value.client.name) errors.push("client id and name are required");
  if (!Array.isArray(value.stages) || value.stages.length === 0) errors.push("at least one stage is required");
  return errors;
}

export async function loadConfigs(): Promise<ClientConfig[]> {
  if (cache.portalConfigs) return cache.portalConfigs;
  const dir = path.join(process.cwd(), "config");
  const files = (await readdir(dir)).filter((name) => name.endsWith(".config.json")).sort();
  const configs: ClientConfig[] = [];
  for (const file of files) {
    const parsed = JSON.parse(await readFile(path.join(dir, file), "utf8")) as ClientConfig;
    const errors = validateConfig(parsed);
    if (errors.length) throw new Error(`${file}: ${errors.join("; ")}`);
    configs.push(parsed);
  }
  cache.portalConfigs = configs;
  return configs;
}

export async function configFor(clientId: string): Promise<ClientConfig> {
  const configs = await loadConfigs();
  const found = configs.find((item) => item.client.id === clientId);
  if (!found) throw new Error("unknown_client");
  return found;
}

export function stageOf(config: ClientConfig, stageId: string): StageDef {
  const stage = config.stages.find((item) => item.id === stageId);
  if (!stage) throw new Error("unknown_stage");
  return stage;
}

export function isTrackOnly(stage: StageDef): boolean {
  return stage.mode === "trackOnly" || Boolean(stage.trackOnly);
}
