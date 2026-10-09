"use client";

import { useEffect, useState } from "react";
import { CalendarDays, FileHeart, HeartPulse, Printer, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { NotificationCenter } from "@/components/notification-center";
import {
  fetchPatientRecords, printRecordUrl, refillLabel, relativeTime, usePatientRefills, type PatientRecords,
} from "@/lib/encounters-api";

export default function PatientRecordsPage() {
  const [records, setRecords] = useState<PatientRecords | null>(null);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [refillForm, setRefillForm] = useState({ medication: "", note: "" });
  const [refillError, setRefillError] = useState("");
  const [refillNotice, setRefillNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [careTeam, setCareTeam] = useState<{ id: number; display_name: string; specialty: string | null }[]>([]);
  const [doctorId, setDoctorId] = useState("");
  const refills = usePatientRefills();
  useEffect(() => {
    setMode("loading");
    fetchPatientRecords().then(r => { setRecords(r); setMode("live"); }).catch(e => { setError(e instanceof Error ? e.message : "Records unavailable"); setMode("error"); });
    fetch("/api/demo/patient/me/care-team", { cache: "no-store" }).then(r => r.ok ? r.json() : []).then((rows) => { setCareTeam(rows); if (rows.length) setDoctorId(String(rows[0].id)); }).catch(() => setCareTeam([]));
  }, []);
  const submitRefill = async () => {
    setRefillError(""); setRefillNotice("");
    if (refillForm.medication.trim().length < 2) { setRefillError("Name the medication you need refilled."); return; }
    const target = Number(doctorId);
    if (!target) { setRefillError("No care team on file yet — refill requests need an assigned clinician."); return; }
    setBusy(true);
    try {
      await refills.request(target, refillForm.medication.trim(), refillForm.note.trim() || undefined);
      setRefillForm({ medication: "", note: "" });
      setRefillNotice("Refill request sent to your care team. You will be notified of the decision.");
    } catch (e) {
      setRefillError(e instanceof Error ? e.message : "Could not send the request");
    } finally { setBusy(false); }
  };
  const summary = records?.summaries?.[0];
  return <PortalShell portal="patient"><CareSyncStatus mode={mode} error={error} />
    <div className="page-heading"><div><span className="page-eyebrow">RELEASED INFORMATION · SYNTHETIC DEMO</span><h1>My records<span className="heading-spark">✳</span></h1><p>Only information reviewed and shared by your care team appears here.</p></div></div>
    <div className="care-two-column"><div>
      <section className="care-panel"><span className="page-eyebrow">VISIT SUMMARY</span><h2>Care-team summary</h2>
        <p>{summary?.summary_text ?? "No care team summary has been released in this demo yet."}</p>
        <div className="record-summary"><CalendarDays size={18} /><span>{summary ? new Date(summary.released_at.endsWith("Z") ? summary.released_at : `${summary.released_at}Z`).toLocaleDateString("en", { day: "2-digit", month: "long", year: "numeric" }) : "Awaiting release"}</span><span>Your care team</span></div>
        <div className="clinical-actions">
          {summary && <a className="portal-secondary" href={printRecordUrl(summary.release_id)} target="_blank" rel="noreferrer"><Printer size={14} /> Print / save summary</a>}
          <Link href="/patient" className="care-link">Ask about this summary →</Link>
        </div>
      </section>
      <section className="care-panel"><span className="page-eyebrow">SHARED DIAGNOSES</span><h2>Clinical findings</h2>
        {(records?.diagnoses ?? []).length ? records?.diagnoses.map((d, i) => <div className="patient-record-item" key={i}><FileHeart size={17} /><div><strong>{d.description}</strong><small>Code {d.code || "not recorded"} · confirmed by clinician in demo</small></div></div>) : <p className="care-empty">No confirmed findings have been shared in this demo.</p>}
      </section>
      <section className="care-panel"><span className="page-eyebrow">REFILL REQUESTS</span><h2>Ask for a refill</h2>
        <p className="care-panel-lede">Request a repeat of medication your care team has prescribed. They decide — you are notified here and in notifications.</p>
        {refillNotice && <p className="profile-success" role="status">{refillNotice}</p>}
        {refillError && <p className="auth-error" role="alert">{refillError}</p>}
        <div className="enc-upload">
          <div className="enc-upload-row">
            <select aria-label="Care team member" value={doctorId} onChange={e => setDoctorId(e.target.value)}>{careTeam.map(d => <option key={d.id} value={d.id}>{d.display_name}{d.specialty ? ` · ${d.specialty}` : ""}</option>)}</select>
            <input placeholder="Medication name" value={refillForm.medication} onChange={e => setRefillForm({ ...refillForm, medication: e.target.value })} aria-label="Medication name" />
            <input placeholder="Note (optional)" value={refillForm.note} onChange={e => setRefillForm({ ...refillForm, note: e.target.value })} aria-label="Note" />
          </div>
          <button className="portal-primary" disabled={busy} onClick={submitRefill}>{busy ? "Sending…" : "Send refill request"}</button>
        </div>
        <div className="rule-list">{refills.rows.map(r => <div className="rule-row" key={r.id}>
          <div><strong>{r.medication_name}</strong><small>{relativeTime(r.created_at)}{r.decision_note ? ` · ${r.decision_note}` : ""}</small></div>
          <span className={`care-status ${r.status === "APPROVED" || r.status === "FULFILLED" ? "confirmed" : r.status === "DENIED" ? "" : ""}`}>{refillLabel[r.status] ?? r.status}</span>
        </div>)}
          {refills.mode === "live" && refills.rows.length === 0 && <div className="care-empty">No refill requests yet.</div>}
        </div>
      </section>
    </div>
    <div>
      <section className="care-panel"><span className="page-eyebrow">SHARED PRESCRIPTIONS</span><h2>Medication records</h2>
        {(records?.prescriptions ?? []).length ? records?.prescriptions.map((p, i) => <div className="patient-record-item" key={i}><HeartPulse size={17} /><div><strong>{p.item_name}</strong><small>{[p.dose_text, p.frequency_text, p.duration_text].filter(Boolean).join(" · ") || p.instructions || "Details on the signed prescription"}</small></div></div>) : <p className="care-empty">No signed prescriptions have been shared in this demo.</p>}
        <div className="inline-note"><Sparkles size={16} /> Prescription changes are always made by your clinician — never by the assistant.</div>
      </section>
      <NotificationCenter role="patient" />
      <section className="care-panel"><span className="page-eyebrow">PRIVACY</span><h2>What is and is not shared</h2>
        <p className="care-panel-lede"><ShieldCheck size={14} /> You see only what your care team explicitly releases. Drafts, clinical notes and experimental AI outputs never appear here.</p>
      </section>
    </div></div></PortalShell>;
}
