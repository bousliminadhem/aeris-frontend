"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, Heart, Loader2, Phone, ShieldCheck, Sparkles, Stethoscope } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { NotificationCenter } from "@/components/notification-center";
import { ProfileBanner } from "@/components/profile-setup";
import {
  fetchCareTeam,
  fetchPatientAppointments,
  fetchPatientRecords,
  formatSlotDate,
  type CareTeamMember,
  type PatientAppointmentRow,
  type PatientRecords,
} from "@/lib/encounters-api";

export default function PatientPage() {
  const [records, setRecords] = useState<PatientRecords | null>(null);
  const [appointments, setAppointments] = useState<PatientAppointmentRow[]>([]);
  const [careTeam, setCareTeam] = useState<CareTeamMember[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [r, a, c] = await Promise.all([fetchPatientRecords(), fetchPatientAppointments(), fetchCareTeam()]);
      setRecords(r); setAppointments(a); setCareTeam(c);
      setMode("live"); setError("");
    } catch (e) {
      setMode("error");
      setError(e instanceof Error ? e.message : "Your workspace is unavailable");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const summary = records?.summaries[0];
  const upcoming = appointments
    .filter(item => ["REQUESTED", "CONFIRMED", "RESCHEDULE_PROPOSED"].includes(item.status))
    .sort((a, b) => a.starts_at_utc.localeCompare(b.starts_at_utc))[0];

  return <PortalShell portal="patient">
    <CareSyncStatus mode={mode} error={error} />
    <div className="patient-welcome">
      <div>
        <span className="page-eyebrow">YOUR SPACE · SYNTHETIC DEMO</span>
        <h1>Your care, clearly<span>.</span></h1>
        <p>A calm place to understand what your care team has shared and what comes next.</p>
      </div>
      <span className="patient-welcome-art" aria-hidden="true">✳</span>
    </div>
    <div className="patient-action-row">
      <Link href="/patient/doctors"><Stethoscope size={18} /><strong>Find a doctor</strong><span>Explore specialties and precise visit times →</span></Link>
      <Link href="/patient/appointments"><CalendarDays size={18} /><strong>Appointments</strong><span>Track requests and changes →</span></Link>
      <Link href="/patient/records"><Heart size={18} /><strong>My records</strong><span>View care team shared information →</span></Link>
    </div>
    <ProfileBanner role="patient" />
    <NotificationCenter role="patient" />
    <div className="patient-main-grid">
      <div>
        <section className="patient-highlight">
          <span className="patient-highlight-icon"><ShieldCheck size={18} /></span>
          <div>
            <span className="page-eyebrow">CARE TEAM RELEASE</span>
            <h2>{summary ? "Your visit summary is ready" : "Your information stays private until reviewed"}</h2>
            <p>{summary ? summary.summary_text : "No visit summary has been shared yet. You can still browse doctors and manage appointments."}</p>
            <Link href={summary ? "/patient/records" : "/patient/appointments"}>{summary ? "Read my records" : "View appointments"} <ArrowUpRight size={17} /></Link>
          </div>
        </section>
        <section className="patient-section">
          <div className="patient-section-head">
            <div><span className="page-eyebrow">MY JOURNEY</span><h2>Recent care</h2></div>
            <span>{records ? records.summaries.length : 0} released summaries</span>
          </div>
          {upcoming
            ? <article className="result-card">
              <div className="result-date"><span>NEXT</span><strong>✳</strong></div>
              <div className="result-body">
                <span className="result-status"><CalendarDays size={13} />{upcoming.status === "CONFIRMED" ? "Confirmed visit" : "Awaiting confirmation"}</span>
                <h3>{formatSlotDate(upcoming.starts_at_utc)}</h3>
                <p>{upcoming.doctor_name}{upcoming.reason ? ` · ${upcoming.reason}` : ""}</p>
              </div>
              <Link href="/patient/appointments" className="result-open" aria-label="Open my appointments"><ArrowUpRight size={20} /></Link>
            </article>
            : <article className="result-card">
              <div className="result-date"><span>CARE</span><strong>✳</strong></div>
              <div className="result-body">
                <span className="result-status"><ShieldCheck size={13} />{summary ? "Care-team summary available" : "Awaiting care-team release"}</span>
                <h3>Respiratory care workspace</h3>
                <p>{summary ? "A clinician reviewed and shared information for this synthetic encounter." : "Only reviewed information will appear in your records. No raw AI score is shown here."}</p>
              </div>
              <Link href="/patient/records" className="result-open" aria-label="Open my records"><ArrowUpRight size={20} /></Link>
            </article>}
          {mode === "loading" && <p className="care-empty"><Loader2 size={16} className="spin" /> Loading your care record…</p>}
        </section>
        <section className="patient-section" id="assistant">
          <div className="patient-section-head"><div><span className="page-eyebrow">CLEAR EXPLANATIONS</span><h2>Your assistant</h2></div></div>
          <div className="patient-ask-card">
            <div className="patient-ask-icon"><Sparkles size={23} /></div>
            <div>
              <strong>Questions about shared information?</strong>
              <p>The assistant answers only from what your care team has released, and cites the source it used. It never gives doses or a diagnosis.</p>
              <Link href="/patient/assistant" className="care-link">Ask your assistant →</Link>
            </div>
          </div>
        </section>
      </div>
      <aside className="patient-aside" id="care-team">
        <div className="care-card">
          <span className="page-eyebrow">HERE FOR YOU</span>
          <div className="care-icon"><Heart size={24} /></div>
          <h3>Your care team</h3>
          <p>Questions about your health deserve a human answer. Contact your care team for medical advice.</p>
          {careTeam.length === 0 && <div className="care-contact">No clinician is assigned yet.</div>}
          {careTeam.map(member => <div className="care-person" key={member.id}>
            <span>{member.display_name.split(" ").map(part => part[0]).slice(0, 2).join("")}</span>
            <div><strong>{member.display_name}</strong><small>{member.specialty ?? "Care team"} · synthetic demo</small></div>
          </div>)}
          <div className="care-contact"><Phone size={15} /> Contact details are not available in this demo</div>
        </div>
        <div className="patient-safety"><ShieldCheck size={19} /><p>Educational summary only. A clinician makes medical decisions.</p></div>
      </aside>
    </div>
  </PortalShell>;
}
