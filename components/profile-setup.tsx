"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, CircleAlert, Camera, Loader2, Trash2, Upload } from "lucide-react";

type Completion = { role: string; complete: boolean; avatar: number; rules: number; missing: { key: string; label: string }[] };
type Account = { id: number; display_name: string; role: string; phone: string | null; birth_date: string | null; preferred_language: string | null; emergency_contact_name: string | null; emergency_contact_phone: string | null; public_bio: string | null; languages: string | null; location_label: string | null; professional_title: string | null; license_number: string | null; clinic_name: string | null; city: string | null; clinic_city: string | null; has_avatar: number; accepting_requests: boolean };

const avatarUrl = (id: number) => `/api/demo/account/avatar/${id}`;

/** Reusable setup panel — used standalone in /onboarding and inside profile pages. */
export function ProfileSetup({ onDone, standalone = false }: { onDone?: () => void; standalone?: boolean }) {
  const [completion, setCompletion] = useState<Completion | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const me = await fetch("/api/auth/me", { cache: "no-store" }).then(r => { if (!r.ok) throw Error("Sign in required"); return r.json(); });
      setAccount(me);
      const comp = await fetch("/api/demo/account/me/completion", { cache: "no-store" }).then(r => { if (!r.ok) throw Error("Service unavailable"); return r.json(); });
      setCompletion(comp);
      setForm(Object.fromEntries(Object.entries(me).map(([k, v]) => [k, String(v ?? "")])));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load your profile"); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const PATIENT_FIELDS: { key: string; label: string; type?: string }[] = [
    { key: "phone", label: "Phone number" }, { key: "birth_date", label: "Date of birth", type: "date" },
    { key: "preferred_language", label: "Preferred language (en/fr/ar)" },
    { key: "emergency_contact_name", label: "Emergency contact name" }, { key: "emergency_contact_phone", label: "Emergency contact phone" },
    { key: "city", label: "City" },
  ];
  const DOCTOR_FIELDS: { key: string; label: string }[] = [
    { key: "professional_title", label: "Professional title" }, { key: "license_number", label: "License number" },
    { key: "public_bio", label: "Public bio" }, { key: "languages", label: "Languages spoken" },
    { key: "location_label", label: "Practice location" }, { key: "clinic_name", label: "Clinic name" }, { key: "city", label: "City" },
  ];
  const fields: { key: string; label: string; type?: string }[] = completion?.role === "DOCTOR" ? DOCTOR_FIELDS : PATIENT_FIELDS;

  async function uploadAvatar(file: File) {
    setError(""); setNotice(""); setBusy(true);
    try {
      const fd = new FormData(); fd.append("file", file);
      const r = await fetch("/api/demo/account/me/avatar", { method: "POST", body: fd });
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error ?? "Upload failed"); }
      setNotice("Picture updated.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Upload failed"); }
    finally { setBusy(false); }
  }
  async function removeAvatar() {
    setBusy(true);
    try { await fetch("/api/demo/account/me/avatar", { method: "DELETE" }); setNotice("Picture removed."); await load(); }
    finally { setBusy(false); }
  }

  async function save() {
    setError(""); setNotice(""); setBusy(true);
    try {
      const payload: Record<string, string> = { displayName: form.display_name ?? "" };
      fields.forEach(f => { payload[{ emergency_contact_name: "emergencyContactName", emergency_contact_phone: "emergencyContactPhone", preferred_language: "preferredLanguage", professional_title: "professionalTitle", license_number: "licenseNumber", public_bio: "publicBio", location_label: "locationLabel", clinic_name: "clinicName" }[f.key] ?? f.key] = form[f.key] ?? ""; });
      payload.phone = form.phone ?? "";
      payload.city = form.city ?? "";
      const r = await fetch("/api/auth/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Could not save");
      setNotice("Saved — recorded in the audit trail.");
      await load();
      onDone?.();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save"); }
    finally { setBusy(false); }
  }

  if (completion?.role === "ADMIN") return <div className="care-empty">Administrators manage access — no clinical profile setup applies.</div>;
  if (!completion) return <div className="care-empty">{error || "Loading your profile…"}</div>;

  const missingKeys = new Set(completion.missing.map(m => m.key));
  return <section className="care-panel setup-panel" id="profile-setup">
    <div className="care-panel-header"><div><Camera size={19} /><span>{standalone ? "Set up your profile" : "Profile setup"}</span></div>
      {completion.complete
        ? <span className="pill-complete"><Check size={14} /> Finalised</span>
        : <span className="pill-missing">{completion.missing.length} item{completion.missing.length === 1 ? "" : "s"} left</span>}
    </div>
    <p className="care-panel-lede">You can skip any part and come back later — your workspace stays usable, and this card will keep nudging you until it is done. {completion.role === "DOCTOR" ? "Publishing to the patient directory requires a finalised checklist." : ""}</p>
    {completion.role === "DOCTOR" && <div className="setup-checklist">
      {completion.rules === 0
        ? <a className="setup-item missing setup-item-link" href="/doctor/availability"><CircleAlert size={15} /> Set your weekly hours<ArrowRight size={14} className="setup-item-arrow" /></a>
        : <span className="setup-item"><Check size={15} /> Weekly hours configured ({completion.rules} rule{completion.rules === 1 ? "" : "s"})</span>}
    </div>}
    {error && <p className="auth-error" role="alert">{error}</p>}
    {notice && <p className="profile-success" role="status">{notice}</p>}
    <div className="setup-avatar-row">
      <span className="setup-avatar">{account?.has_avatar ? <img src={`${avatarUrl(account.id)}?v=${Date.now()}`} alt="My profile picture" /> : <Camera size={26} strokeWidth={1.4} />}</span>
      <div className="setup-avatar-actions">
        <button className="portal-secondary" disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={15} /> {account?.has_avatar ? "Replace picture" : "Add picture"}</button>
        {!!account?.has_avatar && <button className="text-danger" disabled={busy} onClick={removeAvatar}><Trash2 size={15} /> Remove</button>}
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { const f = e.target.files?.[0]; if (f) uploadAvatar(f); e.target.value = ""; }} />
        <small>JPEG, PNG or WebP · 8 MB max · stored outside the web root</small>
      </div>
    </div>
    <div className="setup-checklist">
      {fields.map(f => <div key={f.key} className={missingKeys.has(f.key) ? "setup-item missing" : "setup-item"}>
        {missingKeys.has(f.key) ? <CircleAlert size={15} /> : <Check size={15} />} {f.label}
      </div>)}
    </div>
    <div className="setup-fields">
      {fields.map(f => <label key={f.key} className="profile-field"><span>{f.label}</span>
        {f.type === "date" ? <input type="date" value={form[f.key] ?? ""} onChange={e => setForm({ ...form, [f.key]: e.target.value })} />
          : f.key === "public_bio" ? <textarea rows={3} value={form[f.key] ?? ""} onChange={e => setForm({ ...form, [f.key]: e.target.value })} />
          : <input value={form[f.key] ?? ""} onChange={e => setForm({ ...form, [f.key]: e.target.value })} />}
      </label>)}
    </div>
    <button className="portal-primary" disabled={busy} onClick={save}>{busy ? <Loader2 size={15} className="spin" /> : null} Save profile</button>
    {completion.role === "DOCTOR" && (completion.complete || !account?.accepting_requests) &&     <div className="setup-publish">
      {account?.accepting_requests
        ? <button className="portal-secondary" disabled={busy || !completion.complete} onClick={publish}>Unpublish from directory</button>
        : <button className="portal-primary" disabled={busy || !completion.complete} onClick={publish}>Publish to patient directory</button>}
      {!completion.complete && <small>Finalise every checked item first — then you'll appear in <b>Find a doctor</b>.</small>}
    </div>}
    {completion.role === "DOCTOR" && account?.accepting_requests && <div className="setup-publish setup-published-note">
      <span className="pill-complete"><Check size={13} /> Visible to patients</span>
      {publishNotice && <small className="publish-cta"><b>{publishNotice} </b><a href="/doctor/availability">Set your weekly hours now →</a></small>}
    </div>}
  </section>;

  async function publish() {
    setBusy(true); setError("");
    try {
      const accepting = !account?.accepting_requests;
      const r = await fetch("/api/demo/account/me/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accepting }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Could not publish");
      setNotice(accepting ? "Published — patients can book you now." : "Unpublished from the directory.");
      setPublishNotice(accepting ? "One last step: configure your créneaux so patients can actually book." : null);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not publish"); }
    finally { setBusy(false); }
  }
}

/** Gentle banner shown on dashboards until the checklist is finalised. */
export function ProfileBanner({ role }: { role: "patient" | "doctor" }) {
  const [incomplete, setIncomplete] = useState(false);
  useEffect(() => {
    fetch("/api/demo/account/me/completion", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(c => setIncomplete(c && !c.complete)).catch(() => undefined);
  }, []);
  if (!incomplete) return null;
  return <LinkBanner role={role} />;
}

import Link from "next/link";
function LinkBanner({ role }: { role: string }) {
  return <Link className="setup-banner" href="/onboarding">
    <CircleAlert size={17} />
    <div><strong>Finalise your profile</strong><small>{role === "doctor" ? "Complete the checklist to publish your profile to the patient directory." : "A few details are missing — finish them so your record is complete."}</small></div>
    <span>Continue →</span>
  </Link>;
}
