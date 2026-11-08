"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, CalendarPlus, Clock3, Loader2 } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import {
  APPOINTMENT_STATUS_LABEL,
  appointmentStatusClass,
  fetchDoctorDetails,
  fetchPatientAppointments,
  formatSlotDate, slotMeta,
  patientAppointmentDecision,
  type DetailSlot,
  type PatientAppointmentRow,
} from "@/lib/encounters-api";

/** Saves a confirmed visit as an .ics file the patient's own calendar app can import. */
function downloadIcs(row: { id: number; doctor_name: string; starts_at_utc: string; ends_at_utc: string; reason: string | null }) {
  const stamp = (iso: string) => new Date(iso.endsWith("Z") ? iso : `${iso}Z`).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  // RFC 5545 text escaping: backslash, semicolon and comma get a backslash; newlines become \n.
  const esc = (t: string) => t.replace(/[\\;,]/g, m => "\\" + m).replace(/\r?\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Aeris//Visits//EN", "BEGIN:VEVENT", `UID:aeris-appointment-${row.id}@aeris.test`, `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(row.starts_at_utc)}`, `DTEND:${stamp(row.ends_at_utc)}`, `SUMMARY:${esc(`Visit with ${row.doctor_name}`)}`, `DESCRIPTION:${esc(row.reason ?? "Aeris visit")}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a"); a.href = url; a.download = `aeris-visit-${row.id}.ics`; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}


export default function PatientAppointmentsPage() {
  const [rows, setRows] = useState<PatientAppointmentRow[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState("");
  const [proposalFor, setProposalFor] = useState<number | null>(null);
  const [options, setOptions] = useState<DetailSlot[]>([]);
  const [proposalSlot, setProposalSlot] = useState<number | "">("");
  const [optionsLoading, setOptionsLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await fetchPatientAppointments());
      setMode("live");
      setError("");
    } catch (e) {
      setMode("error");
      setError(e instanceof Error ? e.message : "Appointments unavailable");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const sorted = useMemo(() => [...rows].sort((a, b) => {
    // Upcoming first (soonest at the top), then past visits, most recent first.
    const now = new Date().toISOString().slice(0, 19);
    const fa = a.ends_at_utc.slice(0, 19) >= now, fb = b.ends_at_utc.slice(0, 19) >= now;
    if (fa !== fb) return fa ? -1 : 1;
    return fa ? a.ends_at_utc.localeCompare(b.ends_at_utc) : b.ends_at_utc.localeCompare(a.ends_at_utc);
  }), [rows]);
  const [showAll, setShowAll] = useState(false);

  async function decide(id: number, action: "CANCEL" | "ACCEPT_PROPOSAL" | "REJECT_PROPOSAL") {
    setBusyId(id); setActionError("");
    try { await patientAppointmentDecision(id, action); await load(); }
    catch (e) { setActionError(e instanceof Error ? e.message : "Action failed"); }
    finally { setBusyId(null); }
  }

  async function openProposal(row: PatientAppointmentRow) {
    setProposalFor(row.id); setProposalSlot(""); setOptionsLoading(true); setActionError("");
    try {
      const details = await fetchDoctorDetails(row.doctor_id);
      setOptions(details.slots);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not load available times");
      setOptions([]);
    } finally { setOptionsLoading(false); }
  }

  async function sendProposal(id: number) {
    if (!proposalSlot) return;
    setBusyId(id); setActionError("");
    try {
      await patientAppointmentDecision(id, "PROPOSE", { proposedSlotId: Number(proposalSlot) });
      setProposalFor(null); setProposalSlot(""); await load();
    } catch (e) { setActionError(e instanceof Error ? e.message : "Proposal failed"); }
    finally { setBusyId(null); }
  }

  return <PortalShell portal="patient">
    <CareSyncStatus mode={mode} error={error} />
    <div className="page-heading">
      <div>
        <span className="page-eyebrow">Your care calendar</span>
        <h1>Appointments</h1>
        <p>Track requests, confirmed visits and changes in one place.</p>
      </div>
      <Link href="/patient/doctors" className="portal-primary">Find a doctor <ArrowRight size={16} /></Link>
    </div>
    {actionError && <p className="auth-error" role="alert">{actionError}</p>}
    <div className="care-list">
      {sorted.slice(0, showAll ? undefined : 12).map(row => <article className="appointment-card" key={row.id}>
        <div className="appointment-date">
          <CalendarDays size={20} />
          <strong>{formatSlotDate(row.starts_at_utc)}</strong>
          <span>{slotMeta(row.starts_at_utc, row.ends_at_utc)}</span>
        </div>
        <div className="appointment-main">
          <span className={appointmentStatusClass(row.status)}>{APPOINTMENT_STATUS_LABEL[row.status] ?? row.status}</span>
          <h2>{row.doctor_name}</h2>
          <p>{row.reason ?? "No reason provided"}</p>
          {row.proposed_at_utc && <p className="care-callout">Proposed new time: <strong>{formatSlotDate(row.proposed_at_utc)}</strong></p>}
          {row.clinician_note && <p className="care-callout">Doctor note: {row.clinician_note}</p>}
        </div>
        <div className="appointment-actions">
          {row.status === "RESCHEDULE_PROPOSED" && <>
            <button className="portal-primary" disabled={busyId === row.id} onClick={() => decide(row.id, "ACCEPT_PROPOSAL")}>Accept new time</button>
            <button className="portal-secondary" disabled={busyId === row.id} onClick={() => decide(row.id, "REJECT_PROPOSAL")}>Decline</button>
          </>}
          {(row.status === "REQUESTED" || row.status === "CONFIRMED") && <>
            {row.status === "CONFIRMED" && <button className="portal-secondary" onClick={() => downloadIcs(row)}><CalendarPlus size={14}/> Add to calendar</button>}
            <button className="portal-secondary" disabled={busyId === row.id} onClick={() => openProposal(row)}>Request new time</button>
            <button className="text-danger" disabled={busyId === row.id} onClick={() => decide(row.id, "CANCEL")}>Cancel</button>
          </>}
        </div>
        {proposalFor === row.id && <div className="reschedule-row">
          <label>Choose a new time
            <select value={proposalSlot} onChange={e => setProposalSlot(e.target.value ? Number(e.target.value) : "")} disabled={optionsLoading}>
              <option value="">{optionsLoading ? "Loading…" : "Select time"}</option>
              {options.map(slot => <option key={slot.id} value={slot.id}>{formatSlotDate(slot.starts_at_utc)}</option>)}
            </select>
          </label>
          <button className="portal-primary" disabled={!proposalSlot || busyId === row.id} onClick={() => sendProposal(row.id)}>
            {busyId === row.id ? <Loader2 size={15} className="spin" /> : null} Send request
          </button>
        </div>}
      </article>)}
      {sorted.length > 12 && <button type="button" className="queue-more list-more" onClick={() => setShowAll(v => !v)}>{showAll ? "Show fewer" : `Show all ${sorted.length} appointments`}</button>}
      {mode === "loading" && <div className="care-empty"><Loader2 size={18} className="spin" /> Loading appointments…</div>}
      {mode === "live" && sorted.length === 0 && <div className="care-empty"><Clock3 size={24} /> No appointments yet. Explore available doctors to request a visit.</div>}
    </div>
    <p className="care-footnote">Synthetic appointments are stored in the local MySQL demo. No real clinician is contacted.</p>
  </PortalShell>;
}
