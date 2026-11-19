"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { StageHero } from "@/components/stage-hero";
import { CareSyncStatus } from "@/components/care-sync-status";
import { RoundsChip } from "@/components/clinic";
import { BandChip } from "@/components/deterioration-risk";
import { INPUT_LABEL } from "@/lib/deterioration-api";
import { relativeTime } from "@/lib/encounters-api";
import { fetchHandoff, type HandoffPatient } from "@/lib/clinic-api";

const RANK: Record<string, number> = { low: 0, elevated: 1, high: 2 };

/** Shift handoff: what changed for each inpatient of the nurse's units. Printable. */
export default function HandoffPage() {
  const [hours, setHours] = useState(12);
  const [patients, setPatients] = useState<HandoffPatient[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  useEffect(() => { fetchHandoff(hours).then(d => { setPatients(d.patients); setMode("live"); }).catch(() => setMode("error")); }, [hours]);
  const now = (p: HandoffPatient) => p.risk?.status === "COMPLETED" ? p.risk.riskBand : null;

  return <PortalShell portal="nurse"><CareSyncStatus mode={mode} error={mode === "error" ? "Handoff unavailable" : undefined} />
    <StageHero focus="lungs" signals={false} eyebrow={`Shift handoff · ${new Date().toLocaleString("en", { weekday: "long", hour: "2-digit", minute: "2-digit" })}`} title="Handoff"
      lede="For each inpatient of your units: where they are, what changed during the shift, and when the next round is due.">
      <div className="pulse-actions cl-noprint">
        <label className="cl-inline">Last <select value={hours} onChange={e => setHours(Number(e.target.value))}>{[4, 8, 12, 24].map(h => <option key={h} value={h}>{h} hours</option>)}</select></label>
        <button type="button" className="pulse-ghost" onClick={() => window.print()}><Printer size={16} /> Print</button>
      </div>
    </StageHero>
    {mode === "live" && patients.length === 0 && <div className="care-empty">No inpatient in your units.</div>}
    <div className="cl-handoff">{patients.map(p => {
      const band = now(p), before = p.bandBefore;
      const moved = band && before && band !== before ? RANK[band] > RANK[before] ? "up" : "down" : null;
      return <article key={p.admissionId}>
        <span className="page-eyebrow">{p.unit} · {p.bed} · day {p.dayOfStay}</span>
        <h3><Link className="cl-patient" href={`/nurse/encounter/${p.encounterId}`}>{p.patientName}</Link>{p.age != null && <span className="cl-muted"> · {p.age} y</span>}</h3>
        <p className="cl-muted">{p.reason} · {p.attendingDoctor}</p>
        <div className="cl-risk">{band && <BandChip band={band} />}{moved && <span className={`cl-change ${moved}`}>{moved === "up" ? "worse" : "better"} than {hours} h ago ({before})</span>}
          <RoundsChip rounds={p.rounds} minutes={p.minutesToDue} /></div>
        {p.latestVitals.length > 0 && <div className="cl-vitals">{p.latestVitals.map(v => <span key={v.type}>{INPUT_LABEL[v.type] ?? v.type} <b>{Number(v.value)}</b> {v.unit}</span>)}</div>}
        <p className="cl-muted">{p.measurements} value{p.measurements === 1 ? "" : "s"} recorded in {hours} h · last {p.lastVitalsAt ? relativeTime(p.lastVitalsAt) : "none"}</p>
        {p.flags.length > 0 && <ul>{p.flags.map((f, i) => <li key={i}><b>{f.severity.toLowerCase()}</b> · {f.message}</li>)}</ul>}
        {p.events.length > 0 && <ul>{p.events.map((e, i) => <li key={i}>{e.label ?? e.type.replaceAll("_", " ").toLowerCase()} · {relativeTime(e.at)}</li>)}</ul>}
      </article>;
    })}</div>
  </PortalShell>;
}
