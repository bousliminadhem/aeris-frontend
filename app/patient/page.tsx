"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, Heart, MessagesSquare, ShieldCheck, Sparkles, Stethoscope } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { NotificationCenter } from "@/components/notification-center";
import { ProfileBanner } from "@/components/profile-setup";
import { PatientTimeline } from "@/components/patient-timeline";
import { BreathingOrb } from "@/components/breathing-orb";
import {
  fetchCareTeam,
  fetchPatientAppointments,
  errorMessage,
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
      setError(errorMessage(e, "Your workspace is unavailable"));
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
      <BreathingOrb className="patient-welcome-orb"/>
    </div>
    <div className="patient-action-row">
      <Link href="/patient/doctors"><Stethoscope size={18} /><strong>Find a doctor</strong><span>Explore specialties and precise visit times →</span></Link>
      <Link href="/patient/appointments"><CalendarDays size={18} /><strong>Appointments</strong><span>Track requests and changes →</span></Link>
      <Link href="/patient/records"><Heart size={18} /><strong>My records</strong><span>Visit explainers and prescriptions →</span></Link>
      <Link href="/patient/messages"><MessagesSquare size={18} /><strong>Message my doctor</strong><span>Ask, or share an answer to explain →</span></Link>
    </div>
    <ProfileBanner role="patient" />
    <NotificationCenter role="patient" />
    <div className="patient-main-grid">
      <div>
        <section className="patient-highlight">
          <span className="patient-highlight-icon"><ShieldCheck size={18} /></span>
          <div>
            <span className="page-eyebrow">CARE TEAM RELEASE</span>
            <h2>{summary ? "Your latest visit, explained" : "Your information stays private until reviewed"}</h2>
            <p>{summary ? summary.summary_text : "No visit summary has been shared yet. You can still browse doctors and manage appointments."}</p>
            <Link href={summary ? "/patient/records" : "/patient/appointments"}>{summary ? "Read my records" : "View appointments"} <ArrowUpRight size={17} /></Link>
          </div>
        </section>
        {upcoming && <article className="result-card next-visit">
          <div className="result-date"><span>NEXT</span><strong>✳</strong></div>
          <div className="result-body">
            <span className="result-status"><CalendarDays size={13} />{upcoming.status === "CONFIRMED" ? "Confirmed visit" : upcoming.status === "RESCHEDULE_PROPOSED" ? "New time proposed" : "Awaiting confirmation"}</span>
            <h3>{formatSlotDate(upcoming.starts_at_utc)}</h3>
            <p>{upcoming.doctor_name}{upcoming.reason ? ` · ${upcoming.reason}` : ""}</p>
          </div>
          <Link href="/patient/appointments" className="result-open" aria-label="Open my appointments"><ArrowUpRight size={20} /></Link>
        </article>}
        <section className="patient-section">
          <div className="patient-section-head">
            <div><span className="page-eyebrow">MY JOURNEY</span><h2>Your care timeline</h2></div>
            <span>{records ? `${records.summaries.length} visit${records.summaries.length === 1 ? "" : "s"} explained` : ""}</span>
          </div>
          <PatientTimeline/>
        </section>
        <section className="patient-section" id="assistant">
          <div className="patient-section-head"><div><span className="page-eyebrow">CLEAR EXPLANATIONS</span><h2>Your assistant</h2></div></div>
          <div className="patient-ask-card">
            <div className="patient-ask-icon"><Sparkles size={23} /></div>
            <div>
              <strong>Questions about shared information?</strong>
              <p>The assistant answers only from what your care team has released, and cites the source it used. It never gives doses or a diagnosis. Unsure about an answer? Send it to your doctor in one tap.</p>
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
            <div><strong>{member.display_name}</strong><small>{member.specialty ?? "Care team"}</small></div>
          </div>)}
          {careTeam.length > 0 && <Link className="portal-primary care-message" href="/patient/messages"><MessagesSquare size={15} /> Send a message</Link>}
          <div className="care-contact">Not for emergencies. Call your local emergency number if you feel unsafe.</div>
        </div>
        <div className="patient-safety"><ShieldCheck size={19} /><p>Educational summary only. A clinician makes medical decisions.</p></div>
      </aside>
    </div>
  </PortalShell>;
}
