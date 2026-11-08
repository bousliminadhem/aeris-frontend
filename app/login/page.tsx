"use client";
import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff, Fingerprint, ShieldCheck } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";

export default function LoginPage() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [visible, setVisible] = useState(false), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  useEffect(() => { setExpired(new URLSearchParams(window.location.search).get("expired") === "1"); }, []);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const body = await result.json();
      if (!result.ok) throw new Error("We couldn't sign you in with those details. Check your email and password and try again.");
      const role = String(body.user.role).toLowerCase();
      const next = new URLSearchParams(window.location.search).get("next");
      // Only return to a same-origin page inside the signed-in role's own portal.
      const safe = next && /^\/[a-z]/.test(next) && (next === `/${role}` || next.startsWith(`/${role}/`) || next.startsWith(`/${role}?`));
      // Full page load rather than a client-side route change, so the new session's cookies and
      // server-rendered role gate are always used fresh (nothing cached from a previous account).
      window.location.assign(safe ? next : `/${role}`);
      return;
    } catch (e) { setError(e instanceof Error ? e.message : "Sign in failed"); }
    finally { setBusy(false); }
  }
  return <AuthShell
    eyebrow="SECURE ACCOUNT ACCESS"
    headline={<>Welcome back<br /><em>to clarity.</em></>}
    sub="Your clinical workspace and care journey — protected by a personal account."
    trust="Research prototype · Synthetic demonstration records">
    <form onSubmit={submit} className="auth-form auth-form-full">
      <span className="auth-glyph"><Fingerprint size={22} strokeWidth={1.7} /></span>
      <h2>Sign in to Aeris</h2>
      <p className="auth-lede">We will open the workspace assigned to your account.</p>
      {expired && <p className="auth-notice" role="status">Your session ended for your security. Sign in again to continue where you left off.</p>}
      <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
      <label>Password
        <span className="auth-password"><input type={visible ? "text" : "password"} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Your password" />
          <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
      </label>
      <button type="submit" disabled={busy} className="auth-submit">{busy ? "Opening your workspace…" : <><ShieldCheck size={16} /> Sign in securely <ArrowRight size={15} /></>}</button>
            {error && <p className="auth-error" role="alert">{error}</p>}
      <p className="auth-switch"><Link href="/reset">Forgot your password?</Link> · New here? <Link href="/signup">Create an account <ArrowRight size={13} /></Link></p>
    </form>
  </AuthShell>;
}
