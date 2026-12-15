import { randomToken } from "@/lib/hash";
import { type ClientConfig, isTrackOnly, stageOf } from "@/lib/imkat-config";
import {
  applyCalcs,
  canAdvance,
  emptyDraft,
  odooLines,
  quartzPieces,
  type StageDraft,
} from "@/lib/stage-math";
import { textPdf } from "@/lib/simple-pdf";

export type Query = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;

type Actor = { id: string; name: string; role: "customer" | "staff"; clientId: string | null };

export type ProjectRow = {
  id: string;
  client_id: string;
  name: string;
  job_number: string;
  address: string;
  warranty_name: string;
  warranty_phone: string;
  warranty_email: string;
  drive_link: string;
};

export type StageRow = {
  project_id: string;
  stage_id: string;
  applicability: string;
  status: string;
  needed_by: string;
  notes: string;
  draft: string;
  submission: string | null;
  odoo_quote: string;
  config_version: number;
  edited_at: string | null;
  reviewed: boolean;
};

function parseDraft(raw: string | null | undefined): StageDraft {
  if (!raw) return emptyDraft();
  const value = JSON.parse(raw) as StageDraft;
  return { choices: value.choices ?? {}, rows: value.rows ?? {}, fixed: value.fixed ?? {} };
}

export function portal(query: Query, notify: (input: { to: string; subject: string; text: string }) => Promise<void> = async () => undefined) {
  async function projectFor(actor: Actor, projectId: string): Promise<ProjectRow> {
    const rows = await query<ProjectRow>(
      "select id, client_id, name, job_number, address, warranty_name, warranty_phone, warranty_email, drive_link from projects where id = $1",
      [projectId],
    );
    const project = rows[0];
    if (!project) throw new Error("not_found");
    if (actor.role !== "staff" && project.client_id !== actor.clientId) throw new Error("not_found");
    return project;
  }

  async function stageRow(projectId: string, stageId: string): Promise<StageRow | null> {
    const rows = await query<StageRow>(
      "select project_id, stage_id, applicability, status, needed_by, notes, draft, submission, odoo_quote, config_version, edited_at::text, reviewed from project_stages where project_id = $1 and stage_id = $2",
      [projectId, stageId],
    );
    return rows[0] ?? null;
  }

  async function notice(kind: string, to: string, subject: string, body: string, projectId: string, stageId: string) {
    await query(
      "insert into portal_notices (id, kind, to_email, subject, body, project_id, stage_id) values ($1,$2,$3,$4,$5,$6,$7)",
      [randomToken(), kind, to, subject, body, projectId, stageId],
    );
    await notify({ to, subject, text: body });
  }

  return {
    async createProject(actor: Actor, config: ClientConfig, input: Omit<ProjectRow, "id" | "client_id">) {
      if (!actor.clientId) throw new Error("not_found");
      const id = `prj_${randomToken().slice(0, 12)}`;
      await query(
        `insert into projects (id, client_id, name, job_number, address, warranty_name, warranty_phone, warranty_email, drive_link, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [id, actor.clientId, input.name, input.job_number, input.address, input.warranty_name, input.warranty_phone, input.warranty_email, input.drive_link, actor.id],
      );
      for (const stage of config.stages) {
        const track = isTrackOnly(stage);
        await query(
          `insert into project_stages (project_id, stage_id, applicability, status, config_version)
           values ($1,$2,'undecided',$3,$4)`,
          [id, stage.id, track ? "Not started" : "Draft", config.client.version],
        );
      }
      return id;
    },
    async listProjects(actor: Actor) {
      if (actor.role === "staff") {
        return query<ProjectRow>("select id, client_id, name, job_number, address, warranty_name, warranty_phone, warranty_email, drive_link from projects order by created_at desc");
      }
      return query<ProjectRow>(
        "select id, client_id, name, job_number, address, warranty_name, warranty_phone, warranty_email, drive_link from projects where client_id = $1 order by created_at desc",
        [actor.clientId],
      );
    },
    async stages(actor: Actor, projectId: string) {
      await projectFor(actor, projectId);
      return query<StageRow>(
        "select project_id, stage_id, applicability, status, needed_by, notes, draft, submission, odoo_quote, config_version, edited_at::text, reviewed from project_stages where project_id = $1",
        [projectId],
      );
    },
    async setApplicability(actor: Actor, config: ClientConfig, projectId: string, stageId: string, applicability: string) {
      await projectFor(actor, projectId);
      const stage = stageOf(config, stageId);
      const current = await stageRow(projectId, stageId);
      if (current?.status === "Submitted" || (current && !["Draft", "Not started", "In progress"].includes(current.status) && current.applicability === "ordering")) {
        if (actor.role !== "staff" && current.status !== "Draft" && current.status !== "Not started") throw new Error("locked");
      }
      const status = applicability === "ordering" && isTrackOnly(stage) && (current?.status === "Draft" || current?.status === "Not started")
        ? "Not started"
        : current?.status ?? "Draft";
      await query(
        "update project_stages set applicability = $3, status = $4 where project_id = $1 and stage_id = $2",
        [projectId, stageId, applicability, status],
      );
    },
    async saveStage(actor: Actor, config: ClientConfig, projectId: string, stageId: string, input: { neededBy?: string; notes?: string; draft?: StageDraft }) {
      const project = await projectFor(actor, projectId);
      if (actor.role !== "staff" && project.client_id !== actor.clientId) throw new Error("not_found");
      const current = await stageRow(projectId, stageId);
      if (!current) throw new Error("not_found");
      if (actor.role !== "staff" && !["Draft", "Not started", "In progress"].includes(current.status)) throw new Error("locked");
      const stage = stageOf(config, stageId);
      const draft = applyCalcs(input.draft ?? parseDraft(current.draft), stage.groups ?? [], config.coverageLists);
      await query(
        "update project_stages set needed_by = $3, notes = $4, draft = $5, reviewed = false where project_id = $1 and stage_id = $2",
        [projectId, stageId, input.neededBy ?? current.needed_by, input.notes ?? current.notes, JSON.stringify(draft)],
      );
      return draft;
    },
    async markReviewed(actor: Actor, projectId: string, stageId: string) {
      await projectFor(actor, projectId);
      const current = await stageRow(projectId, stageId);
      if (!current || current.status !== "Draft") return;
      await query("update project_stages set reviewed = true where project_id = $1 and stage_id = $2 and status = 'Draft'", [
        projectId,
        stageId,
      ]);
    },
    async submitStage(actor: Actor, config: ClientConfig, projectId: string, stageId: string, officeEmail: string) {
      const project = await projectFor(actor, projectId);
      const current = await stageRow(projectId, stageId);
      if (!current || current.applicability !== "ordering") throw new Error("not_ordering");
      if (current.status !== "Draft") throw new Error("locked");
      const stage = stageOf(config, stageId);
      if (isTrackOnly(stage)) throw new Error("track_only");
      if (!current.reviewed) return { ok: false as const, errors: ["Review this stage before submitting."] };
      const draft = applyCalcs(parseDraft(current.draft), stage.groups ?? [], config.coverageLists);
      const errors = validateSubmit(config, stage, project, draft);
      if (errors.length) return { ok: false as const, errors };
      const existing = await query(
        "select id from portal_notices where project_id = $1 and stage_id = $2 and kind = 'submitted'",
        [projectId, stageId],
      );
      await query(
        "update project_stages set status = 'Submitted', draft = $3, submission = $3, config_version = $4 where project_id = $1 and stage_id = $2 and status = 'Draft'",
        [projectId, stageId, JSON.stringify(draft), config.client.version],
      );
      await query(
        "insert into stage_history (id, project_id, stage_id, status, actor) values ($1,$2,$3,'Submitted',$4)",
        [randomToken(), projectId, stageId, actor.name],
      );
      if (!existing.length) {
        await notice("submitted", officeEmail, `Stage submitted: ${project.name}`, `${actor.name} submitted ${stage.title} for ${project.name}.`, projectId, stageId);
      }
      return { ok: true as const, errors: [] as string[] };
    },
    async officeEdit(actor: Actor, projectId: string, stageId: string, field: string, value: string) {
      if (actor.role !== "staff") throw new Error("forbidden");
      await projectFor(actor, projectId);
      const current = await stageRow(projectId, stageId);
      if (!current?.submission) throw new Error("not_submitted");
      const draft = parseDraft(current.submission);
      const oldValue = readField(draft, field);
      writeField(draft, field, value);
      await query(
        "update project_stages set draft = $3, submission = $3, edited_at = now() where project_id = $1 and stage_id = $2",
        [projectId, stageId, JSON.stringify(draft)],
      );
      await query(
        "insert into stage_edits (id, project_id, stage_id, actor, field_name, old_value, new_value) values ($1,$2,$3,$4,$5,$6,$7)",
        [randomToken(), projectId, stageId, actor.name, field, oldValue, value],
      );
    },
    async setStatus(actor: Actor, projectId: string, stageId: string, status: string, buyerEmail: string, quote?: string) {
      if (actor.role !== "staff") throw new Error("forbidden");
      const project = await projectFor(actor, projectId);
      const current = await stageRow(projectId, stageId);
      if (!current) throw new Error("not_found");
      if (!canAdvance(current.status, status)) throw new Error("bad_status");
      await query(
        "update project_stages set status = $3, odoo_quote = $4 where project_id = $1 and stage_id = $2",
        [projectId, stageId, status, quote ?? current.odoo_quote],
      );
      await query(
        "insert into stage_history (id, project_id, stage_id, status, actor) values ($1,$2,$3,$4,$5)",
        [randomToken(), projectId, stageId, status, actor.name],
      );
      await query(
        "insert into stage_edits (id, project_id, stage_id, actor, field_name, old_value, new_value) values ($1,$2,$3,$4,'status',$5,$6)",
        [randomToken(), projectId, stageId, actor.name, current.status, status],
      );
      await notice("status", buyerEmail, `Stage update: ${project.name}`, `${stageId} is now ${status}.`, projectId, stageId);
    },
    async addMessage(actor: Actor, projectId: string, stageId: string | null, body: string) {
      await projectFor(actor, projectId);
      const text = body.trim().slice(0, 2000);
      if (!text) throw new Error("empty");
      await query(
        "insert into project_messages (id, project_id, stage_id, sender_role, sender_name, body) values ($1,$2,$3,$4,$5,$6)",
        [randomToken(), projectId, stageId, actor.role, actor.name, text],
      );
    },
    async addFile(actor: Actor, projectId: string, stageId: string | null, rowKey: string, fileName: string, mime: string, content: Uint8Array) {
      await projectFor(actor, projectId);
      if (content.byteLength > 10 * 1024 * 1024) throw new Error("too_big");
      const existing = await query<{ count: string }>(
        "select count(*)::text as count from project_files where project_id = $1",
        [projectId],
      );
      if (Number(existing[0]?.count ?? 0) >= 20) throw new Error("too_many");
      await query(
        "insert into project_files (id, project_id, stage_id, row_key, file_name, mime, size_bytes, content) values ($1,$2,$3,$4,$5,$6,$7,$8)",
        [randomToken(), projectId, stageId, rowKey, fileName.slice(0, 120), mime, content.byteLength, content],
      );
    },
    async files(actor: Actor, projectId: string) {
      await projectFor(actor, projectId);
      return query<{ file_name: string; stage_id: string | null; row_key: string }>(
        "select file_name, stage_id, row_key from project_files where project_id = $1",
        [projectId],
      );
    },
    pdf(config: ClientConfig, project: ProjectRow, stageId: string, row: StageRow) {
      const stage = stageOf(config, stageId);
      const draft = parseDraft(row.submission || row.draft);
      const lines = [
        "BUILDER SUBMISSION / EXAMPLE",
        project.name,
        project.job_number,
        stage.title,
        project.address,
        row.needed_by,
        project.warranty_name,
        project.warranty_phone,
        project.warranty_email,
        ...Object.entries(draft.choices).map(([key, value]) => `${key}: ${value}`),
        ...odooLines(stage.title, draft),
      ];
      const hasTempered = (stage.groups ?? []).some((group) => (group.columns ?? []).some((column) => column.key === "tempered"));
      if (hasTempered) lines.push("WUIBS: wildland urban interface, first exterior pane tempered (Milgard)");
      if (row.edited_at) lines.push("Edited by Surface Plus");
      return textPdf(lines.filter((line) => !line.includes("$")));
    },
    copyForOdoo(config: ClientConfig, stageId: string, row: StageRow) {
      const stage = stageOf(config, stageId);
      if (isTrackOnly(stage) || !row.submission) return "";
      return odooLines(stage.title, parseDraft(row.submission)).join("\n");
    },
    summary(config: ClientConfig, rows: StageRow[]) {
      const ordering = rows.filter((row) => row.applicability === "ordering");
      if (!ordering.length) return "No stages selected";
      const submitted = ordering.filter((row) => row.status !== "Draft" && row.status !== "Not started").length;
      return `${submitted} of ${ordering.length} ordered stages submitted`;
    },
    quartzPieces,
    parseDraft,
  };
}

function readField(draft: StageDraft, field: string): string {
  const [group, index, key] = field.split(".");
  return String(draft.rows[group]?.[Number(index)]?.[key] ?? "");
}

function writeField(draft: StageDraft, field: string, value: string) {
  const [group, index, key] = field.split(".");
  const row = draft.rows[group]?.[Number(index)];
  if (row && key) row[key] = value;
}

function validateSubmit(config: ClientConfig, stage: NonNullable<ReturnType<typeof stageOf>>, project: ProjectRow, draft: StageDraft): string[] {
  const errors: string[] = [];
  if (!project.name || !project.address || !project.warranty_name || !project.warranty_phone || !project.warranty_email) {
    errors.push("Project details are incomplete.");
  }
  for (const choice of stage.choices ?? []) {
    if (choice.required && !draft.choices[choice.key]) errors.push(`Choose ${choice.label}.`);
  }
  if (draft.choices.windowColor === "Other" && !draft.choices.windowColorOther) errors.push("Describe the other color.");
  const rowCount = Object.values(draft.rows).reduce((sum, rows) => sum + rows.length, 0);
  const fixedQty = Object.values(draft.fixed).reduce(
    (sum, rows) => sum + Object.values(rows).reduce((inner, row) => inner + Number(row.qty ?? row.orderQty ?? row.sticks ?? 0), 0),
    0,
  );
  if (rowCount + fixedQty === 0) errors.push("Add at least one supplied item.");
  for (const group of stage.groups ?? []) {
    if (group.kind !== "rows") continue;
    (draft.rows[group.id] ?? []).forEach((row, index) => {
      for (const column of group.columns ?? []) {
        if (column.required === false || column.key === "notes") continue;
        if (column.type === "calculated") continue;
        if (!String(row[column.key] ?? "").trim()) errors.push(`Add a ${column.label} for ${group.title}, row ${index + 1}.`);
      }
    });
  }
  return errors;
}

