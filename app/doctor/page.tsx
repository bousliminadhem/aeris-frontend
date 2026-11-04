"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, ArrowUpRight, AudioLines, ChevronDown, Clock3, FileText, Filter, HeartPulse, MessagesSquare, Plus, ScanLine, Search, Sparkles, Stethoscope } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { NotificationCenter } from "@/components/notification-center";
import { ProfileBanner } from "@/components/profile-setup";
import { Dialog } from "@/components/dialog";
import { Stagger, StaggerItem } from "@/components/motion-list";
import { WorklistPanel } from "@/components/worklist-panel";
import {
  ageFrom, createEncounter, errorMessage, fetchDigest, fetchDoctorSharedReports, fetchRoster, fetchSharedReport, parseUtc, relativeTime,
  refillLabel, ruleLevel, STATUS_LABEL, useDoctorEncounters, useDoctorRefillInbox,
  type DoctorDigest, type EncounterRow, type RosterRow, type SharedReportDetail, type SharedReportRow,
} from "@/lib/encounters-api";

const evidence = [
  { href: "/doctor/ai/imaging", icon: ScanLine, title: "Imaging review", detail: "Original chest study, quality and visual explanation" },
  { href: "/doctor/ai/language", icon: FileText, title: "Clinical notes", detail: "Source spans, symptom timeline and guideline citations" },
  { href: "/doctor/ai/audio", icon: AudioLines, title: "Lung sounds", detail: "Recording, waveform segments and spoken transcript" },
  { href: "/doctor/ai/vitals", icon: HeartPulse, title: "Vitals & risk", detail: "Observation trends, units and calibrated risk context" },
];
const FILTERS: { label: string; value: string }[] = [
  { label: "All encounters", value: "ALL" },
  { label: "Review needed", value: "OPEN" },
  { label: "Review in progress", value: "REVIEWING" },
  { label: "Reviewed", value: "DECIDED" },
  { label: "Closed", value: "CLOSED" },
];
const VISIT_TYPES = ["EMERGENCY", "FOLLOW_UP", "CONSULTATION"];
const pad = (n: number) => String(n).padStart(2, "0");

function PriorityTag({ row }: { row: EncounterRow }) {
  const level = ruleLevel(row.latest_spo2);
  if (row.vitals_count === 0) return <span className="priority-tag priority-moderate"><span /> Awaiting signals</span>;
  return <span className={`priority-tag priority-${(level ?? "moderate").toLowerCase()}`}><span /> {level ?? "Rule hint"} · rule hint</span>;
}

