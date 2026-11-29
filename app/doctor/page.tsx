"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, ArrowUpRight, AudioLines, BrainCircuit, ChevronDown, FileText, Filter, HeartPulse, MessagesSquare, Plus, ScanLine, Search, Sparkles } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { NotificationCenter } from "@/components/notification-center";
import { ProfileBanner } from "@/components/profile-setup";
import { Dialog } from "@/components/dialog";
import { ClinicScene } from "@/components/clinic-scene";
import { WorklistPanel } from "@/components/worklist-panel";
import {
  ageFrom, createEncounter, errorMessage, fetchDigest, fetchDoctorAppointments, fetchDoctorSharedReports, fetchRoster, fetchSharedReport, parseUtc, relativeTime,
  refillLabel, ruleLevel, STATUS_LABEL, useDoctorEncounters, useDoctorRefillInbox,
  type DoctorAppointmentRow, type DoctorDigest, type EncounterRow, type RosterRow, type SharedReportDetail, type SharedReportRow, humanize} from "@/lib/encounters-api";

const FILTERS: { label: string; value: string }[] = [
  { label: "Active (not closed)", value: "ACTIVE" },
  { label: "All encounters", value: "ALL" },
  { label: "Review needed", value: "OPEN" },
  { label: "Review in progress", value: "REVIEWING" },
  { label: "Reviewed", value: "DECIDED" },
  { label: "Closed", value: "CLOSED" },
];
const VISIT_TYPES = ["EMERGENCY", "FOLLOW_UP", "CONSULTATION"];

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
  const [filter, setFilter] = useState("ACTIVE");
  const [showIntake, setShowIntake] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [patientId, setPatientId] = useState("");
  const [visitType, setVisitType] = useState("FOLLOW_UP");
  const [complaint, setComplaint] = useState("");
  const [plan, setPlan] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [appointments, setAppointments] = useState<DoctorAppointmentRow[] | null>(null);

  useEffect(() => {
    fetchDigest().then(setDigest).catch(() => setDigest(null));
    fetchDoctorSharedReports().then(setSharedReports).catch(() => setSharedReports(null));
    fetchDoctorAppointments().then(setAppointments).catch(() => setAppointments([]));
  }, [rows]);
  // The command palette's "Start a new encounter" lands here with ?new=1.
  useEffect(() => {
    // Read after the router has committed the new URL (a client navigation updates it after child effects run).
    const t = window.setTimeout(() => { if (new URLSearchParams(window.location.search).get("new") === "1") { window.history.replaceState(null, "", "/doctor"); void openIntake(); } }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const filtered = useMemo(() => rows.filter(r => (filter === "ALL" || (filter === "ACTIVE" ? r.status !== "CLOSED" : r.status === filter))
    && `${r.patient_name} ${r.chief_complaint}`.toLowerCase().includes(search.toLowerCase())), [rows, search, filter]);
  const counts = { total: rows.length, review: rows.filter(r => r.status === "OPEN" || r.status === "REVIEWING").length };

  async function openIntake(forPatient?: number, reason?: string) {
    setShowIntake(true);
    setCreateError("");
    if (forPatient) { setPatientId(String(forPatient)); if (reason) setComplaint(reason); }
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

  const needReview = digest ? digest.encountersOpen + digest.encountersReviewing : counts.review;
  const now = Date.now();
  const upcoming = (appointments ?? []).filter(a => (a.status === "CONFIRMED" || a.status === "REQUESTED" || a.status === "RESCHEDULE_PROPOSED") && (parseUtc(a.ends_at_utc)?.getTime() ?? 0) > now)
    .sort((a, b) => (parseUtc(a.starts_at_utc)?.getTime() ?? 0) - (parseUtc(b.starts_at_utc)?.getTime() ?? 0));
  const todayKey = new Date().toDateString();
  const today = upcoming.filter(a => parseUtc(a.starts_at_utc)?.toDateString() === todayKey && a.status === "CONFIRMED");
  const agenda = upcoming.slice(0, 6);
  const dayLabel = (d: Date) => d.toDateString() === todayKey ? "Today" : d.toDateString() === new Date(now + 864e5).toDateString() ? "Tomorrow" : d.toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" });
  const hour = new Date().getHours();
  const shift = hour < 7 || hour >= 19 ? "Night shift" : "Day shift";
  const openQueue = (value: string) => { setFilter(value); document.getElementById("patients")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const shown = showAll ? filtered : filtered.slice(0, 10);
  const waiting = [digest?.appointmentsRequested ? `${digest.appointmentsRequested} visit request${digest.appointmentsRequested === 1 ? "" : "s"}` : "", awaitingRefills ? `${awaitingRefills} refill${awaitingRefills === 1 ? "" : "s"}` : ""].filter(Boolean);

  return <PortalShell portal="doctor"><CareSyncStatus mode={mode} error={error}/><ProfileBanner role="doctor"/>
    <section className="pulse-hero" aria-labelledby="pulse-title">
      <div className="pulse-copy">
        <span className="pulse-eyebrow">{new Date().toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" })} · {shift}</span>
        <h1 id="pulse-title">Triage queue</h1>
        <p>{mode === "loading" && !digest ? "Loading your queue…" : <>{needReview ? `${needReview} encounter${needReview === 1 ? " needs" : "s need"} your review.` : "No encounter is waiting for review."}{waiting.length ? ` ${waiting.join(" and ")} ${waiting.length === 1 && waiting[0].startsWith("1 ") ? "is" : "are"} waiting.` : ""}</>}</p>
        <div className="pulse-actions">
          <button className="pulse-primary" onClick={() => void openIntake()}><Plus size={17}/> New encounter</button>
          <Link className="pulse-ghost" href="/doctor/messages"><MessagesSquare size={16}/> Messages</Link>
          <Link className="pulse-ghost" href="/doctor/ai"><BrainCircuit size={16}/> AI models</Link>
        </div>
        <div className="pulse-figures" role="list">
          <button role="listitem" onClick={() => openQueue("OPEN")}><strong>{needReview}</strong><span>Need review</span></button>
          <a role="listitem" href="#today"><strong>{appointments ? today.length : "—"}</strong><span>Visits today</span></a>
          <Link role="listitem" href="/doctor/appointments"><strong>{digest ? digest.appointmentsRequested : "—"}</strong><span>Requests</span></Link>
          <a role="listitem" href="#refills"><strong>{refillInbox.mode === "live" ? awaitingRefills : "—"}</strong><span>Refills</span></a>
        </div>
      </div>
      <div className="pulse-stage"><ClinicScene className="pulse-scene"/>
        <ul className="pulse-legend" aria-label="AI signals">
          <li className="on"><AudioLines size={14}/> Lung sounds · connected</li>
          <li className="on"><HeartPulse size={14}/> Cardiac risk · connected</li>
          <li className="on"><Activity size={14}/> Deterioration · connected</li>
          <li className="on"><ScanLine size={14}/> Imaging · connected</li>
          <li className="on"><FileText size={14}/> Notes · connected</li>
        </ul>
      </div>
    </section>

    <div className="dash-grid">
      <section className="today-panel" id="today" aria-labelledby="today-title">
        <div className="dash-head"><div><h2 id="today-title">Coming up</h2><p>{appointments === null ? "Loading your schedule…" : today.length ? `${today.length} confirmed visit${today.length === 1 ? "" : "s"} today` : "No confirmed visits left today"}</p></div><Link href="/doctor/appointments" className="dash-link">Schedule <ArrowRight size={14}/></Link></div>
        {appointments === null && <div className="worklist-skeleton" aria-hidden><span className="skeleton"/><span className="skeleton"/><span className="skeleton"/></div>}
        {appointments && agenda.length === 0 && <div className="care-empty">Nothing booked. Open slots are on your availability page.</div>}
        <ol className="agenda">{agenda.map(a => { const st = parseUtc(a.starts_at_utc); return <li key={a.id} className={a.status !== "CONFIRMED" ? "agenda-pending" : undefined}>
          <time><b>{st ? st.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" }) : "—"}</b><span>{st ? dayLabel(st) : ""}</span></time>
          <div className="agenda-who"><strong>{a.patient_name}</strong><small>{a.reason || "No reason given"}{a.status !== "CONFIRMED" ? ` · ${a.status === "REQUESTED" ? "awaiting your confirmation" : "new time proposed"}` : ""}</small></div>
          <div className="agenda-actions">
            <Link className="agenda-btn" href={`/doctor/patients/${a.patient_id}`}>Chart</Link>
            {a.status === "CONFIRMED" ? <button className="agenda-btn agenda-go" onClick={() => void openIntake(a.patient_id, a.reason ?? "")}>Start visit</button> : <Link className="agenda-btn agenda-go" href="/doctor/appointments">Decide</Link>}
          </div>
        </li>; })}</ol>
      </section>
      <WorklistPanel limit={6}/>
    </div>

    <section className="queue-panel" id="patients">
      <div className="queue-panel-head"><div><h2>Assigned encounters</h2><p>Ranked by your review. A fused AI score arrives only with validated models.</p></div><span className="queue-updated"><span/> {mode === "live" ? "Connected" : "Status unavailable"}</span></div>
      <div className="queue-tools">
        <label className="queue-search"><Search size={18}/><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search patients or complaints" aria-label="Search encounters"/></label>
        <label className="queue-filter"><Filter size={16}/><select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter encounters">{FILTERS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}</select><ChevronDown size={15}/></label>
      </div>
      <div className="queue-table-wrap"><table className="queue-table">
        <thead><tr><th>Patient / encounter</th><th>Rule priority</th><th>Latest SpO₂</th><th>Last update</th><th>Status</th><th><span className="sr-only">Open</span></th></tr></thead>
        <tbody>{mode === "loading" && rows.length === 0 && [0, 1, 2].map(i => <tr key={i} className="row-skeleton" aria-hidden><td colSpan={6}><span className="skeleton"/></td></tr>)}
          {shown.map(r => <tr key={r.id}>
            <td><Link href={`/doctor/encounter/${r.id}`} className="patient-cell"><span className="patient-avatar">{r.patient_name.split(" ").map(x => x[0]).slice(0, 2).join("")}</span><span><strong>{r.patient_name} <small>· {ageFrom(r.birth_date)}</small></strong><small>{humanize(r.visit_type)} · {r.chief_complaint}</small></span></Link></td>
            <td><PriorityTag row={r}/>{r.vitals_count === 0 && <small className="partial-label">Partial: no vitals recorded</small>}</td>
            <td className="numeric-cell">{r.latest_spo2 != null ? `${r.latest_spo2}%` : "—"}</td>
            <td className="muted-cell">{relativeTime(r.last_event_at ?? r.occurred_at)}</td>
            <td><span className={`status-tag ${r.status === "DECIDED" || r.status === "CLOSED" ? "status-reviewed" : ""}`}>{STATUS_LABEL[r.status] ?? r.status}</span></td>
            <td><Link href={`/doctor/encounter/${r.id}`} aria-label={`Open ${r.patient_name}`} className="table-arrow"><ArrowUpRight size={18}/></Link></td>
          </tr>)}</tbody>
      </table>
        {mode !== "loading" && filtered.length === 0 && <div className="queue-empty">{mode === "live" ? (rows.length ? "No encounters match this search. Try another name or filter." : "No assigned encounters yet. Open one from your roster.") : "Encounter data is unavailable right now."}</div>}
      </div>
      <div className="queue-foot"><span className="queue-foot-count">Showing {shown.length} of {filtered.length}{filtered.length !== rows.length ? ` (${rows.length} assigned)` : ""}</span>{filtered.length > 10 && <button type="button" className="queue-more" onClick={() => setShowAll(v => !v)}>{showAll ? "Show fewer" : `Show all ${filtered.length}`}</button>}<span>Priority is a transparent SpO₂ rule, not an AI score</span></div>
    </section>

    <div className="dash-grid dash-even">
    <section className="care-panel" id="reports">
      <div className="care-panel-header"><div><Sparkles size={19}/><span>Patient-shared health reports</span></div><span>{sharedReports ? `${sharedReports.length} shared` : "Unavailable"}</span></div>
      <div className="rule-list">
        {(sharedReports ?? []).slice(0, 5).map(r => <div className="rule-row" key={r.id}><div><strong>{r.patient_name}</strong><small>{r.headline} · {relativeTime(r.created_at)}</small></div><div className="clinical-actions"><span className={`care-status ${r.urgency === "routine" ? "confirmed" : ""}`}>{r.urgency}</span><button className="portal-secondary" onClick={() => setOpenReport(r.id)}>View</button></div></div>)}
        {sharedReports?.length === 0 && <div className="care-empty">No patient-shared reports yet. Patients can send educational reports from their Symptom guide.</div>}
        {sharedReports === null && <div className="care-empty">Shared reports could not be loaded.</div>}
      </div>
    </section>

    <section className="care-panel" id="refills">
      <div className="care-panel-header"><div><HeartPulse size={19}/><span>Refill requests</span></div><span>{awaitingRefills} awaiting decision</span></div>
      {refillError && <p className="auth-error" role="alert">{refillError}</p>}
      <div className="rule-list">
        {[...refillInbox.rows].sort((a, b) => ((a.status === "REQUESTED" ? 0 : a.status === "APPROVED" ? 1 : 2) - (b.status === "REQUESTED" ? 0 : b.status === "APPROVED" ? 1 : 2)) || b.created_at.localeCompare(a.created_at)).slice(0, 6).map(r => <div className="rule-row" key={r.id}>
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

    </div>
    <NotificationCenter role="doctor"/>

    {openReport != null && <Dialog label="Shared health report" variant="drawer" className="chat-drawer" onClose={() => setOpenReport(null)}>
      <div className="drawer-head"><div><span className="page-eyebrow">Patient-shared · educational</span><h2><Sparkles size={22}/> Health report</h2></div><button onClick={() => setOpenReport(null)} aria-label="Close report">×</button></div>
      <div className="report-drawer"><p className="care-panel-lede">Generated by the patient from their Symptom guide (rule-based, educational, not a diagnosis). Review alongside the clinical record.</p><ReportDetailView id={openReport}/></div>
    </Dialog>}

    {showIntake && <Dialog label="New encounter intake" className="intake-modal" onClose={() => setShowIntake(false)}>
      <span className="page-eyebrow">Encounter intake</span><h2>Open a new encounter.</h2>
      <p>Creates a record for a patient assigned to you. Evidence can be attached afterwards; the review timeline starts immediately.</p>
      {createError && <p className="auth-error" role="alert">{createError}</p>}
      <label className="intake-field">Patient<select value={patientId} onChange={e => setPatientId(e.target.value)} data-autofocus><option value="">Select a patient…</option>{roster.map(p => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select></label>
      <label className="intake-field">Visit type<select value={visitType} onChange={e => setVisitType(e.target.value)}>{VISIT_TYPES.map(v => <option key={v} value={v}>{v.charAt(0) + v.slice(1).toLowerCase().replaceAll("_", "-")}</option>)}</select></label>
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
    {r.vitalsSnapshot && <div className="report-vitals"><strong>Home measurements included:</strong><span>{Object.entries(r.vitalsSnapshot).map(([k, v]) => `${humanize(k)} ${v}`).join(" · ")}</span></div>}
    {(r.education ?? []).length > 0 && <div className="report-education"><strong>Patient education shown:</strong><ul>{r.education.map((line, i) => <li key={i}>{line}</li>)}</ul></div>}
    {detail.input_json?.note && <p className="care-panel-lede">Patient note: {detail.input_json.note}</p>}
    <p className="care-panel-lede">{r.disclaimer}</p><a className="portal-primary" href={`/api/demo/doctor/me/patient-reports/${id}/report.pdf`} target="_blank" rel="noreferrer"><FileText size={14}/> Download PDF</a></div>;
}
