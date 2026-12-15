"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatMoney } from "@/lib/format";
import type { CatalogItem, DraftLine, JobOption } from "@/lib/types";

export function ReorderForm({
  initialLines,
  jobs,
  sourceLabel,
  preview,
  initialJobId,
}: {
  initialLines: DraftLine[];
  jobs: JobOption[];
  sourceLabel: string;
  preview: boolean;
  initialJobId?: string;
}) {
  const router = useRouter();
  const [lines, setLines] = useState<DraftLine[]>(initialLines);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CatalogItem[]>([]);
  const [jobId, setJobId] = useState(
    initialJobId && jobs.some((job) => job.id === initialJobId) ? initialJobId : (jobs[0]?.id ?? "other"),
  );
  const [otherAddress, setOtherAddress] = useState("");
  const [date, setDate] = useState("");
  const [method, setMethod] = useState<"delivery" | "pickup">("delivery");
  const [notes, setNotes] = useState("");
  const [listName, setListName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const jobLabel = useMemo(() => {
    if (jobId === "other") return otherAddress.trim();
    const job = jobs.find((item) => item.id === jobId);
    return job ? `${job.label}, ${job.address}` : otherAddress.trim();
  }, [jobId, jobs, otherAddress]);

  async function search(value: string) {
    setQuery(value);
    const response = await fetch(`/api/catalog?q=${encodeURIComponent(value)}`);
    if (!response.ok) return;
    setResults((await response.json()) as CatalogItem[]);
  }

  function addItem(item: CatalogItem) {
    setLines((current) => {
      const existing = current.find((line) => line.productId === item.id);
      if (existing) {
        return current.map((line) => (line.productId === item.id ? { ...line, qty: line.qty + item.lastQty } : line));
      }
      return [
        ...current,
        {
          productId: item.id,
          sku: item.sku,
          description: item.description,
          qty: item.lastQty || 1,
          unit: item.unit,
          lastUnitPriceCents: item.lastUnitPriceCents,
        },
      ];
    });
    setResults([]);
    setQuery("");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (preview) {
      setError("You're previewing this account. Exit preview before sending a request.");
      return;
    }
    setPending(true);
    const response = await fetch("/api/requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jobLabel,
        requestedDate: date,
        method,
        notes,
        sourceLabel,
        lines: lines.map((line) => ({ productId: line.productId, qty: line.qty })),
      }),
    });
    const body = (await response.json()) as { error?: string; id?: string };
    setPending(false);
    if (!response.ok || !body.id) {
      setError(body.error || "We couldn't send that request.");
      return;
    }
    router.push(`/reorder/sent?id=${body.id}`);
  }

  async function saveList() {
    setError("");
    if (!listName.trim()) {
      setError("Name the usual list first.");
      return;
    }
    const response = await fetch("/api/lists", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: listName,
        lines: lines.map((line) => ({ productId: line.productId, qty: line.qty })),
      }),
    });
    const body = (await response.json()) as { error?: string };
    if (!response.ok) setError(body.error || "We couldn't save that list.");
    else setError("");
    if (response.ok) router.push("/lists");
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label>
        Search materials you&apos;ve ordered
        <input value={query} onChange={(event) => void search(event.target.value)} placeholder="Flooring, door, cabinet..." />
      </label>
      {results.length ? (
        <div className="stack">
          {results.map((item) => (
            <button className="button secondary" type="button" key={item.id} onClick={() => addItem(item)}>
              {item.description}
              <span className="quiet"> Last price {formatMoney(item.lastUnitPriceCents)}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="card">
        {lines.length === 0 ? <p>Add materials from a past order, a usual list, or the search.</p> : null}
        {lines.map((line, index) => (
          <div className="line" key={`${line.productId}-${index}`}>
            <div>
              <strong>{line.description}</strong>
              <div className="quiet">
                {line.lastUnitPriceCents != null ? `Last price ${formatMoney(line.lastUnitPriceCents)} / ${line.unit}. ` : ""}
                Not a confirmed price.
              </div>
            </div>
            <div className="qty">
              <input
                aria-label={`Quantity for ${line.description}`}
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={Number.isFinite(line.qty) ? line.qty : 0}
                onChange={(event) => {
                  const qty = Number(event.target.value);
                  setLines((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, qty } : item)));
                }}
              />
              <button
                className="button secondary"
                type="button"
                onClick={() => setLines((current) => current.filter((_, itemIndex) => itemIndex !== index))}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
      <label>
        Ship to
        <select value={jobId} onChange={(event) => setJobId(event.target.value)}>
          {jobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.label} — {job.address}
            </option>
          ))}
          <option value="other">Other address</option>
        </select>
      </label>
      {jobId === "other" ? (
        <label>
          Job address
          <input value={otherAddress} onChange={(event) => setOtherAddress(event.target.value)} />
        </label>
      ) : null}
      <label>
        Requested date
        <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      </label>
      <div className="choice">
        <button className="button secondary" type="button" aria-pressed={method === "delivery"} onClick={() => setMethod("delivery")}>
          Delivery
        </button>
        <button className="button secondary" type="button" aria-pressed={method === "pickup"} onClick={() => setMethod("pickup")}>
          Pickup
        </button>
      </div>
      <label>
        Notes
        <textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} />
      </label>
      {error ? <p className="alert">{error}</p> : null}
      <button className="button full" type="submit" disabled={pending || preview}>
        Send request
      </button>
      <p className="quiet">Sending this does not place an order. We confirm pricing and the date before anything is ordered.</p>
      <div className="card stack">
        <label>
          Save these as a usual list
          <input value={listName} onChange={(event) => setListName(event.target.value)} placeholder="Lot package — flooring" />
        </label>
        <button className="button secondary" type="button" onClick={() => void saveList()} disabled={preview}>
          Save list
        </button>
      </div>
    </form>
  );
}
