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
  const files = ["migrations/001_init.sql", "migrations/002_drop_seeded_staff.sql", "migrations/003_login_code_failures.sql", "migrations/004_stage_portal.sql", "migrations/005_stage_reviewed.sql", "migrations/006_remove_seeded_office.sql"];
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
  for (let index = 0; index < 19; index += 1) {
    await api.addFile(buyer, projectId, "stage3", "", `extra-${index}.pdf`, "application/pdf", new Uint8Array([1]));
  }
  await assert.rejects(
    () => api.addFile(buyer, projectId, "stage3", "", "one-too-many.pdf", "application/pdf", new Uint8Array([1])),
    /too_many/,
  );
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
  const skippedReview = await api.submitStage(buyer, imkat, projectId, "stage1", "andrew@surfaceplus.net");
  assert.equal(skippedReview.ok, false);
  assert.match(skippedReview.errors.join(" "), /Review this stage/);
  await api.markReviewed(buyer, projectId, "stage1");
  const blocked = await api.submitStage(buyer, imkat, projectId, "stage1", "andrew@surfaceplus.net");
  assert.equal(blocked.ok, false);
  assert.match(blocked.errors.join(" "), /at least one supplied item/);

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
  const missingOperation = windows.map((row, index) => (index === 0 ? { ...row, operation: "" } : row));
  await api.saveStage(buyer, imkat, projectId, "stage1", {
    neededBy: "2026-07-08",
    draft: {
      choices: { windowSizeType: "Call Out", windowColor: "W-Out/W-In", exteriorHingeColor: "Black" },
      rows: { windows: missingOperation, sliderDoors: [], exteriorDoors: [] },
      fixed: {},
    },
  });
  await api.markReviewed(buyer, projectId, "stage1");
  const operationBlocked = await api.submitStage(buyer, imkat, projectId, "stage1", "andrew@surfaceplus.net");
  assert.equal(operationBlocked.ok, false);
  assert.match(operationBlocked.errors.join(" "), /Operation/);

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
  await api.markReviewed(buyer, projectId, "stage1");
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
  assert.match(pdfText, /WUIBS: wildland urban interface, first exterior pane tempered/);

  await assert.rejects(() => api.stages(other, projectId), /not_found/);
  const otherProjects = await api.listProjects(other);
  assert.equal(otherProjects.some((item) => item.id === projectId), false);
  await assert.rejects(() => api.addMessage(other, projectId, null, "hello"), /not_found/);
  const staffRows = await queryRows(db, "select email, role, status from contacts where email = 'office@example.test'", []);
  assert.equal(staffRows.length, 0);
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

  await api.setApplicability(buyer, imkat, projectId, "stage2", "ordering");
  const stage2 = imkat.stages.find((stage) => stage.id === "stage2")!;
  const fixed: Record<string, Record<string, Record<string, string | number>>> = {};
  for (const group of stage2.groups ?? []) {
    if (group.kind !== "fixedRows") continue;
    fixed[group.id] = {};
    for (const spec of group.rows ?? []) fixed[group.id][spec.label] = { lf: 0, sqft: 0, sticks: 0, qty: 0 };
  }
  fixed.flooringTile.Flooring = { selection: "Natural Oak [ P2 ]", sqft: 820 };
  fixed.flooringTile["Kitchen backsplash tile"] = { selection: "Flash White 3x12 [ P1 ]", sqft: 38 };
  fixed.flooringTile["Bathroom floor tile"] = { selection: "ROCA - Vesta Sand 12X24 [ P3 ]", sqft: 46 };
  fixed.flooringTile["Bathroom wall tile"] = { selection: "Customer provided", sqft: 110 };
  fixed.flooringTile["Shower pan tile"] = { selection: "PENNY ROUND - Black [ P1 ]", sqft: 12 };
  const trim = stage2.groups?.find((group) => group.id === "trimMoldings");
  const trimLf: Record<string, number> = { "387mul-5": 280, "122mul-SC": 240, PR989: 60, "1100LDF": 32 };
  for (const spec of trim?.rows ?? []) {
    if (spec.code === "4916MI6") fixed.trimMoldings[spec.label] = { sticks: 6 };
    else if (spec.code === "4916MI8") fixed.trimMoldings[spec.label] = { sticks: 0 };
    else if (spec.code && trimLf[spec.code] !== undefined) fixed.trimMoldings[spec.label] = { lf: trimLf[spec.code] };
  }
  const hardware = stage2.groups?.find((group) => group.id === "closetHardware");
  const hardwareLf: Record<string, number> = { "16MDF-BN": 48, "11MDF-BN": 32, "15FB": 28, "10FB": 32, "802LVL": 26 };
  for (const spec of hardware?.rows ?? []) {
    if (spec.code === "#4700") fixed.closetHardware[spec.label] = { sticksOrQty: 4 };
    else if (spec.code === "PR") fixed.closetHardware[spec.label] = { sticksOrQty: 2 };
    else if (spec.code && hardwareLf[spec.code] !== undefined) fixed.closetHardware[spec.label] = { lf: hardwareLf[spec.code] };
  }
  const grey = await api.saveStage(buyer, imkat, projectId, "stage2", {
    neededBy: "2026-07-22",
    draft: {
      choices: { interiorHingeColor: "Satin Nickel", interiorSizing: "Slab Size" },
      rows: { fireDoors: [], swingDoors: [], bypassDoors: [], bifoldDoors: [] },
      fixed: { ...fixed, flooringTile: { ...fixed.flooringTile, Flooring: { selection: "5003 Light Grey [ P3 ]", sqft: 820 } } },
    },
  });
  assert.ok(grey.fixed.underlaymentPad);
  const saved2 = await api.saveStage(buyer, imkat, projectId, "stage2", {
    neededBy: "2026-07-22",
    draft: {
      choices: { interiorHingeColor: "Satin Nickel", interiorSizing: "Slab Size" },
      rows: {
        fireDoors: [{ width: "2/8", height: "6/8", swing: "Right Hand In Swing", jamb: "4 9/16\"", notes: "Garage to house" }],
        swingDoors: [
          { width: "2/6", height: "6/8", swing: "Left Hand", jamb: "4 9/16\"", notes: "Bedroom" },
          { width: "2/4", height: "6/8", swing: "Right Hand", jamb: "4 9/16\"", notes: "Bathroom" },
        ],
        bypassDoors: [{ slabWidth: "2/0", height: "6/8", qty: 2, notes: "Hall closet" }],
        bifoldDoors: [{ size: "2/6 x 6/8", qty: 2, notes: "Laundry" }],
      },
      fixed,
    },
  });
  assert.equal(saved2.fixed.underlaymentPad, undefined);
  assert.equal(saved2.fixed.flooringTile.Flooring.orderQty, 37);
  assert.equal(saved2.fixed.flooringTile["Kitchen backsplash tile"].orderQty, 7);
  assert.equal(saved2.fixed.flooringTile["Bathroom floor tile"].orderQty, 3);
  assert.equal(saved2.fixed.flooringTile["Shower pan tile"].orderQty, 12);
  assert.equal(saved2.fixed.flooringTile["Bathroom wall tile"].customerProvided, 1);
  await api.markReviewed(buyer, projectId, "stage2");
  const submitted2 = await api.submitStage(buyer, imkat, projectId, "stage2", "andrew@surfaceplus.net");
  assert.equal(submitted2.ok, true, submitted2.errors.join(" "));
  await api.addMessage(buyer, projectId, "stage2", "Please label trim by room.");
  assert.equal((await api.stages(buyer, projectId)).find((row) => row.stage_id === "stage2")?.status, "Submitted");

  await api.setApplicability(buyer, imkat, projectId, "stage4", "ordering");
  await api.saveStage(buyer, imkat, projectId, "stage4", {
    draft: {
      choices: { quartzColor: "Calacatta Venus [ P1 ]", kitchenSink: "MSI - SINGLE BOWL 3018", vanitySink: "MSI - SINK 18X13" },
      rows: {},
      fixed: {
        quartzPieces: {
          "Left side finished": { qty: 1 },
          "Right side finished": { qty: 0 },
          "4\" back splash": { qty: 1 },
          "Peninsula, 3 sides finished": { qty: 0 },
          "Island, 4 sides finished": { qty: 1 },
        },
      },
    },
  });
  const stage4 = (await api.stages(buyer, projectId)).find((row) => row.stage_id === "stage4");
  assert.equal(stage4?.status, "Draft");
  assert.equal(api.quartzPieces(api.parseDraft(stage4?.draft)), 3);
  await api.saveStage(buyer, imkat, projectId, "stage4", { notes: "Still a draft" });

  await api.setStatus(office, projectId, "stage3", "In progress", "julian@imkat.example");
  await api.setStatus(office, projectId, "stage3", "Quote in progress", "julian@imkat.example");
  assert.equal((await api.stages(buyer, projectId)).find((row) => row.stage_id === "stage3")?.status, "Quote in progress");
  const history = await queryRows(db, "select status from stage_history where project_id = $1 and stage_id = 'stage3'", [projectId]);
  assert.deepEqual(history.map((row) => row.status), ["In progress", "Quote in progress"]);

  const third = structuredClone(sampleB);
  third.client = { ...sampleB.client, id: "sample-builder-c", name: "Sample Builder C" };
  const thirdBuyer = { id: "ct_samplec", name: "Casey Example", role: "customer" as const, clientId: "sample-builder-c" };
  const thirdProject = await api.createProject(thirdBuyer, third, {
    name: "Third Lot",
    job_number: "C-1",
    address: "3 Fictional Way",
    warranty_name: "Casey Homeowner",
    warranty_phone: "(916) 555-0199",
    warranty_email: "casey@example.test",
    drive_link: "",
  });
  assert.equal((await api.stages(thirdBuyer, thirdProject)).length, third.stages.length);
  await assert.rejects(() => api.stages(thirdBuyer, projectId), /not_found/);

  await api.setStatus(office, projectId, "stage1", "Quote in progress", "julian@imkat.example");
  await api.setStatus(office, projectId, "stage1", "Quote sent", "julian@imkat.example", "S0001");
  const stage1 = (await api.stages(buyer, projectId)).find((row) => row.stage_id === "stage1");
  assert.equal(stage1?.status, "Quote sent");
  assert.equal(stage1?.odoo_quote, "S0001");
  await db.close();
});

async function queryRows(db: PGlite, text: string, params: unknown[]) {
  return (await db.query<Record<string, string>>(text, params)).rows;
}
