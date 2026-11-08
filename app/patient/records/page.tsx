"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, ChevronDown, Download, FileHeart, HeartPulse, MessagesSquare, Printer, ShieldCheck, Sparkles, Stethoscope } from "lucide-react";
import Link from "next/link";
import { documentUrl } from "@/lib/documents-api";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { NotificationCenter } from "@/components/notification-center";
import {
  errorMessage, fetchCareTeam, fetchPatientRecords, parseUtc, printRecordUrl, refillLabel, relativeTime, usePatientRefills,
  type CareTeamMember, type PatientRecords,
} from "@/lib/encounters-api";

type Summary = PatientRecords["summaries"][number];
const longDate = (iso: string | null) => parseUtc(iso)?.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" }) ?? "—";
const visitLabel = (type: string) => { const t = type.replaceAll("_", " ").toLowerCase(); return `${t.charAt(0).toUpperCase()}${t.slice(1)} visit`; };

/** One released visit, explained in the clinician's own words. */
function VisitExplainer({ summary, diagnoses, open, onToggle }: { summary: Summary; diagnoses: PatientRecords["diagnoses"]; open: boolean; onToggle: () => void }) {
  const mine = diagnoses.filter(d => d.encounter_id === summary.encounter_id);
  const visit = parseUtc(summary.visit_at);
  return <article className={`explainer-card ${open ? "open" : ""}`}>
    <button type="button" className="explainer-toggle" aria-expanded={open} onClick={onToggle}>
      <span className="explainer-date"><strong>{visit?.toLocaleDateString("en", { day: "2-digit" }) ?? "—"}</strong><small>{visit?.toLocaleDateString("en", { month: "short" }) ?? ""}</small></span>
      <span className="explainer-title"><strong>{visitLabel(summary.visit_type)}</strong><small>{summary.clinician} · shared {longDate(summary.released_at)}</small></span>
      <ChevronDown size={18} className="explainer-chevron"/>
    </button>
    {open && <div className="explainer-body">
      <section><h3><Stethoscope size={15}/> Summary</h3><p>{summary.summary_text}</p></section>
      {(summary.findings_text || mine.length > 0) && <section><h3><FileHeart size={15}/> What we found</h3>{summary.findings_text && <p>{summary.findings_text}</p>}
        {mine.length > 0 && <ul className="explainer-dx">{mine.map((d, i) => <li key={i}>{d.description}{d.code ? <small> · {d.code}</small> : null}</li>)}</ul>}</section>}
      {summary.next_steps_text && <section><h3><CalendarDays size={15}/> What happens next</h3><p>{summary.next_steps_text}</p>{summary.follow_up_at && <p className="explainer-follow">Follow-up planned for {longDate(summary.follow_up_at)}.</p>}</section>}
      {summary.warning_signs_text && <section className="explainer-warning"><h3><AlertTriangle size={15}/> Seek care urgently if</h3><p>{summary.warning_signs_text}</p></section>}
      <div className="clinical-actions">
        <a className="portal-secondary" href={printRecordUrl(summary.release_id)} target="_blank" rel="noreferrer"><Printer size={14}/> Print</a>
        <a className="portal-secondary" href={documentUrl.patientVisit(summary.release_id)} target="_blank" rel="noreferrer"><Download size={14}/> Visit fiche PDF</a>
        <Link className="portal-secondary" href="/patient/assistant"><Sparkles size={14}/> Explain in simpler words</Link>
        <Link className="portal-primary" href="/patient/messages"><MessagesSquare size={14}/> Ask my doctor</Link>
      </div>
    </div>}
  </article>;
}

