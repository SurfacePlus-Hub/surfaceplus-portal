"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { SamplePick } from "@/lib/policy";

export function LoginForm({ picks, sample }: { picks: SamplePick[]; sample: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [delivery, setDelivery] = useState<"email" | "sample" | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function requestCode(address: string) {
    setPending(true);
    setError("");
    setEmail(address);
    const response = await fetch("/api/auth/request", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: address }),
    });
    const body = (await response.json()) as { error?: string; delivery?: "email" | "sample"; code?: string };
    setPending(false);
    if (!response.ok) {
      setError(body.error || "We couldn't start sign-in.");
      setDelivery(null);
      return;
    }
    const delivery = body.delivery ?? "email";
    setDelivery(delivery);
    if (delivery === "sample" && body.code) setCode(body.code);
    else setCode("");
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const response = await fetch("/api/auth/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, code }),
    });
    const body = (await response.json()) as { error?: string; redirect?: string };
    setPending(false);
    if (!response.ok) {
      setError(body.error || "That code didn't match.");
      return;
    }
    router.push(body.redirect || "/orders");
    router.refresh();
  }

  return (
    <div className="stack">
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void requestCode(email);
        }}
      >
        <label>
          Email on your account
          <input
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>
        <button className="button full" type="submit" disabled={pending}>
          Email me a code
        </button>
      </form>
      {delivery === "sample" ? (
        <div className="ok">
          <p>Email delivery isn&apos;t connected yet, so the code is on this screen.</p>
          <p className="code">{code}</p>
        </div>
      ) : null}
      {delivery === "email" ? (
        <div className="ok">
          <p>If that email is on a Surface Plus account, we sent a code. It expires in 15 minutes.</p>
        </div>
      ) : null}
      {delivery ? (
        <form className="stack" onSubmit={verify}>
          <label>
            One-time code
            <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} required />
          </label>
          <button className="button full" type="submit" disabled={pending}>
            Sign in
          </button>
        </form>
      ) : null}
      {error ? <p className="alert">{error}</p> : null}
      {picks.length ? (
        <div>
          <p className="quiet">{sample ? "Or step into a sample account." : "Sample accounts"}</p>
          <div className="picks">
            {picks.map((pick) => (
              <button key={pick.email} className="button secondary" type="button" onClick={() => void requestCode(pick.email)}>
                <span>
                  <strong>{pick.label}</strong>
                  <span className="quiet"> {pick.detail}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
