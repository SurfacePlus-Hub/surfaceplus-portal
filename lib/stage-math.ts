export type CoverageItem = { value: string; coverage?: number; unit?: string; customerProvided?: boolean };

export type DraftRow = Record<string, string | number>;

export type StageDraft = {
  choices: Record<string, string>;
  rows: Record<string, DraftRow[]>;
  fixed: Record<string, Record<string, DraftRow>>;
};

export function emptyDraft(): StageDraft {
  return { choices: {}, rows: {}, fixed: {} };
}

export function ceilDivide(numerator: number, divisor: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(divisor) || divisor <= 0 || numerator <= 0) return 0;
  return Math.ceil(numerator / divisor);
}

export function coverageOf(list: CoverageItem[] | undefined, value: string): CoverageItem | undefined {
  return list?.find((item) => item.value === value);
}

export function applyCalcs(
  draft: StageDraft,
  groups: {
    id: string;
    kind: string;
    rows?: { label: string; code?: string; coverageList?: string; stickLength?: number; input?: string; manual?: boolean }[];
    calc?: { numerator: string; divisor: number | string; output: string; skipWhen?: string[] };
    visibleWhen?: string;
  }[],
  coverageLists: Record<string, CoverageItem[]>,
): StageDraft {
  const next: StageDraft = {
    choices: { ...draft.choices },
    rows: Object.fromEntries(Object.entries(draft.rows).map(([key, rows]) => [key, rows.map((row) => ({ ...row }))])),
    fixed: Object.fromEntries(
      Object.entries(draft.fixed).map(([key, rows]) => [
        key,
        Object.fromEntries(Object.entries(rows).map(([label, row]) => [label, { ...row }])),
      ]),
    ),
  };
  const flooring = String(next.fixed.flooringTile?.Flooring?.selection ?? "");
  for (const group of groups) {
    if (group.id === "underlaymentPad") {
      const show = flooring === "5003 Light Grey [ P3 ]";
      if (!show) {
        delete next.fixed.underlaymentPad;
        continue;
      }
      next.fixed.underlaymentPad ??= {
        "2mm underlayment pad": { sqft: next.fixed.flooringTile?.Flooring?.sqft ?? "", orderQty: 0, notes: "" },
      };
    }
    if (!group.calc || !group.rows) continue;
    const bucket = next.fixed[group.id] ?? {};
    for (const spec of group.rows) {
      const row = bucket[spec.label] ?? {};
      const selection = String(row.selection ?? "");
      const item = coverageOf(coverageLists[spec.coverageList ?? ""], selection);
      const skipped = Boolean(item?.customerProvided) || selection === "Customer provided";
      const numerator = Number(row[group.calc.numerator] ?? 0);
      let divisor = 0;
      if (typeof group.calc.divisor === "number") divisor = group.calc.divisor;
      else if (group.calc.divisor === "selection.coverage") divisor = item?.coverage ?? 0;
      else if (group.calc.divisor === "row.stickLength") divisor = spec.stickLength ?? 0;
      const output = spec.manual ? Number(row[group.calc.output] ?? 0) : skipped ? 0 : ceilDivide(numerator, divisor);
      bucket[spec.label] = {
        ...row,
        code: spec.code ?? "",
        manual: spec.manual ? 1 : 0,
        customerProvided: skipped ? 1 : 0,
        [group.calc.output]: spec.manual ? output : output,
      };
    }
    next.fixed[group.id] = bucket;
  }
  return next;
}

export function suppliedCount(draft: StageDraft, groupId: string): number {
  const rows = draft.rows[groupId] ?? [];
  return rows.reduce((sum, row) => sum + Number(row.qty ?? 1), 0);
}

export function quartzPieces(draft: StageDraft): number {
  const rows = draft.fixed.quartzPieces ?? {};
  return Object.values(rows).reduce((sum, row) => sum + Number(row.qty ?? 0), 0);
}

const STATUS_CHAIN = [
  "Submitted",
  "Quote in progress",
  "Quote sent",
  "Approved",
  "Ordered",
  "Ready for pickup",
  "Delivered",
];

export function canAdvance(from: string, to: string): boolean {
  if (from === "Not started" && to === "In progress") return true;
  if (from === "In progress" && to === "Quote in progress") return true;
  const start = from === "In progress" ? 0 : STATUS_CHAIN.indexOf(from);
  const end = STATUS_CHAIN.indexOf(to);
  if (from === "Ordered" && (to === "Ready for pickup" || to === "Delivered")) return true;
  return start >= 0 && end === start + 1;
}

export function odooLines(stageTitle: string, draft: StageDraft): string[] {
  const lines: string[] = [];
  for (const [groupId, rows] of Object.entries(draft.rows)) {
    rows.forEach((row, index) => {
      const qty = Number(row.qty ?? 1);
      if (!qty) return;
      lines.push(
        `${stageTitle} | ${groupId} #${index + 1} | ${row.location || ""} | ${qty} units | ${row.size || ""} | ${row.operatingStyle || row.doorStyle || ""} | ${row.operation || row.swing || ""} | ${row.notes || ""}`.replace(
          /\s+/g,
          " ",
        ),
      );
    });
  }
  for (const [groupId, rows] of Object.entries(draft.fixed)) {
    for (const [label, row] of Object.entries(rows)) {
      const qty = Number(row.orderQty ?? row.sticks ?? row.sticksOrQty ?? row.qty ?? 0);
      if (!qty || row.customerProvided) continue;
      lines.push(`${stageTitle} | ${groupId} | ${row.code || ""} | ${label} | ${qty}`.replace(/\s+/g, " ").trim());
    }
  }
  return lines.filter((line) => line.length > 0);
}
