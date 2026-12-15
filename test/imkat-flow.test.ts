import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { portal, type Query } from "../lib/imkat-data.ts";
import type { ClientConfig } from "../lib/imkat-config.ts";
import { ceilDivide } from "../lib/stage-math.ts";

const imkat = JSON.parse(readFileSync("config/imkat.config.json", "utf8")) as ClientConfig;
const sampleB = JSON.parse(readFileSync("config/sample_builder_b.config.json", "utf8")) as ClientConfig;

test("calculations match the Juniper Court quantities", () => {
  assert.equal(ceilDivide(820, 22.44), 37);
  assert.equal(ceilDivide(38, 5.81), 7);
  assert.equal(ceilDivide(46, 17.44), 3);
  assert.equal(ceilDivide(12, 1), 12);
  assert.equal(ceilDivide(280, 16), 18);
  assert.equal(ceilDivide(240, 17), 15);
  assert.equal(ceilDivide(60, 16), 4);
  assert.equal(ceilDivide(32, 16), 2);
  assert.equal(ceilDivide(48, 16), 3);
});

test("section 19 stage flow, isolation, and no prices", async () => {
  const db = new PGlite();
  const files = ["migrations/001_init.sql", "migrations/002_drop_seeded_staff.sql", "migrations/003_login_code_failures.sql", "migrations/004_stage_portal.sql"];
  for (const file of files) await db.exec(readFileSync(file, "utf8"));
  const query: Query = async (text, params = []) => (await db.query(text, params)).rows;
  const api = portal(query);
  const buyer = { id: "ct_julian", name: "Julian Example", role: "customer" as const, clientId: "imkat" };
  const office = { id: "ct_office_demo", name: "Office Example", role: "staff" as const, clientId: null };
  const other = { id: "ct_sampleb", name: "Bailey Example", role: "customer" as const, clientId: "sample-builder-b" };

  const projectId = await api.createProject(buyer, imkat, {
    name: "Juniper Court ADU",
    job_number: "JC-014",
    address: "14 Example Ct, Roseville, CA 95678",
    warranty_name: "Sample Homeowner",
    warranty_phone: "(916) 555-0142",
    warranty_email: "owner@example.test",
    drive_link: "",
  });
  let stages = await api.stages(buyer, projectId);
  assert.equal(stages.length, 4);
  assert.equal(api.summary(imkat, stages), "No stages selected");

  await api.setApplicability(buyer, imkat, projectId, "stage3", "ordering");
  await api.saveStage(buyer, imkat, projectId, "stage3", { neededBy: "2026-08-05", notes: "Cabinet layout sent by email" });
  await api.addFile(buyer, projectId, "stage3", "", "Cabinet layout.pdf", "application/pdf", new Uint8Array([1, 2, 3]));
  const track = (await api.stages(buyer, projectId)).find((row) => row.stage_id === "stage3");
  assert.equal(track?.status, "Not started");
  assert.equal(track?.notes, "Cabinet layout sent by email");
  assert.equal(api.copyForOdoo(imkat, "stage3", track!), "");

  const second = await api.createProject(buyer, imkat, {
    name: "Second Lot",
    job_number: "JC-015",
    address: "15 Example Ct, Roseville, CA 95678",
    warranty_name: "Sample Homeowner",
    warranty_phone: "(916) 555-0142",
    warranty_email: "owner@example.test",
    drive_link: "",
  });
  await api.setApplicability(buyer, imkat, second, "stage3", "not_ordering");
  await api.setApplicability(buyer, imkat, second, "stage1", "ordering");
  assert.equal((await api.stages(buyer, second)).find((row) => row.stage_id === "stage1")?.status, "Draft");

  await api.setApplicability(buyer, imkat, projectId, "stage1", "ordering");
  const blocked = await api.submitStage(buyer, imkat, projectId, "stage1", "andrew@surfaceplus.net");
  assert.equal(blocked.ok, false);

  const windows = [
    { location: "Kitchen", qty: 1, size: "3054", operatingStyle: "Horizontal Sliders", operation: "XO", glass: "Clear", tempered: "NONE", notes: "Over sink" },
    { location: "Bedroom", qty: 2, size: "3040", operatingStyle: "Horizontal Sliders", operation: "OX", glass: "Clear", tempered: "NONE", notes: "East wall" },
    { location: "Bathroom", qty: 1, size: "2030", operatingStyle: "Vertical Sliders", operation: "SH", glass: "Obscured", tempered: "ALL", notes: "Near tub" },
    { location: "Living room", qty: 2, size: "3050", operatingStyle: "Casement", operation: "Right", glass: "Clear", tempered: "WUIBS", notes: "Patio side" },
    { location: "Living room", qty: 1, size: "3050", operatingStyle: "Casement", operation: "Left", glass: "Clear", tempered: "WUIBS", notes: "Corner" },
  ];
  await api.saveStage(buyer, imkat, projectId, "stage1", {
    neededBy: "2026-07-08",
    draft: {
      choices: { windowSizeType: "Call Out", windowColor: "Other", windowColorOther: "Custom bronze", exteriorHingeColor: "Black" },
      rows: { windows, sliderDoors: [], exteriorDoors: [] },
      fixed: {},
    },
  });
  await api.saveStage(buyer, imkat, projectId, "stage1", {
    neededBy: "2026-07-08",
    draft: {
      choices: { windowSizeType: "Call Out", windowColor: "W-Out/W-In", windowColorOther: "", exteriorHingeColor: "Black" },
      rows: {
        windows,
        sliderDoors: [
          { location: "Patio", qty: 1, size: "6068", operating: "XO", notes: "Rear yard" },
          { location: "Bedroom", qty: 1, size: "5068", operating: "OX", notes: "Side yard" },
        ],
        exteriorDoors: [
          { width: "3/0", height: "6/8", swing: "Right Hand In Swing", jamb: "6 5/8\" (Standard)", singleDouble: "Single Door", doorStyle: "#1 3 Panel Craftsman (Standard)", notes: "Entry" },
          { width: "2/6", height: "6/8", swing: "Left Hand Out Swing", jamb: "4 9/16\" (Water Heater)", singleDouble: "Single Door", doorStyle: "#2 Water Heater Door (Standard)", notes: "Utility" },
        ],
      },
      fixed: {},
    },
  });
  const submitted = await api.submitStage(buyer, imkat, projectId, "stage1", "andrew@surfaceplus.net");
  assert.equal(submitted.ok, true, submitted.errors.join(" "));
  await assert.rejects(() => api.saveStage(buyer, imkat, projectId, "stage1", { notes: "buyer edit" }), /locked/);
  await api.addMessage(buyer, projectId, "stage1", "Please confirm the patio slider.");
  await api.officeEdit(office, projectId, "stage1", "windows.0.notes", "Over sink, check size");
  const edits = await queryRows(db, "select actor, field_name, old_value, new_value from stage_edits where project_id = $1", [projectId]);
  assert.equal(edits[0].new_value, "Over sink, check size");
  const notices = await queryRows(db, "select kind from portal_notices where project_id = $1 and stage_id = 'stage1'", [projectId]);
  assert.equal(notices.filter((row) => row.kind === "submitted").length, 1);
  const pdf = Buffer.from(api.pdf(imkat, (await api.listProjects(buyer)).find((item) => item.id === projectId)!, "stage1", (await api.stages(office, projectId)).find((row) => row.stage_id === "stage1")!));
  const pdfText = pdf.toString("latin1");
  assert.equal(pdfText.includes("$"), false);
  assert.equal(pdfText.includes("WUIBS") || pdfText.includes("windows"), true);

  await assert.rejects(() => api.stages(other, projectId), /not_found/);
  const sampleProject = await api.createProject(other, sampleB, {
    name: "Sample Lot",
    job_number: "B-1",
    address: "1 Fictional Way",
    warranty_name: "Pat Example",
    warranty_phone: "(916) 555-0100",
    warranty_email: "pat@example.test",
    drive_link: "",
  });
  assert.equal((await api.stages(other, sampleProject)).length, sampleB.stages.length);
  assert.equal(sampleB.stages.some((stage) => stage.title.includes("Exterior windows")), false);

  await api.setStatus(office, projectId, "stage1", "Quote in progress", "julian@imkat.example");
  await api.setStatus(office, projectId, "stage1", "Quote sent", "julian@imkat.example", "S0001");
  const stage1 = (await api.stages(buyer, projectId)).find((row) => row.stage_id === "stage1");
  assert.equal(stage1?.status, "Quote sent");
  assert.equal(stage1?.odoo_quote, "S0001");
  await db.close();
});

async function queryRows(db: PGlite, text: string, params: unknown[]) {
  return (await db.query<{ actor: string; field_name: string; old_value: string; new_value: string; kind: string }>(text, params)).rows;
}
