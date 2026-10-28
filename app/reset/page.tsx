"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, KeyRound, Loader2, MailCheck } from "lucide-react";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";

const REQUIREMENTS = [
  { id: "len", label: "At least 12 characters", test: (pw: string) => pw.length >= 12 },
  { id: "upper", label: "An uppercase letter", test: (pw: string) => /[A-Z]/.test(pw) },
  { id: "lower", label: "A lowercase letter", test: (pw: string) => /[a-z]/.test(pw) },
  { id: "digit", label: "A number", test: (pw: string) => /\d/.test(pw) },
  { id: "symbol", label: "A symbol (e.g. ! $ ?)", test: (pw: string) => /[^A-Za-z0-9]/.test(pw) },
] as const;

function strength(pw: string): { passed: number; label: string } {
  if (!pw) return { passed: 0, label: "Empty" };
  const passed = REQUIREMENTS.filter(r => r.test(pw)).length;
  const label = pw.length < 12 || passed <= 2 ? "Weak" : passed === 3 || passed === 4 ? "Fair" : passed === 5 && pw.length < 14 ? "Strong" : "Excellent";
  return { passed, label };
}

function ResetInner() {
  const router = useRouter();
  const params = useSearchParams();  const [mode, setMode] = useState<"request" | "confirm" | "sent" | "changed">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const meter = useMemo(() => strength(password), [password]);

  useEffect(() => {
    const t = params.get("token") ?? "", e = params.get("email") ?? "";
    if (t && e) { setMode("confirm"); setToken(t); setEmail(e); }
  }, [params]);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const path = mode === "request" ? "/api/demo/account/password-reset" : "/api/demo/account/password-confirm";
      const body = mode === "request" ? { email } : { email, token, newPassword: password };
      const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Could not process the request");
      if (mode === "request") setMode("sent");
      else { setMode("changed"); setTimeout(() => router.replace("/login"), 2600); }
    } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong"); }
    finally { setBusy(false); }
  }

  return <AuthShell
    eyebrow={mode === "request" ? "ACCOUNT RECOVERY" : "NEW CREDENTIALS"}
    headline={mode === "request" ? <>Back in<br /><em>three steps.</em></> : <>Choose a<br /><em>new password.</em></>}
    sub="Recovery works with one-time codes that expire in 30 minutes. In this prototype they are delivered to the local outbox instead of real e-mail."
    trust="Research prototype · Synthetic demonstration records">
    <form onSubmit={submit} className="auth-form auth-form-full">
      <span className="auth-glyph">{mode === "request" ? <KeyRound size={22} strokeWidth={1.7} /> : <MailCheck size={22} strokeWidth={1.7} />}</span>
      {mode === "request" && <>
        <h2>Request a reset code</h2>
        <p className="auth-lede">Enter the e-mail on your account. The response looks the same whether or not the address exists.</p>
        <label>Email address<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
        <button type="submit" disabled={busy} className="auth-submit">{busy ? "Sending…" : "Send reset code"}</button>
      </>}
      {mode === "sent" && <>
        <h2>Check the prototype outbox</h2>
        <p className="auth-lede">If that address has an account, a 96-character code is waiting in the local <b>dev outbox</b>. Paste it below together with the new password.</p>
        <label>Reset code<input required autoComplete="one-time-code" value={token} onChange={e => setToken(e.target.value)} spellCheck={false} /></label>
        <label>New password
          <input required type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
          <span className="pw-meter" id="pw-meter">
            <span className="pw-bars">{[0, 1, 2, 3].map(i => <span key={i} className={`pw-bar ${meter.passed > i ? "on" : ""} ${meter.passed >= 5 ? "pw-max" : meter.passed >= 4 ? "pw-strong" : meter.passed >= 3 ? "pw-fair" : "pw-weak"}`} />)}</span>
            <small className="pw-label">{meter.label}</small>
          </span>
          <ul className="pw-reqs">{REQUIREMENTS.map(r => <li key={r.id} className={r.test(password) ? "pw-passed" : ""}><Check size={12} /> {r.label}</li>)}</ul>
        </label>
        <button type="submit" disabled={busy} className="auth-submit">{busy ? "Changing…" : "Set new password"}</button>
      </>}
      {mode === "confirm" && <>
        <h2>Set your new password</h2>
        <p className="auth-lede">Your current sessions will be signed out once the change completes.</p>
        <label>Account email<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Reset code<input required autoComplete="one-time-code" value={token} onChange={e => setToken(e.target.value)} spellCheck={false} /></label>
        <label>New password
          <input required type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
          <span className="pw-meter">
            <span className="pw-bars">{[0, 1, 2, 3].map(i => <span key={i} className={`pw-bar ${meter.passed > i ? "on" : ""} ${meter.passed >= 5 ? "pw-max" : meter.passed >= 4 ? "pw-strong" : meter.passed >= 3 ? "pw-fair" : "pw-weak"}`} />)}</span>
            <small className="pw-label">{meter.label}</small>
          </span>
          <ul className="pw-reqs">{REQUIREMENTS.map(r => <li key={r.id} className={r.test(password) ? "pw-passed" : ""}><Check size={12} /> {r.label}</li>)}</ul>
        </label>
        <button type="submit" disabled={busy} className="auth-submit">{busy ? <Loader2 size={15} className="spin" /> : null} {busy ? "Changing…" : "Set new password"}</button>
      </>}
      {mode === "changed" && <><h2>Password changed</h2><p className="auth-lede"><Check size={13} style={{ display: "inline-block", verticalAlign: "-2px" }} /> All previous sessions were signed out. Redirecting you to sign in…</p></>}
      {error && <p className="auth-error" role="alert">{error}</p>}
    </form>
  </AuthShell>;
}
export default function ResetPage() {
  return <Suspense fallback={null}><ResetInner /></Suspense>;
}