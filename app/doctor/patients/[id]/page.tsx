"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { use } from "react";
import { Activity, ArrowLeft, ArrowUpRight, FileHeart, Info, ShieldCheck, Stethoscope } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { ageFrom, fetchFiche, relativeTime, STATUS_LABEL, type Fiche } from "@/lib/encounters-api";

export default function PatientChartPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setMode("loading");
    try { setFiche(await fetchFiche(id)); setMode("live"); setError(""); }
    catch (e) { setFiche(null); setMode("error"); setError(e instanceof Error ? e.message : "Record unavailable"); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  if (mode !== "live" || !fiche) return <PortalShell portal="doctor"><CareSyncStatus mode={mode} error={error} />
    <div className="care-empty">{mode === "loading" ? "Loading the fiche…" : `${error} `}<Link href="/doctor/patients">Return to patients</Link></div></PortalShell>;
  const initials = fiche.display_name.split(" ").map(x => x[0]).slice(0, 2).join("");
  return <PortalShell portal="doctor"><CareSyncStatus mode={mode} error={error} />
    <Link className="care-back" href="/doctor/patients"><ArrowLeft size={16} /> All patients</Link>
    <div className="page-heading"><div><span className="page-eyebrow">PATIENT FICHE · LIVE RECORD</span><h1>{fiche.display_name}<span className="heading-spark">✳</span></h1><p>{ageFrom(fiche.birth_date)} years · {fiche.preferred_language ?? "language not set"}{fiche.phone ? ` · ${fiche.phone}` : ""}</p></div>
      {fiche.encounters[0] && <><a className="portal-secondary" href={`/api/demo/doctor/me/patients/${id}/fiche.pdf`} target="_blank" rel="noreferrer"><FileHeart size={16}/> Fiche PDF</a><Link className="portal-secondary" href={`/doctor/encounter/${fiche.encounters[0].id}`}>Open latest evidence</Link></>}</div>
    <div className="chart-overview"><div><Activity size={20} /><span>Encounters</span><strong>{fiche.encounters.length}</strong><small>Assigned to you</small></div>
      <div><Stethoscope size={20} /><span>Context entries</span><strong>{fiche.context.length}</strong><small>Patient & clinician recorded</small></div>
      <div><ShieldCheck size={20} /><span>Emergency contact</span><strong>{fiche.emergency_contact_name ? "On file" : "—"}</strong><small>{fiche.emergency_contact_phone ?? "Not provided"}</small></div>
      <div><Info size={20} /><span>AI assessment</span><strong>Design</strong><small>Models not connected</small></div></div>
    <div className="care-two-column chart-grid">
      <section className="care-panel"><span className="page-eyebrow">PATIENT CONTEXT · PROVENANCE PRESERVED</span><h2>Background & questions</h2>
        <p>Everything this patient recorded about allergies, medications, conditions, history, and what they want to ask. Clinician-recorded entries are labeled.</p>
        <div className="context-list">{fiche.context.map(c => <div className="context-chip" key={c.id}>
          <span>{c.category.replaceAll("_", " ")}</span><strong>{c.label}</strong>{c.detail && <small>{c.detail}</small>}
          <small className="context-meta">{c.entered_by_role === "PATIENT" ? "Entered by patient" : "Clinician recorded"} · {relativeTime(c.recorded_at)} · v{c.version}</small>
        </div>)}{fiche.context.length === 0 && <p className="care-empty">This patient has not recorded background context yet.</p>}</div>
      </section>
      <section className="care-panel"><span className="page-eyebrow">ENCOUNTER HISTORY</span><h2>Care timeline</h2>
        <div className="patient-record-list">{fiche.encounters.map(e => <Link href={`/doctor/encounter/${e.id}`} key={e.id}>
          <span className="patient-avatar">{initials}</span>
          <span><strong>{e.chief_complaint}</strong><small>{e.visit_type.replaceAll("_", " ")} · {relativeTime(e.occurred_at)}</small></span>
          <span className="record-vital">{STATUS_LABEL[e.status] ?? e.status}</span>
          <ArrowUpRight size={17} />
        </Link>)}{fiche.encounters.length === 0 && <div className="care-empty">No encounters recorded yet. Open the triage queue to start one.</div>}</div>
        <div className="inline-note"><FileHeart size={16} /> Diagnoses and prescriptions live inside each encounter under Decisions. AI output never creates one.</div>
      </section>
    </div>
  </PortalShell>;
}