export default function DoctorPage() {
  const router = useRouter();
  const { rows, mode, error, reload } = useDoctorEncounters();
  const refillInbox = useDoctorRefillInbox();
  const [sharedReports, setSharedReports] = useState<SharedReportRow[] | null>(null);
  const [openReport, setOpenReport] = useState<number | null>(null);
  const [deciding, setDeciding] = useState(false);
  const [refillError, setRefillError] = useState("");
  const [digest, setDigest] = useState<DoctorDigest | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [showIntake, setShowIntake] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [patientId, setPatientId] = useState("");
  const [visitType, setVisitType] = useState("FOLLOW_UP");
  const [complaint, setComplaint] = useState("");
  const [plan, setPlan] = useState("");

  useEffect(() => {
    fetchDigest().then(setDigest).catch(() => setDigest(null));
    fetchDoctorSharedReports().then(setSharedReports).catch(() => setSharedReports(null));
  }, [rows]);

  const filtered = useMemo(() => rows.filter(r => (filter === "ALL" || r.status === filter)
    && `${r.patient_name} ${r.chief_complaint}`.toLowerCase().includes(search.toLowerCase())), [rows, search, filter]);
  const counts = { total: rows.length, review: rows.filter(r => r.status === "OPEN" || r.status === "REVIEWING").length };

  async function openIntake() {
    setShowIntake(true);
    setCreateError("");
    if (!roster.length) {
      try { setRoster(await fetchRoster()); } catch (e) { setCreateError(errorMessage(e, "Your patient roster could not be loaded.")); }
    }
  }

  async function submitEncounter() {
    setCreateError("");
    if (!patientId) { setCreateError("Select a patient from your roster."); return; }
    if (complaint.trim().length < 4) { setCreateError("Describe the chief complaint (4+ characters)."); return; }
    setCreating(true);
    try {
      const created = await createEncounter({ patientId: Number(patientId), visitType, chiefComplaint: complaint.trim(), planText: plan.trim() || undefined });
      setShowIntake(false); setPatientId(""); setComplaint(""); setPlan("");
      await reload();
      router.push(`/doctor/encounter/${created.id}`);
    } catch (e) {
      setCreateError(errorMessage(e, "Could not create the encounter"));
    } finally {
      setCreating(false);
    }
  }

  async function decideRefill(id: number, action: "APPROVE" | "DENY" | "FULFILL", note?: string) {
    setDeciding(true); setRefillError("");
    try { await refillInbox.decide(id, action, note); }
    catch (e) { setRefillError(errorMessage(e, "The refill decision was not saved.")); }
    finally { setDeciding(false); }
  }

  const awaitingRefills = refillInbox.rows.filter(r => r.status === "REQUESTED").length;

  return <PortalShell portal="doctor"><CareSyncStatus mode={mode} error={error}/><ProfileBanner role="doctor"/>
    <div className="page-heading">
      <div><div className="page-eyebrow">DAY SHIFT <span>•</span> SYNTHETIC DEMO RECORDS</div><h1>Triage queue<span className="heading-spark">✳</span></h1><p>Your assigned encounters and everything waiting on a decision.</p></div>
      <div className="heading-actions"><Link className="portal-secondary" href="/doctor/messages"><MessagesSquare size={17}/> Messages</Link><button className="portal-primary" onClick={openIntake}><Plus size={17}/> New encounter</button></div>
    </div>

    <Stagger className="doctor-stats">
      <StaggerItem className="stat-card"><span>Assigned encounters</span><strong>{pad(counts.total)}</strong><small>Live from the care API</small><Activity size={20}/></StaggerItem>
      <StaggerItem className="stat-card"><span>Need review</span><strong>{pad(digest ? digest.encountersOpen + digest.encountersReviewing : counts.review)}</strong><small>Open or in review</small><Stethoscope size={20}/></StaggerItem>
      <StaggerItem className="stat-card"><span>Requests to confirm</span><strong>{digest ? pad(digest.appointmentsRequested) : "—"}</strong><small>{digest ? "Appointment requests awaiting you" : "Digest unavailable"}</small><Clock3 size={20}/></StaggerItem>
      <StaggerItem className="stat-card"><span>New patient context</span><strong>{digest ? pad(digest.patientContextRecent) : "—"}</strong><small>{digest ? "Patient-entered · last 7 days" : "Digest unavailable"}</small><FileText size={20}/></StaggerItem>
      <StaggerItem className="stat-callout"><Sparkles size={22}/><strong>Four signals.<br/>One connected view.</strong><p>Every insight links to its source and timestamp.</p></StaggerItem>
    </Stagger>

    <WorklistPanel/>

    <section className="queue-panel" id="patients">
      <div className="queue-panel-head"><div><h2>Assigned encounters</h2><p>Ranked by your review. A fused AI score arrives only with validated models.</p></div><span className="queue-updated"><span/> {mode === "live" ? "Connected" : "Status unavailable"}</span></div>
      <div className="queue-tools">
        <label className="queue-search"><Search size={18}/><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search patients or complaints" aria-label="Search encounters"/></label>
        <label className="queue-filter"><Filter size={16}/><select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter encounters">{FILTERS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}</select><ChevronDown size={15}/></label>
      </div>
      <div className="queue-table-wrap"><table className="queue-table">
        <thead><tr><th>Patient / encounter</th><th>Rule priority</th><th>Latest SpO₂</th><th>Last update</th><th>Status</th><th><span className="sr-only">Open</span></th></tr></thead>
        <tbody>{mode === "loading" && rows.length === 0 && [0, 1, 2].map(i => <tr key={i} className="row-skeleton" aria-hidden><td colSpan={6}><span className="skeleton"/></td></tr>)}
          {filtered.map(r => <tr key={r.id}>
            <td><Link href={`/doctor/encounter/${r.id}`} className="patient-cell"><span className="patient-avatar">{r.patient_name.split(" ").map(x => x[0]).slice(0, 2).join("")}</span><span><strong>{r.patient_name} <small>· {ageFrom(r.birth_date)}</small></strong><small>{r.visit_type.replaceAll("_", " ")} · {r.chief_complaint}</small></span></Link></td>
            <td><PriorityTag row={r}/>{r.vitals_count === 0 && <small className="partial-label">Partial: no vitals recorded</small>}</td>
            <td className="numeric-cell">{r.latest_spo2 != null ? `${r.latest_spo2}%` : "—"}</td>
            <td className="muted-cell">{relativeTime(r.last_event_at ?? r.occurred_at)}</td>
            <td><span className={`status-tag ${r.status === "DECIDED" || r.status === "CLOSED" ? "status-reviewed" : ""}`}>{STATUS_LABEL[r.status] ?? r.status}</span></td>
            <td><Link href={`/doctor/encounter/${r.id}`} aria-label={`Open ${r.patient_name}`} className="table-arrow"><ArrowUpRight size={18}/></Link></td>
          </tr>)}</tbody>
      </table>
        {mode !== "loading" && filtered.length === 0 && <div className="queue-empty">{mode === "live" ? (rows.length ? "No encounters match this search. Try another name or filter." : "No assigned encounters yet. Open one from your roster.") : "Encounter data is unavailable right now."}</div>}
      </div>
      <div className="queue-foot">Showing {filtered.length} of {rows.length} assigned encounters <span>Priority is a transparent SpO₂ rule, not an AI score</span></div>
    </section>

    <section className="doctor-evidence-section">
      <div className="doctor-evidence-heading"><div><span className="page-eyebrow">CLINICAL EVIDENCE</span><h2>Review each signal at its source</h2><p>Four focused tools feed one accountable clinician decision. Model inference is not connected yet.</p></div><Link href="/doctor/ai/fusion">Explore evidence synthesis <ArrowRight size={15}/></Link></div>
      <Stagger className="doctor-evidence-grid">{evidence.map(({ href, icon: Icon, title, detail }, index) => <StaggerItem key={href}><Link href={href} className="doctor-evidence-card"><span className="doctor-evidence-icon"><Icon size={20}/></span><span className="page-eyebrow">0{index + 1} / SOURCE WORKSPACE</span><strong>{title}</strong><small>{detail}</small><span className="doctor-evidence-link">Open workspace <ArrowRight size={14}/></span></Link></StaggerItem>)}</Stagger>
    </section>

    <section className="care-panel" id="reports">
      <div className="care-panel-header"><div><Sparkles size={19}/><span>Patient-shared health reports</span></div><span>{sharedReports ? `${sharedReports.length} shared` : "Unavailable"}</span></div>
      <div className="rule-list">
        {(sharedReports ?? []).map(r => <div className="rule-row" key={r.id}><div><strong>{r.patient_name}</strong><small>{r.headline} · {relativeTime(r.created_at)}</small></div><div className="clinical-actions"><span className={`care-status ${r.urgency === "routine" ? "confirmed" : ""}`}>{r.urgency}</span><button className="portal-secondary" onClick={() => setOpenReport(r.id)}>View</button></div></div>)}
        {sharedReports?.length === 0 && <div className="care-empty">No patient-shared reports yet. Patients can send educational reports from their Symptom guide.</div>}
        {sharedReports === null && <div className="care-empty">Shared reports could not be loaded.</div>}
      </div>
    </section>

    <section className="care-panel" id="refills">
      <div className="care-panel-header"><div><HeartPulse size={19}/><span>Refill requests</span></div><span>{awaitingRefills} awaiting decision</span></div>
      {refillError && <p className="auth-error" role="alert">{refillError}</p>}
      <div className="rule-list">
        {refillInbox.rows.map(r => <div className="rule-row" key={r.id}>
          <div><strong>{r.medication_name} <small>· {r.patient_name}</small></strong><small>{relativeTime(r.created_at)}{r.note ? ` · ${r.note}` : ""}{r.status !== "REQUESTED" ? ` · ${refillLabel[r.status] ?? r.status}${r.decision_note ? `: ${r.decision_note}` : ""}` : ""}</small></div>
          <div className="clinical-actions">
            {r.status === "REQUESTED" && <><button className="portal-primary" disabled={deciding} onClick={() => decideRefill(r.id, "APPROVE")}>Approve</button><button className="portal-secondary" disabled={deciding} onClick={() => decideRefill(r.id, "DENY", "Reviewed, see visit notes")}>Decline</button></>}
            {r.status === "APPROVED" && <button className="portal-secondary" disabled={deciding} onClick={() => decideRefill(r.id, "FULFILL", "Issued")}>Mark fulfilled</button>}
          </div>
        </div>)}
        {refillInbox.mode === "live" && refillInbox.rows.length === 0 && <div className="care-empty">No refill requests right now.</div>}
        {refillInbox.mode === "error" && <div className="care-empty">Refill requests could not be loaded.</div>}
      </div>
    </section>

    <div className="doctor-bottom" id="assistant">
      <div className="doctor-insight"><div className="insight-icon"><Sparkles size={20}/></div><div><strong>Ask across the evidence</strong><p>Open any encounter to ask the grounded assistant about its recorded sources, with citations.</p></div><Link href="/doctor/ai/assistant">Explore assistant <ArrowRight size={16}/></Link></div>
      <div className="doctor-next"><span>WORKSPACE NOTE</span><p>Records here are synthetic. Authorization, scheduling, messaging and the clinical record are live; the assistant answers from the record through a language model. Imaging, audio, notes and risk models connect once they are evaluated.</p></div>
    </div>
    <NotificationCenter role="doctor"/>

    {openReport != null && <Dialog label="Shared health report" variant="drawer" className="chat-drawer" onClose={() => setOpenReport(null)}>
      <div className="drawer-head"><div><span className="page-eyebrow">PATIENT-SHARED · EDUCATIONAL</span><h2><Sparkles size={22}/> Health report</h2></div><button onClick={() => setOpenReport(null)} aria-label="Close report">×</button></div>
      <div className="report-drawer"><p className="care-panel-lede">Generated by the patient from their Symptom guide (rule-based, educational, not a diagnosis). Review alongside the clinical record.</p><ReportDetailView id={openReport}/></div>
    </Dialog>}

    {showIntake && <Dialog label="New encounter intake" className="intake-modal" onClose={() => setShowIntake(false)}>
      <span className="page-eyebrow">ENCOUNTER INTAKE</span><h2>Open a new encounter.</h2>
      <p>Creates a record for a patient assigned to you. Evidence can be attached afterwards; the review timeline starts immediately.</p>
      {createError && <p className="auth-error" role="alert">{createError}</p>}
      <label className="intake-field">Patient<select value={patientId} onChange={e => setPatientId(e.target.value)} data-autofocus><option value="">Select a patient…</option>{roster.map(p => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select></label>
      <label className="intake-field">Visit type<select value={visitType} onChange={e => setVisitType(e.target.value)}>{VISIT_TYPES.map(v => <option key={v} value={v}>{v.replaceAll("_", " ")}</option>)}</select></label>
      <label className="intake-field">Chief complaint<textarea rows={3} value={complaint} onChange={e => setComplaint(e.target.value)} placeholder="Shortness of breath and chest tightness…"/></label>
      <label className="intake-field">Initial care plan (optional)<textarea rows={2} value={plan} onChange={e => setPlan(e.target.value)} placeholder="Observation, oxygen, repeat imaging…"/></label>
      <div className="review-actions"><button className="portal-secondary" onClick={() => setShowIntake(false)}>Cancel</button><button className="portal-primary" disabled={creating} onClick={submitEncounter}>{creating ? "Creating…" : "Create encounter"}</button></div>
    </Dialog>}
  </PortalShell>;
}

function ReportDetailView({ id }: { id: number }) {
  const [detail, setDetail] = useState<SharedReportDetail | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    fetchSharedReport(id).then(d => { if (live) setDetail(d); }).catch(e => { if (live) setError(errorMessage(e, "This report could not be opened.")); });
    return () => { live = false; };
  }, [id]);
  if (error) return <p className="care-empty" role="alert">{error}</p>;
  if (!detail) return <p className="care-empty">Loading report…</p>;
  const r = detail.report_json;
  return <div className="report-body"><span className="page-eyebrow">{detail.patient_name} · {parseUtc(detail.created_at)?.toLocaleString("en") ?? "—"} · rules {detail.rule_version}</span><h3>{r.headline}</h3>
    <div className="report-urgency">{r.urgency === "urgent" ? "Needs attention today" : r.urgency === "soon" ? "Discuss soon" : "Routine"}</div>
    <ul>{(r.guidance ?? []).map((g, i) => <li key={i}>{g}</li>)}</ul>
    {r.vitalsSnapshot && <div className="report-vitals"><strong>Home measurements included:</strong><span>{Object.entries(r.vitalsSnapshot).map(([k, v]) => `${k.replaceAll("_", " ")} ${v}`).join(" · ")}</span></div>}
    {(r.education ?? []).length > 0 && <div className="report-education"><strong>Patient education shown:</strong><ul>{r.education.map((line, i) => <li key={i}>{line}</li>)}</ul></div>}
    {detail.input_json?.note && <p className="care-panel-lede">Patient note: {detail.input_json.note}</p>}
    <p className="care-panel-lede">{r.disclaimer}</p><a className="portal-primary" href={`/api/demo/doctor/me/patient-reports/${id}/report.pdf`} target="_blank" rel="noreferrer"><FileText size={14}/> Download PDF</a></div>;
}
