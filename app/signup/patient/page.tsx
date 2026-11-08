"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, HeartPulse } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";

const REQUIREMENTS = [
  { id: "len", label: "At least 12 characters", test: (pw: string) => pw.length >= 12 },
  { id: "upper", label: "An uppercase letter", test: (pw: string) => /[A-Z]/.test(pw) },
  { id: "lower", label: "A lowercase letter", test: (pw: string) => /[a-z]/.test(pw) },
  { id: "digit", label: "A number", test: (pw: string) => /\d/.test(pw) },
  { id: "symbol", label: "A symbol (e.g. ! $ ?)", test: (pw: string) => /[^A-Za-z0-9]/.test(pw) },
] as const;

function strength(pw: string): { score: number; label: string } {
  if (!pw) return { score: 0, label: "Empty" };
  const passed = REQUIREMENTS.filter(r => r.test(pw)).length;
  const label = pw.length < 12 || passed <= 2 ? "Weak" : passed === 3 || passed === 4 ? "Fair" : passed === 5 && pw.length < 14 ? "Strong" : "Excellent";
  return { score: passed, label };
}

/** Step 02 — patient credentials on its own full-screen page. */
export default function PatientSignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ displayName: "", email: "", birthDate: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const meter = useMemo(() => strength(form.password), [form.password]);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const r = await fetch("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? "Registration failed");
      window.location.assign("/onboarding"); return; // fresh load: drop any redirect cached for a previous session
    } catch (e) { setError(e instanceof Error ? e.message : "Registration failed"); }
    finally { setBusy(false); }
  }

  return <AuthShell
    eyebrow="STEP 02 · YOUR DETAILS"
    headline={<>A workspace<br /><em>molded to you.</em></>}
    sub="Create your patient account for this synthetic research workspace — you'll shape your profile right after."
    trust="Research prototype · Synthetic demonstration records">
    <form onSubmit={submit} className="auth-form auth-form-full">
      <span className="auth-glyph"><HeartPulse size={22} strokeWidth={1.7} /></span>
      <h2>Create your account</h2>
      <button type="button" className="auth-back" onClick={() => router.push("/signup")}><ArrowLeft size={15} /> I'm not a patient — go back</button>
      <label>Full name<input required minLength={2} maxLength={160} autoComplete="name" value={form.displayName} onChange={e => setForm({ ...form, displayName: e.target.value })} /></label>
      <label>Email address<input required type="email" autoComplete="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
      <label>Date of birth<input type="date" value={form.birthDate} onChange={e => setForm({ ...form, birthDate: e.target.value })} /></label>
      <label>Password
        <input required type="password" autoComplete="new-password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} aria-describedby="pw-meter" />
        <span className="pw-meter" id="pw-meter" data-strength={meter.label.toLowerCase()}>
          <span className="pw-bars">
            {[0, 1, 2, 3].map(i => <span key={i} className={`pw-bar ${meter.score > i ? `on pw-${["weak", "fair", "strong", "excellent"][Math.min(meter.score - 2, 3)] ?? "strong"}` : ""}`} />)}
          </span>
          <small className="pw-label">{meter.label}</small>
        </span>
        <ul className="pw-reqs">
          {REQUIREMENTS.map(r => <li key={r.id} className={r.test(form.password) ? "pw-passed" : ""}><Check size={12} /> {r.label}</li>)}
        </ul>
      </label>
      <button type="submit" disabled={busy} className="auth-submit">{busy ? "Creating — one moment…" : "Create account"}</button>
      {error && <p className="auth-error" role="alert">{error}</p>}
    </form>
  </AuthShell>;
}
