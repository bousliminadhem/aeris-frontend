"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, ArrowUpRight, Bell, CalendarDays, CalendarPlus, FileHeart, LayoutGrid, MapPin, MessagesSquare, Pill, Route, Search, ShieldCheck, Sparkles, Users, type LucideIcon } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { NotificationCenter } from "@/components/notification-center";
import { ProfileBanner } from "@/components/profile-setup";
import { PatientTimeline } from "@/components/patient-timeline";
import { ClinicScene } from "@/components/clinic-scene";
import { MyStayCard } from "@/components/my-stay";
import {
  fetchCareTeam,
  fetchPatientAppointments,
  errorMessage,
  fetchPatientRecords,
  formatSlotDate,
  parseUtc,
  relativeTime,
  useNotifications,
  usePatientRefills,
  usePatientVitals,
  type CareTeamMember,
  type PatientAppointmentRow,
  type PatientRecords,
} from "@/lib/encounters-api";

type Tab = "overview" | "team" | "timeline";
const TABS: { key: Tab; label: string; icon: LucideIcon }[] = [
  { key: "overview", label: "Overview", icon: LayoutGrid },
  { key: "team", label: "Care team", icon: Users },
  { key: "timeline", label: "Timeline", icon: Route },
];
const TEAM_PAGE = 6;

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
    .filter(item => ["REQUESTED", "CONFIRMED", "RESCHEDULE_PROPOSED"].includes(item.status) && (parseUtc(item.ends_at_utc)?.getTime() ?? 0) > Date.now())
    .sort((a, b) => a.starts_at_utc.localeCompare(b.starts_at_utc))[0];

  const [tab, setTab] = useState<Tab>("overview");
  const [teamQuery, setTeamQuery] = useState("");
  const [specialty, setSpecialty] = useState("ALL");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const fromHash = window.location.hash.replace("#", "") as Tab;
    if (TABS.some(t => t.key === fromHash)) setTab(fromHash);
  }, []);

  const go = (next: Tab) => {
    setTab(next);
    history.replaceState(null, "", `#${next}`);
    document.getElementById("patient-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const specialties = useMemo(() => [...new Set(careTeam.map(m => m.specialty ?? "Care team"))].sort(), [careTeam]);
  const filteredTeam = useMemo(() => {
    const q = teamQuery.trim().toLowerCase();
    return careTeam.filter(m => (specialty === "ALL" || (m.specialty ?? "Care team") === specialty)
      && (!q || `${m.display_name} ${m.specialty ?? ""} ${m.location_label ?? ""}`.toLowerCase().includes(q)));
  }, [careTeam, teamQuery, specialty]);
  const visibleTeam = showAll ? filteredTeam : filteredTeam.slice(0, TEAM_PAGE);
  const visits = records?.summaries.length ?? 0;
  const refills = usePatientRefills();
  const vitals = usePatientVitals();
  const notes = useNotifications("patient");

  // Next steps: what this patient can usefully do now, worked out from their own records, one tap each.
  type Step = { key: string; icon: LucideIcon; title: string; detail: string; href: string; cta: string; tone?: "act" | "info" };
  const steps: Step[] = [];
  if (upcoming?.status === "RESCHEDULE_PROPOSED") steps.push({ key: "resched", icon: CalendarDays, title: "Your doctor proposed a new time", detail: `${upcoming.doctor_name} · ${formatSlotDate(upcoming.proposed_at_utc ?? upcoming.starts_at_utc)}`, href: "/patient/appointments", cta: "Review time", tone: "act" });
  else if (upcoming?.status === "CONFIRMED") steps.push({ key: "visit", icon: CalendarDays, title: `Visit ${formatSlotDate(upcoming.starts_at_utc)}`, detail: `${upcoming.doctor_name}${upcoming.reason ? ` · ${upcoming.reason}` : ""}. Log a reading beforehand so it is in front of them.`, href: "/patient/appointments", cta: "Details" });
  else if (upcoming?.status === "REQUESTED") steps.push({ key: "req", icon: CalendarDays, title: "Visit request sent", detail: `${upcoming.doctor_name} will confirm ${formatSlotDate(upcoming.starts_at_utc)}`, href: "/patient/appointments", cta: "Track" });
  else if (mode === "live") steps.push({ key: "book", icon: CalendarPlus, title: "No visit booked", detail: "Find a doctor and pick an exact time", href: "/patient/doctors", cta: "Book a visit", tone: "act" });
  const ready = refills.rows.filter(r => r.status === "APPROVED");
  const pending = refills.rows.filter(r => r.status === "REQUESTED");
  if (ready.length) steps.push({ key: "refill-ok", icon: Pill, title: `${ready.length} refill${ready.length === 1 ? "" : "s"} approved`, detail: ready.map(r => r.medication_name).slice(0, 2).join(", "), href: "/patient/records#refills", cta: "View" });
  else if (pending.length) steps.push({ key: "refill-wait", icon: Pill, title: `${pending.length} refill request${pending.length === 1 ? "" : "s"} with your doctor`, detail: pending.map(r => r.medication_name).slice(0, 2).join(", "), href: "/patient/records#refills", cta: "Track" });
  else if (records?.prescriptions.length) steps.push({ key: "refill", icon: Pill, title: "Running low on a medicine?", detail: `${records.prescriptions.length} prescription${records.prescriptions.length === 1 ? "" : "s"} on file`, href: "/patient/records#refills", cta: "Request refill" });
  const lastReading = vitals.rows.map(v => parseUtc(v.recorded_at)?.getTime() ?? 0).sort((a, b) => b - a)[0];
  if (vitals.mode === "live") steps.push({ key: "log", icon: Activity, title: lastReading ? `Last home reading ${relativeTime(new Date(lastReading).toISOString())}` : "No home readings yet", detail: "Blood pressure, SpO₂, heart rate or weight", href: "/patient/vitals", cta: "Log a reading", tone: lastReading && Date.now() - lastReading < 864e5 * 2 ? "info" : "act" });
  if (notes.unreadCount) steps.push({ key: "notes", icon: Bell, title: `${notes.unreadCount} unread update${notes.unreadCount === 1 ? "" : "s"}`, detail: notes.items.find(n => n.unread)?.title ?? "From your care team", href: "#updates", cta: "Read" });
  if (summary) steps.push({ key: "summary", icon: FileHeart, title: "Your latest visit, explained", detail: `${summary.clinician} · shared ${relativeTime(summary.released_at)}`, href: "/patient/records", cta: "Read" });

  return <PortalShell portal="patient">
    <CareSyncStatus mode={mode} error={error} />
    <div className="patient-welcome">
      <div>
        <span className="page-eyebrow">{new Date().toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" })}</span>
        <h1>Your care, clearly<span>.</span></h1>
        <p>What your care team has shared, and what comes next, in one place.</p>
        <div className="patient-glance">
          <button onClick={() => go("overview")}><CalendarDays size={16}/><span><small>Next visit</small><strong>{upcoming ? formatSlotDate(upcoming.starts_at_utc) : "None booked"}</strong></span></button>
          <button onClick={() => go("timeline")}><FileHeart size={16}/><span><small>Visits explained</small><strong>{records ? visits : "…"}</strong></span></button>
          <button onClick={() => go("team")}><Users size={16}/><span><small>Care team</small><strong>{mode === "loading" ? "…" : careTeam.length}</strong></span></button>
        </div>
      </div>
      <div className="patient-welcome-scene"><ClinicScene focus="lungs" signals={false} tone="light"/></div>
    </div>
    <MyStayCard />
    <section className="next-steps" aria-labelledby="next-title">
      <div className="dash-head"><div><h2 id="next-title">Next steps</h2><p>Worked out from your own records. One tap each.</p></div>
        <div className="quick-chips" aria-label="Quick actions">
          <Link href="/patient/doctors"><CalendarPlus size={15}/> Book</Link>
          <Link href="/patient/messages"><MessagesSquare size={15}/> Message</Link>
          <Link href="/patient/vitals"><Activity size={15}/> Log reading</Link>
          <Link href="/patient/assistant"><Sparkles size={15}/> Ask</Link>
        </div></div>
      {mode === "loading" && <div className="worklist-skeleton" aria-hidden><span className="skeleton"/><span className="skeleton"/><span className="skeleton"/></div>}
      <ol className="steps-list">{steps.map(({ key, icon: Icon, title, detail, href, cta, tone }) => <li key={key} className={tone === "act" ? "step-act" : undefined}>
        <span className="step-icon"><Icon size={17}/></span>
        <div className="step-copy"><strong>{title}</strong><small>{detail}</small></div>
        <Link href={href} className="step-cta">{cta} <ArrowRight size={14}/></Link>
      </li>)}</ol>
    </section>
    <ProfileBanner role="patient" />

    <div className="patient-tabs" id="patient-tabs" role="tablist" aria-label="Home sections">
      {TABS.map(({ key, label, icon: Icon }) => <button key={key} role="tab" id={`tab-${key}`} aria-selected={tab === key} aria-controls={`panel-${key}`} className={tab === key ? "active" : ""} onClick={() => go(key)}>
        <Icon size={15}/>{label}{key === "team" && careTeam.length > 0 && <em>{careTeam.length}</em>}{key === "timeline" && visits > 0 && <em>{visits}</em>}
      </button>)}
    </div>

    {tab === "overview" && <div className="patient-panel" role="tabpanel" id="panel-overview" aria-labelledby="tab-overview">
      <div className="patient-overview-grid">
        <section className="patient-highlight">
          <span className="patient-highlight-icon"><ShieldCheck size={18} /></span>
          <div>
            <span className="page-eyebrow">Care team release</span>
            <h2>{summary ? "Your latest visit, explained" : "Your information stays private until reviewed"}</h2>
            <p>{summary ? summary.summary_text : "No visit summary has been shared yet. You can still browse doctors and manage appointments."}</p>
            <Link href={summary ? "/patient/records" : "/patient/appointments"}>{summary ? "Read my records" : "View appointments"} <ArrowUpRight size={17} /></Link>
          </div>
        </section>
        <div className="patient-overview-side">
          {upcoming
            ? <article className="result-card next-visit">
                <div className="result-date"><span>NEXT</span><strong>✳</strong></div>
                <div className="result-body">
                  <span className="result-status"><CalendarDays size={13} />{upcoming.status === "CONFIRMED" ? "Confirmed visit" : upcoming.status === "RESCHEDULE_PROPOSED" ? "New time proposed" : "Awaiting confirmation"}</span>
                  <h3>{formatSlotDate(upcoming.starts_at_utc)}</h3>
                  <p>{upcoming.doctor_name}{upcoming.reason ? ` · ${upcoming.reason}` : ""}</p>
                </div>
                <Link href="/patient/appointments" className="result-open" aria-label="Open my appointments"><ArrowUpRight size={20} /></Link>
              </article>
            : <Link href="/patient/doctors" className="patient-empty-cta"><CalendarDays size={18}/><span><strong>No visit booked</strong><small>Find a doctor and pick a time →</small></span></Link>}
          <div className="patient-ask-card">
            <div className="patient-ask-icon"><Sparkles size={21} /></div>
            <div>
              <strong>Questions about what was shared?</strong>
              <p>The assistant answers only from what your care team released, cites its source, and never gives doses or a diagnosis.</p>
              <Link href="/patient/assistant" className="care-link">Ask your assistant →</Link>
            </div>
          </div>
        </div>
      </div>
    </div>}

    {tab === "team" && <div className="patient-panel" role="tabpanel" id="panel-team" aria-labelledby="tab-team">
      <div className="team-head">
        <div><span className="page-eyebrow">Here for you</span><h2>Your care team</h2>
          <p>Questions about your health deserve a human answer. Message anyone assigned to you, or open their profile to book a visit.</p></div>
        <Link className="portal-primary" href="/patient/messages?to=0"><MessagesSquare size={15}/> New message</Link>
      </div>
      {careTeam.length > TEAM_PAGE && <div className="team-tools">
        <label className="care-searchbar"><Search size={15}/><input value={teamQuery} onChange={e => { setTeamQuery(e.target.value); setShowAll(false); }} placeholder="Search by name, specialty or place" aria-label="Search your care team"/></label>
        {specialties.length > 1 && <div className="care-filter-row" role="group" aria-label="Filter by specialty">
          {["ALL", ...specialties].map(s => <button key={s} className={specialty === s ? "selected" : ""} aria-pressed={specialty === s} onClick={() => { setSpecialty(s); setShowAll(false); }}>{s === "ALL" ? "All" : s}</button>)}
        </div>}
      </div>}
      {careTeam.length === 0 && <div className="patient-empty-cta static"><Users size={18}/><span><strong>{mode === "loading" ? "Loading your care team…" : "No clinician is assigned yet"}</strong><small>Book a visit and the doctor joins your care team.</small></span></div>}
      {careTeam.length > 0 && filteredTeam.length === 0 && <p className="care-empty">No one matches that search.</p>}
      <div className="team-grid">{visibleTeam.map(member => <article className="team-card" key={member.id}>
        <span className="team-avatar" aria-hidden>{member.display_name.split(" ").map(part => part[0]).slice(0, 2).join("")}</span>
        <div className="team-copy"><strong>{member.display_name}</strong><small>{member.specialty ?? "Care team"}</small>{member.location_label && <small className="team-place"><MapPin size={11}/>{member.location_label}</small>}</div>
        <div className="team-actions">
          <Link href={`/patient/messages?to=${member.id}`} className="portal-secondary"><MessagesSquare size={14}/> Message</Link>
          <Link href={`/patient/doctors/${member.id}`} className="team-profile" aria-label={`Open ${member.display_name}'s profile`}><ArrowUpRight size={16}/></Link>
        </div>
      </article>)}</div>
      {filteredTeam.length > TEAM_PAGE && <button className="team-more" onClick={() => setShowAll(v => !v)}>{showAll ? "Show fewer" : `Show all ${filteredTeam.length}`}</button>}
      <p className="care-contact">Not for emergencies. Call your local emergency number if you feel unsafe.</p>
    </div>}

    {tab === "timeline" && <div className="patient-panel" role="tabpanel" id="panel-timeline" aria-labelledby="tab-timeline">
      <div className="patient-section-head">
        <div><span className="page-eyebrow">My journey</span><h2>Your care timeline</h2></div>
        <span>{records ? `${visits} visit${visits === 1 ? "" : "s"} explained` : ""}</span>
      </div>
      <PatientTimeline/>
    </div>}

    <div id="updates"><NotificationCenter role="patient" /></div>
    <div className="patient-safety"><ShieldCheck size={19} /><p>Educational summary only. A clinician makes medical decisions.</p></div>
  </PortalShell>;
}
