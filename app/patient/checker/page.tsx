"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleAlert, Send, ShieldCheck, Sparkles } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import {
  fetchPatientReports, runSymptomCheck, shareReport, SYMPTOM_LABEL, usePatientVitals,
  type GuidanceReport, type PatientReportRow,
} from "@/lib/encounters-api";

const SYMPTOM_KEYS = Object.keys(SYMPTOM_LABEL);
const URGENCY_CLASS: Record<string, string> = { urgent: "urgent", soon: "soon", routine: "routine" };

export default function SymptomGuidePage() {
  const vitals = usePatientVitals();
  const [selected, setSelected] = useState<string[]>([]);
  const [duration, setDuration] = useState("2");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<(GuidanceReport & { id: number }) | null>(null);
  const [shared, setShared] = useState<string | null>(null);
  const [past, setPast] = useState<PatientReportRow[]>([]);

  useEffect(() => { fetchPatientReports().then(setPast).catch(() => setPast([])); }, []);

  function toggle(key: string) {
    setSelected(current => current.includes(key) ? current.filter(k => k !== key) : [...current, key]);
  }

  async function generate() {
    setError(""); setShared(null);
    if (selected.length === 0) { setError("Select at least one symptom."); return; }
    setBusy(true);
    try {
      const result = await runSymptomCheck({ symptoms: selected, durationDays: Number(duration), note: note.trim() || undefined });
      setReport({ ...result.report, id: result.id });
      fetchPatientReports().then(setPast).catch(() => undefined);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not generate the guide"); }
    finally { setBusy(false); }
  }

  async function share() {
    if (!report) return;
    setBusy(true); setError("");
    try {
      const result = await shareReport(report.id);
      const box = await fetchPatientReports();
      setPast(box);
      setShared(`Shared with your care team (${result.sharedWith ? "your clinician" : "care team"}). They are notified.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not share"); }
    finally { setBusy(false); }
  }

  return <PortalShell portal="patient"><CareSyncStatus mode={vitals.mode} error={vitals.mode === "error" ? "Health log unavailable" : undefined} />
    <div className="page-heading"><div><span className="page-eyebrow">HEALTH ASSISTANT · EDUCATIONAL ONLY</span><h1>Symptom guide<span className="heading-spark">✳</span></h1><p>A guided, plain-language review of how you feel. It explains terms, suggests when to contact your care team — and never diagnoses.</p></div></div>
    <div className="care-two-column">
      <div>
        <section className="care-panel"><span className="page-eyebrow">STEP 1 · HOW YOU FEEL</span><h2>Select your symptoms</h2>
          <div className="symptom-grid">{SYMPTOM_KEYS.map(key => <button type="button" key={key} className={`symptom-chip ${selected.includes(key) ? "selected" : ""}`} onClick={() => toggle(key)} aria-pressed={selected.includes(key)}>{SYMPTOM_LABEL[key]}</button>)}</div>
          <label className="intake-field">How many days has this been going on?<select value={duration} onChange={e => setDuration(e.target.value)}>{[1, 2, 3, 5, 7, 10, 14, 21, 30].map(d => <option key={d} value={d}>{d} day{d > 1 ? "s" : ""}</option>)}</select></label>
          <label className="intake-field">Anything else your care team should know? (optional)<textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="Context, triggers, what helps…" /></label>
          <div className="home-vitals-note"><Sparkles size={15} /><span>{vitals.rows.length ? `Your latest home measurements from the last 72 hours will be included (${new Set(vitals.rows.map(r => r.type)).size} types logged).` : "No recent home measurements — add some in your Health log to enrich this guide."}</span></div>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="portal-primary" disabled={busy} onClick={generate}>{busy ? "Preparing…" : "Generate my guide"}</button>
        </section>
        {report && <section className={`care-panel report-card report-${URGENCY_CLASS[report.urgency]}`}>
          <span className="page-eyebrow">STEP 2 · YOUR EDUCATIONAL GUIDE</span>
          <h2>{report.headline}</h2>
          <div className="report-urgency">{report.urgency === "urgent" ? "Needs attention today" : report.urgency === "soon" ? "Discuss soon" : "Routine"}</div>
          <ul>{report.guidance.map((line, i) => <li key={i}>{line}</li>)}</ul>
          {report.vitalsSnapshot && <div className="report-vitals"><strong>Your measurements included:</strong><span>{Object.entries(report.vitalsSnapshot).map(([k, v]) => `${k.replaceAll("_", " ")} ${v}`).join(" · ")}</span></div>}
          {report.education.length > 0 && <div className="report-education"><strong>Understanding the words:</strong><ul>{report.education.map((line, i) => <li key={i}>{line}</li>)}</ul></div>}
          <div className="clinical-actions">
            <button className="portal-primary" disabled={busy} onClick={share}><Send size={14} /> Send to my care team</button><a className="portal-secondary" href={`/api/demo/patient/me/reports/${report.id}/report.pdf`} target="_blank" rel="noreferrer">Download PDF</a>
            <Link className="portal-secondary" href="/patient/vitals">Open health log</Link>
          </div>
          {shared && <p className="profile-success" role="status">{shared}</p>}
          <p className="care-panel-lede"><ShieldCheck size={14} /> {report.disclaimer}</p>
        </section>}
      </div>
      <aside>
        <section className="care-panel"><span className="page-eyebrow">YOUR PAST GUIDES</span><h2>History</h2>
          <div className="rule-list">{past.map(r => <div className="rule-row" key={r.id}>
            <div><strong>{r.report_json?.headline ?? "Guide"}</strong><small>{new Date(r.created_at.endsWith("Z") ? r.created_at : `${r.created_at}Z`).toLocaleDateString("en", { month: "short", day: "numeric" })} · {r.status === "SHARED" ? `shared with ${r.shared_with ?? "care team"}` : "not shared"}</small></div>
            <span className={`care-status ${r.report_json?.urgency === "routine" ? "confirmed" : ""}`}>{r.report_json?.urgency ?? "—"}</span>
          </div>)}
            {past.length === 0 && <div className="care-empty"><CircleAlert size={18} /> No guides yet — generate your first one on the left.</div>}</div>
        </section>
        <section className="care-panel"><span className="page-eyebrow">HARD LIMITS</span><h2>What this is not</h2>
          <p className="care-panel-lede">This guide never diagnoses, never suggests medication, and never replaces your clinician. It reads only your own log entries and answers, follows fixed transparent rules, and always points back to your care team.</p>
          <p className="care-panel-lede">In an emergency, call your local emergency number directly.</p>
        </section>
      </aside>
    </div>
  </PortalShell>;
}
