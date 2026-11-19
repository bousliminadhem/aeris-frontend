"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Activity } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { StageHero } from "@/components/stage-hero";
import { CareSyncStatus } from "@/components/care-sync-status";
import { Dialog } from "@/components/dialog";
import { NotificationCenter } from "@/components/notification-center";
import { RoundsChip, WardBoard } from "@/components/clinic";
import { BandChip, MeasurementForm } from "@/components/deterioration-risk";
import { relativeTime } from "@/lib/encounters-api";
import { fetchNurseWard, markBedReady, roundList, type Bed, type Stay, type Unit } from "@/lib/clinic-api";

/**
 * Nurse rounds: the patients of the covered units, most urgent round first, and the beds of
 * those units. "Record round" opens the measurement form with the risk update on.
 */
export default function NurseWardPage() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [view, setView] = useState<"ROUNDS" | "BEDS">("ROUNDS");
  const [recording, setRecording] = useState<Stay | null>(null);
  const [notice, setNotice] = useState("");
  const load = useCallback(() => fetchNurseWard().then(d => { setUnits(d.units); setMode("live"); }).catch(() => setMode("error")), []);
  useEffect(() => { load(); const t = window.setInterval(load, 30000); return () => window.clearInterval(t); }, [load]);
  const rounds = roundList(units);
  const late = rounds.filter(r => r.stay.rounds === "OVERDUE").length, due = rounds.filter(r => r.stay.rounds === "DUE").length;
  const ready = async (b: Bed) => { await markBedReady(b.id).catch(() => undefined); load(); };

  return <PortalShell portal="nurse"><CareSyncStatus mode={mode} error={mode === "error" ? "Unit view unavailable" : undefined} />
    <StageHero focus="lungs" signals={false} eyebrow={`${new Date().toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" })} · rounds`} title="My unit"
      lede={units.length ? `${units.map(u => u.name).join(" · ")}. Record each patient's measurements when the round is due; the deterioration band updates after each save.` : "You do not cover a unit yet. Ask the administrator to assign you to one."}>
      <div className="pulse-figures" role="list">
        <button role="listitem" onClick={() => setView("ROUNDS")}><strong>{late}</strong><span>Overdue</span></button>
        <button role="listitem" onClick={() => setView("ROUNDS")}><strong>{due}</strong><span>Due now</span></button>
        <button role="listitem" onClick={() => setView("ROUNDS")}><strong>{rounds.length}</strong><span>My inpatients</span></button>
        <button role="listitem" onClick={() => setView("BEDS")}><strong>{units.reduce((n, u) => n + u.summary.cleaning, 0)}</strong><span>Beds to clean</span></button>
      </div>
    </StageHero>
    <div className="cl-tabs" role="group" aria-label="View">
      <button type="button" aria-pressed={view === "ROUNDS"} onClick={() => setView("ROUNDS")}>Rounds</button>
      <button type="button" aria-pressed={view === "BEDS"} onClick={() => setView("BEDS")}>Beds</button>
    </div>
    {notice && <p className="dt-hint" role="status">{notice}</p>}
    {view === "ROUNDS" ? <section className="queue-panel"><div className="queue-panel-head"><div><h2>Round list</h2><p>Most urgent first. The band is the deterioration estimate after the last round; inform the doctor when it is high.</p></div></div>
      {mode === "live" && rounds.length === 0 && <div className="care-empty">No inpatient in your units.</div>}
      <ul className="cl-roundlist">{rounds.map(({ unit, room, bed, stay }) => <li key={bed.id}>
        <span className="cl-bedcode">{unit.code} · {room.code} {bed.label}</span>
        <span><Link className="cl-patient" href={`/nurse/encounter/${stay.encounterId}`}>{stay.patientName}</Link>
          <span className="cl-muted"> · day {stay.dayOfStay} · last {stay.lastVitalsAt ? relativeTime(stay.lastVitalsAt) : "none"} · every {stay.observationHours} h</span></span>
        <span className="cl-risk"><RoundsChip rounds={stay.rounds} minutes={stay.minutesToDue} />{stay.risk?.status === "COMPLETED" && <BandChip band={stay.risk.riskBand} />}</span>
        <button type="button" className="portal-primary cl-small" onClick={() => setRecording(stay)}><Activity size={14} /> Record round</button>
      </li>)}</ul>
    </section> : <WardBoard units={units} role="nurse" onRecord={setRecording} onReady={ready} />}
    <div style={{ marginTop: 22 }}><NotificationCenter role="nurse" /></div>
    {recording && <Dialog label="Record round" className="intake-modal dt-modal" onClose={() => setRecording(null)}>
      <p className="page-eyebrow">Round · {recording.patientName}</p>
      <MeasurementForm role="nurse" encounterId={recording.encounterId!} onCancel={() => setRecording(null)}
        onSaved={risk => { setNotice(`Round saved for ${recording.patientName}.${risk?.riskBand === "high" ? " Deterioration band is HIGH: inform the responsible doctor." : ""}`); setRecording(null); load(); }} />
    </Dialog>}
  </PortalShell>;
}
