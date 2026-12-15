"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { applyCalcs, emptyDraft, type StageDraft } from "@/lib/stage-math";

type ChoiceDef = { key: string; label: string; options?: string };
type GroupDef = {
  id: string;
  title: string;
  kind: string;
  columns?: { key: string; label: string; options?: string }[];
  rows?: { label: string; coverageList?: string; input?: string }[];
};
type CoverageItem = { value: string };

export function StageEditor(props: {
  projectId: string;
  stageId: string;
  title: string;
  trackOnly: boolean;
  locked: boolean;
  choices: ChoiceDef[];
  groups: GroupDef[];
  optionLists: Record<string, string[]>;
  coverageLists: Record<string, CoverageItem[]>;
  applicability: string;
  status: string;
  neededBy: string;
  notes: string;
  draft: string;
  odooQuote: string;
  edited: boolean;
}) {
  const router = useRouter();
  const initial = useMemo(() => {
    try {
      return JSON.parse(props.draft) as StageDraft;
    } catch {
      return emptyDraft();
    }
  }, [props.draft]);
  const [draft, setDraft] = useState<StageDraft>({ choices: initial.choices ?? {}, rows: initial.rows ?? {}, fixed: initial.fixed ?? {} });
  const [neededBy, setNeededBy] = useState(props.neededBy);
  const [notes, setNotes] = useState(props.notes);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const calculated = applyCalcs(draft, props.groups, props.coverageLists);

  async function save(path: string, body: unknown) {
    const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const payload = (await response.json()) as { error?: string; errors?: string[] };
    if (!response.ok) {
      setError(payload.errors?.join(" ") || payload.error || "Changes haven't saved. Retry.");
      return false;
    }
    setError("");
    setMessage("Draft saved.");
    router.refresh();
    return true;
  }

  async function setApplicability(applicability: string) {
    await save(`/api/imkat/projects/${props.projectId}/stages/${props.stageId}`, { intent: "applicability", applicability });
  }

  return (
    <div className="stack">
      <div className="row">
        <h1>{props.title}</h1>
        <span className="chip">{props.status}</span>
      </div>
      {props.edited ? <p className="quiet">Edited by Surface Plus</p> : null}
      {props.odooQuote ? <p>Quote sent by email from Odoo. Open the Odoo quote to approve it. Quote {props.odooQuote}.</p> : null}
      <div className="row">
        <button className="button secondary" type="button" onClick={() => void setApplicability("ordering")}>Ordering</button>
        <button className="button secondary" type="button" onClick={() => void setApplicability("not_ordering")}>Not ordering from Surface Plus</button>
        <button className="button secondary" type="button" onClick={() => void setApplicability("undecided")}>Not decided</button>
      </div>
      <p className="quiet">Applicability: {props.applicability}</p>
      <label>Needed by<input type="date" value={neededBy} disabled={props.locked} onChange={(event) => setNeededBy(event.target.value)} /></label>
      <label>Notes<textarea value={notes} disabled={props.locked} onChange={(event) => setNotes(event.target.value)} /></label>
      {props.trackOnly ? <p>No material form. Attach optional PDFs from the project files.</p> : null}
      {props.choices.map((choice) => (
        <label key={choice.key}>
          {choice.label}
          <select
            value={draft.choices[choice.key] ?? ""}
            disabled={props.locked}
            onChange={(event) => setDraft({ ...draft, choices: { ...draft.choices, [choice.key]: event.target.value } })}
          >
            <option value="">Select</option>
            {(props.optionLists[choice.options ?? ""] ?? []).map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        </label>
      ))}
      {draft.choices.windowColor === "Other" ? (
        <label>Describe the other color<input value={draft.choices.windowColorOther ?? ""} disabled={props.locked} onChange={(event) => setDraft({ ...draft, choices: { ...draft.choices, windowColorOther: event.target.value } })} /></label>
      ) : null}
      {props.groups.map((group) => (
        <section key={group.id} className="card">
          <h2>{group.title}</h2>
          {group.kind === "rows" ? (
            <div className="stack">
              {(draft.rows[group.id] ?? []).map((row, index) => (
                <div key={index} className="stack">
                  {(group.columns ?? []).map((column) => (
                    <label key={column.key}>
                      {column.label}
                      {column.options ? (
                        <select
                          value={String(row[column.key] ?? "")}
                          disabled={props.locked}
                          onChange={(event) => updateRow(group.id, index, column.key, event.target.value)}
                        >
                          <option value="">Select</option>
                          {(props.optionLists[column.options] ?? []).map((option) => <option key={option}>{option}</option>)}
                        </select>
                      ) : (
                        <input value={String(row[column.key] ?? "")} disabled={props.locked} onChange={(event) => updateRow(group.id, index, column.key, event.target.value)} />
                      )}
                    </label>
                  ))}
                </div>
              ))}
              {!props.locked ? (
                <button className="button secondary" type="button" onClick={() => setDraft({ ...draft, rows: { ...draft.rows, [group.id]: [...(draft.rows[group.id] ?? []), {}] } })}>Add row</button>
              ) : null}
            </div>
          ) : null}
          {group.kind === "fixedRows" ? (
            <div className="stack">
              {(group.rows ?? []).map((spec) => {
                const row = calculated.fixed[group.id]?.[spec.label] ?? {};
                if (group.id === "underlaymentPad" && calculated.fixed.flooringTile?.Flooring?.selection !== "5003 Light Grey [ P3 ]") return null;
                return (
                  <div key={spec.label} className="card">
                    <strong>{spec.label}</strong>
                    {spec.coverageList ? (
                      <select
                        value={String(row.selection ?? "")}
                        disabled={props.locked}
                        onChange={(event) => updateFixed(group.id, spec.label, "selection", event.target.value)}
                      >
                        <option value="">Select</option>
                        {(props.coverageLists[spec.coverageList] ?? []).map((item) => <option key={item.value}>{item.value}</option>)}
                      </select>
                    ) : null}
                    {spec.input === "lf" || spec.coverageList ? (
                      <input
                        value={String(row[spec.input === "lf" ? "lf" : "sqft"] ?? "")}
                        disabled={props.locked}
                        onChange={(event) => updateFixed(group.id, spec.label, spec.input === "lf" ? "lf" : "sqft", event.target.value)}
                      />
                    ) : null}
                    <p className="quiet">Order qty {String(row.orderQty ?? row.sticks ?? row.sticksOrQty ?? row.qty ?? 0)}</p>
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      ))}
      {error ? <p className="alert">{error}</p> : null}
      {message ? <p className="ok">{message}</p> : null}
      {!props.locked ? (
        <div className="row">
          <button className="button secondary" type="button" onClick={() => void save(`/api/imkat/projects/${props.projectId}/stages/${props.stageId}`, { intent: "save", neededBy, notes, draft })}>Save draft</button>
          {!props.trackOnly ? <Link className="button" href={`/projects/${props.projectId}/stages/${props.stageId}/review`}>Review</Link> : null}
        </div>
      ) : <p>This stage is locked. Send a message if something needs to change.</p>}
      <form className="stack" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); void save(`/api/imkat/projects/${props.projectId}/messages`, { body: String(data.get("body") ?? ""), stageId: props.stageId }); }}>
        <label>Message<textarea name="body" required /></label>
        <button className="button secondary" type="submit">Send message</button>
      </form>
    </div>
  );

  function updateRow(groupId: string, index: number, key: string, value: string) {
    const rows = [...(draft.rows[groupId] ?? [])];
    rows[index] = { ...rows[index], [key]: value };
    setDraft({ ...draft, rows: { ...draft.rows, [groupId]: rows } });
  }
  function updateFixed(groupId: string, label: string, key: string, value: string) {
    const group = { ...(draft.fixed[groupId] ?? {}) };
    group[label] = { ...group[label], [key]: value };
    setDraft({ ...draft, fixed: { ...draft.fixed, [groupId]: group } });
  }
}
