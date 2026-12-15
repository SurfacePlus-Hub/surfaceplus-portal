"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function SubmitButton({ projectId, stageId }: { projectId: string; stageId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        setPending(true);
        void fetch(`/api/imkat/projects/${projectId}/stages/${stageId}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ intent: "submit" }),
        }).then(async (response) => {
          const body = (await response.json()) as { errors?: string[] };
          if (!response.ok) {
            setError(body.errors?.join(" ") || "Changes haven't saved. Retry.");
            setPending(false);
            return;
          }
          router.push(`/projects/${projectId}`);
          router.refresh();
        });
      }}
    >
      {error ? <p className="alert">{error}</p> : null}
      <button className="button" type="submit" disabled={pending}>Submit stage</button>
    </form>
  );
}
