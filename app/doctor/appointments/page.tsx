"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, Clock3, Loader2, X } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import {
  APPOINTMENT_STATUS_LABEL,
  appointmentStatusClass,
  doctorAppointmentDecision,
  fetchDoctorAppointments,
  fetchDoctorSlots,
  formatSlotDate, slotMeta,
  type DoctorAppointmentRow,
  type DoctorSlotRow,
} from "@/lib/encounters-api";

const FILTERS = ["All", "REQUESTED", "CONFIRMED", "RESCHEDULE_PROPOSED", "COMPLETED", "CANCELED", "DECLINED"] as const;

/** Upcoming visits first, soonest at the top; then past visits, most recent first. */
function byUpcomingThenRecent(a: { ends_at_utc: string }, b: { ends_at_utc: string }) {
  const now = new Date().toISOString().slice(0, 19);
  const fa = a.ends_at_utc.slice(0, 19) >= now, fb = b.ends_at_utc.slice(0, 19) >= now;
  if (fa !== fb) return fa ? -1 : 1;
  return fa ? a.ends_at_utc.localeCompare(b.ends_at_utc) : b.ends_at_utc.localeCompare(a.ends_at_utc);
}

export default function DoctorAppointmentsPage() {
  const [rows, setRows] = useState<DoctorAppointmentRow[]>([]);
  const [slots, setSlots] = useState<DoctorSlotRow[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState("");
  const [proposalFor, setProposalFor] = useState<number | null>(null);
  const [proposalSlot, setProposalSlot] = useState<number | "">("");
  const [proposalNote, setProposalNote] = useState("");

  const load = useCallback(async () => {
    try {
      const [appointments, openSlots] = await Promise.all([fetchDoctorAppointments(), fetchDoctorSlots()]);
      setRows(appointments);
      setSlots(openSlots.filter(slot => slot.state === "OPEN"));
      setMode("live");
      setError("");
    } catch (e) {
      setMode("error");
      setError(e instanceof Error ? e.message : "Appointments unavailable");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() =>
    rows
      .filter(row => filter === "All" || row.status === filter)
      .sort(byUpcomingThenRecent),
    [rows, filter]);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? visible : visible.slice(0, 20);

  const pending = rows.filter(row => row.status === "REQUESTED" || row.status === "RESCHEDULE_PROPOSED").length;

  async function decide(id: number, action: "CONFIRM" | "DECLINE" | "COMPLETE", note?: string) {
    setBusyId(id); setActionError("");
    try { await doctorAppointmentDecision(id, action, { note }); await load(); }
    catch (e) { setActionError(e instanceof Error ? e.message : "Decision failed"); }
    finally { setBusyId(null); }
  }

  async function sendProposal(id: number) {
    if (!proposalSlot) return;
    setBusyId(id); setActionError("");
    try {
      await doctorAppointmentDecision(id, "PROPOSE", { proposedSlotId: Number(proposalSlot), note: proposalNote.trim() || undefined });
      setProposalFor(null); setProposalSlot(""); setProposalNote("");
      await load();
    } catch (e) { setActionError(e instanceof Error ? e.message : "Proposal failed"); }
    finally { setBusyId(null); }
  }

  return <PortalShell portal="doctor">
    <CareSyncStatus mode={mode} error={error} />
    <div className="page-heading">
      <div>
        <span className="page-eyebrow">Care coordination · live</span>
        <h1>Appointments</h1>
        <p>Review requests, confirm visits and propose new times. Every decision is audited.</p>
      </div>
    </div>
    <div className="care-stat-row">
      <div><Clock3 size={19} /><strong>{pending}</strong><span>Awaiting your decision</span></div>
      <div><CalendarDays size={19} /><strong>{rows.length}</strong><span>Appointments on record</span></div>
    </div>
    <div className="care-filter-row">
      {FILTERS.map(item => <button key={item} className={filter === item ? "selected" : ""} onClick={() => setFilter(item)}>
        {item === "All" ? "All" : APPOINTMENT_STATUS_LABEL[item]}
      </button>)}
    </div>
    {actionError && <p className="auth-error" role="alert">{actionError}</p>}
    <div className="care-list">
      {shown.map(row => <article className="appointment-card" key={row.id}>
        <div className="appointment-date">
          <CalendarDays size={20} />
          <strong>{formatSlotDate(row.starts_at_utc)}</strong>
          <span>{slotMeta(row.starts_at_utc, row.ends_at_utc)}</span>
        </div>
        <div className="appointment-main">
          <span className={appointmentStatusClass(row.status)}>{APPOINTMENT_STATUS_LABEL[row.status] ?? row.status}</span>
          <h2>{row.patient_name}</h2>
          <p>{row.reason ?? "No reason provided"}</p>
          {row.proposed_at_utc && <p className="care-callout">Proposed time: <strong>{formatSlotDate(row.proposed_at_utc)}</strong></p>}
          {row.clinician_note && <p className="care-callout">Note: {row.clinician_note}</p>}
        </div>
        <div className="appointment-actions">
          {row.status === "REQUESTED" && <>
            <button className="portal-primary" disabled={busyId === row.id} onClick={() => decide(row.id, "CONFIRM")}><Check size={15} /> Confirm</button>
            <button className="portal-secondary" disabled={busyId === row.id} onClick={() => decide(row.id, "DECLINE", "Declined by clinician")}><X size={15} /> Decline</button>
          </>}
          {row.status === "RESCHEDULE_PROPOSED" && <button className="portal-secondary" disabled={busyId === row.id} onClick={() => { setProposalFor(row.id); setProposalSlot(""); }}>Propose another time</button>}
          {row.status === "CONFIRMED" && <>
            <button className="portal-secondary" disabled={busyId === row.id} onClick={() => { setProposalFor(row.id); setProposalSlot(""); }}>Propose new time</button>
            <button className="portal-secondary" disabled={busyId === row.id} onClick={() => decide(row.id, "COMPLETE")}>Complete visit</button>
          </>}
        </div>
        {proposalFor === row.id && <div className="reschedule-row">
          <label>Alternative slot
            <select value={proposalSlot} onChange={e => setProposalSlot(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Select an open slot</option>
              {slots.map(slot => <option key={slot.id} value={slot.id}>{formatSlotDate(slot.starts_at_utc)}</option>)}
            </select>
          </label>
          <label>Message to patient
            <input value={proposalNote} onChange={e => setProposalNote(e.target.value)} placeholder="Optional note" maxLength={300} />
          </label>
          <button className="portal-primary" disabled={!proposalSlot || busyId === row.id} onClick={() => sendProposal(row.id)}>
            {busyId === row.id ? <Loader2 size={15} className="spin" /> : null} Send proposal
          </button>
        </div>}
      </article>)}
      {visible.length > 20 && <button type="button" className="queue-more list-more" onClick={() => setShowAll(v => !v)}>{showAll ? "Show fewer" : `Show all ${visible.length} appointments`}</button>}
      {mode === "loading" && <div className="care-empty"><Loader2 size={18} className="spin" /> Loading appointments…</div>}
      {mode === "live" && visible.length === 0 && <div className="care-empty">No appointments match this filter.</div>}
    </div>
    <p className="care-footnote">Synthetic appointment decisions are stored and audited in MySQL.</p>
  </PortalShell>;
}
