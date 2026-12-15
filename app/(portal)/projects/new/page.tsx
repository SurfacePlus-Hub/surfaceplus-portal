"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function NewProjectPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    const response = await fetch("/api/imkat/projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const payload = (await response.json()) as { id?: string; error?: string };
    if (!response.ok || !payload.id) {
      setError(payload.error || "Changes haven't saved. Retry.");
      return;
    }
    router.push(`/projects/${payload.id}`);
  }
  return (
    <form className="stack card" onSubmit={submit}>
      <h1>New project</h1>
      <label>Project name *<input name="name" required /></label>
      <label>Project or job number<input name="jobNumber" /></label>
      <label>Install location address *<input name="address" required /></label>
      <label>Client full name *<input name="warrantyName" required /></label>
      <label>Phone number *<input name="warrantyPhone" required /></label>
      <label>Email address *<input name="warrantyEmail" type="email" required /></label>
      <label>Google Drive link<input name="driveLink" /></label>
      {error ? <p className="alert">{error}</p> : null}
      <button className="button" type="submit">Save project</button>
    </form>
  );
}