export default function PatientRecordsPage() {
  const [records, setRecords] = useState<PatientRecords | null>(null);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [refillForm, setRefillForm] = useState({ medication: "", note: "" });
  // Long histories stay readable: the latest few first, the rest one tap away.
  const [allVisits, setAllVisits] = useState(false);
  const [allDx, setAllDx] = useState(false);
  const [allRefills, setAllRefills] = useState(false);
  // One row per medicine (the latest prescription), so repeated refills don't bury the list.
  const meds = useMemo(() => { const by = new Map<string, { p: NonNullable<typeof records>["prescriptions"][number]; count: number }>();
    for (const p of records?.prescriptions ?? []) { const k = p.item_name.trim().toLowerCase(); const cur = by.get(k); if (!cur) by.set(k, { p, count: 1 }); else { cur.count++; if (p.signed_at > cur.p.signed_at) cur.p = p; } }
    return [...by.values()]; }, [records]);
  const [refillError, setRefillError] = useState("");
  const [refillNotice, setRefillNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [careTeam, setCareTeam] = useState<CareTeamMember[]>([]);
  const [openVisit, setOpenVisit] = useState<number | null>(null);
  const [doctorId, setDoctorId] = useState("");
  const refills = usePatientRefills();
  useEffect(() => {
    fetchPatientRecords().then(r => { setRecords(r); setOpenVisit(r.summaries[0]?.release_id ?? null); setMode("live"); }).catch(e => { setError(errorMessage(e, "Records unavailable")); setMode("error"); });
    fetchCareTeam().then(rows => { setCareTeam(rows); if (rows.length) setDoctorId(String(rows[0].id)); }).catch(() => setCareTeam([]));
  }, []);
  const submitRefill = async () => {
    setRefillError(""); setRefillNotice("");
    if (refillForm.medication.trim().length < 2) { setRefillError("Name the medication you need refilled."); return; }
    const target = Number(doctorId);
    if (!target) { setRefillError("No care team on file yet. Refill requests need an assigned clinician."); return; }
    setBusy(true);
    try {
      await refills.request(target, refillForm.medication.trim(), refillForm.note.trim() || undefined);
      setRefillForm({ medication: "", note: "" });
      setRefillNotice("Refill request sent to your care team. You will be notified of the decision.");
    } catch (e) {
      setRefillError(errorMessage(e, "Could not send the request"));
    } finally { setBusy(false); }
  };
  return <PortalShell portal="patient"><CareSyncStatus mode={mode} error={error} />
    <div className="page-heading"><div><span className="page-eyebrow">Released information · synthetic demo</span><h1>My records</h1><p>Only information reviewed and shared by your care team appears here.</p></div><a className="portal-primary" href={documentUrl.healthSummary()} target="_blank" rel="noreferrer"><Download size={15}/> Health summary PDF</a></div>
    <div className="care-two-column"><div>
      <section className="care-panel"><span className="page-eyebrow">Visit explainers</span><h2>Your visits, explained</h2>
        {mode === "loading" && <div className="worklist-skeleton" aria-hidden><span className="skeleton"/><span className="skeleton"/></div>}
        {records && records.summaries.length === 0 && <p className="care-empty">Your care team has not shared a visit summary yet. It appears here as soon as they do.</p>}
        <div className="explainer-stack">{(records?.summaries ?? []).slice(0, allVisits ? undefined : 4).map(sm => <VisitExplainer key={sm.release_id} summary={sm} diagnoses={records?.diagnoses ?? []}
          open={openVisit === sm.release_id} onToggle={() => setOpenVisit(openVisit === sm.release_id ? null : sm.release_id)}/>)}</div>
        {(records?.summaries.length ?? 0) > 4 && <button type="button" className="queue-more list-more" onClick={() => setAllVisits(v => !v)}>{allVisits ? "Show fewer" : `Show all ${records?.summaries.length} visits`}</button>}
      </section>
      <section className="care-panel"><span className="page-eyebrow">Shared diagnoses</span><h2>Clinical findings</h2>
        {(records?.diagnoses ?? []).length ? records?.diagnoses.slice(0, allDx ? undefined : 6).map((d, i) => <div className="patient-record-item" key={i}><FileHeart size={17} /><div><strong>{d.description}</strong><small>{d.code ? `Code ${d.code} · ` : ""}confirmed by your clinician{d.released_at ? ` · shared ${relativeTime(d.released_at)}` : ""}</small></div></div>) : <p className="care-empty">No confirmed findings have been shared yet.</p>}
        {(records?.diagnoses.length ?? 0) > 6 && <button type="button" className="queue-more list-more" onClick={() => setAllDx(v => !v)}>{allDx ? "Show fewer" : `Show all ${records?.diagnoses.length} findings`}</button>}
      </section>
      <section className="care-panel" id="refills"><span className="page-eyebrow">Refill requests</span><h2>Ask for a refill</h2>
        <p className="care-panel-lede">Request a repeat of medication your care team has prescribed. They decide, and you are notified here.</p>
        {refillNotice && <p className="profile-success" role="status">{refillNotice}</p>}
        {refillError && <p className="auth-error" role="alert">{refillError}</p>}
        <div className="enc-upload">
          <div className="enc-upload-row">
            <select aria-label="Care team member" value={doctorId} onChange={e => setDoctorId(e.target.value)}>{careTeam.length === 0 && <option value="">No assigned clinician</option>}{careTeam.map(d => <option key={d.id} value={d.id}>{d.display_name}{d.specialty ? ` · ${d.specialty}` : ""}</option>)}</select>
            <input placeholder="Medication name" value={refillForm.medication} onChange={e => setRefillForm({ ...refillForm, medication: e.target.value })} aria-label="Medication name" />
            <input placeholder="Note (optional)" value={refillForm.note} onChange={e => setRefillForm({ ...refillForm, note: e.target.value })} aria-label="Note" />
          </div>
          <button className="portal-primary" disabled={busy} onClick={submitRefill}>{busy ? "Sending…" : "Send refill request"}</button>
        </div>
        <div className="rule-list">{refills.rows.slice(0, allRefills ? undefined : 5).map(r => <div className="rule-row" key={r.id}>
          <div><strong>{r.medication_name}</strong><small>{relativeTime(r.created_at)}{r.decision_note ? ` · ${r.decision_note}` : ""}</small></div>
          <span className={`care-status ${r.status === "APPROVED" || r.status === "FULFILLED" ? "confirmed" : r.status === "DENIED" ? "" : ""}`}>{refillLabel[r.status] ?? r.status}</span>
        </div>)}
          {refills.mode === "live" && refills.rows.length === 0 && <div className="care-empty">No refill requests yet.</div>}
          {refills.rows.length > 5 && <button type="button" className="queue-more list-more" onClick={() => setAllRefills(v => !v)}>{allRefills ? "Show fewer" : `Show all ${refills.rows.length} requests`}</button>}
        </div>
      </section>
    </div>
    <div>
      <section className="care-panel"><span className="page-eyebrow">Shared prescriptions</span><h2>Medication records</h2>
        {meds.length ? meds.map(({ p, count }, i) => <div className="patient-record-item" key={i}><HeartPulse size={17} /><div><strong>{p.item_name}{count > 1 && <em className="rx-count"> · prescribed {count}×</em>}</strong><small>{[p.dose_text, p.frequency_text, p.duration_text].filter(Boolean).join(" · ") || p.instructions || "Details on the signed prescription"}</small></div><a className="clinical-pdf" href={documentUrl.patientPrescription(p.id)} target="_blank" rel="noreferrer" aria-label={`Prescription PDF for ${p.item_name}`}><Download size={12}/> PDF</a><button type="button" className="rx-refill" onClick={() => { setRefillForm({ medication: p.item_name, note: "" }); document.getElementById("refills")?.scrollIntoView({ behavior: "smooth", block: "start" }); window.setTimeout(() => document.querySelector<HTMLInputElement>("#refills input[aria-label='Note']")?.focus(), 450); }}>Refill</button></div>) : <p className="care-empty">No signed prescriptions have been shared yet.</p>}
        <div className="inline-note"><Sparkles size={16} /> Prescription changes are always made by your clinician, never by the assistant.</div>
      </section>
      <NotificationCenter role="patient" />
      <section className="care-panel"><span className="page-eyebrow">Privacy</span><h2>What is and is not shared</h2>
        <p className="care-panel-lede"><ShieldCheck size={14} /> You see only what your care team explicitly releases. Drafts, clinical notes and experimental AI outputs never appear here.</p>
      </section>
    </div></div></PortalShell>;
}
