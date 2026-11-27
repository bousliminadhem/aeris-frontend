"use client";

import { useEffect, useMemo, useState } from "react";
import { PortalShell } from "@/components/portal-shell";
import { StageHero } from "@/components/stage-hero";
import { CareSyncStatus } from "@/components/care-sync-status";
import { WardBoard } from "@/components/clinic";
import { fetchDoctorWard, type Unit } from "@/lib/clinic-api";

type Filter = "ALL" | "MINE" | "ALERT";

/** Ward board: the whole clinic at a glance, refreshed every 30 s. */
export default function DoctorWardPage() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [filter, setFilter] = useState<Filter>("ALL");
  useEffect(() => {
    let alive = true;
    const load = () => fetchDoctorWard().then(d => { if (alive) { setUnits(d.units); setMode("live"); } }).catch(() => { if (alive) setMode("error"); });
    load();
    const t = window.setInterval(load, 30000);
    return () => { alive = false; window.clearInterval(t); };
  }, []);
  const totals = useMemo(() => units.reduce((a, u) => ({ beds: a.beds + u.summary.beds, occupied: a.occupied + u.summary.occupied, available: a.available + u.summary.available,
    high: a.high + u.summary.highRisk, late: a.late + u.summary.roundsOverdue }), { beds: 0, occupied: 0, available: 0, high: 0, late: 0 }), [units]);
  const mine = units.flatMap(u => u.rooms.flatMap(r => r.beds.filter(b => b.stay?.visible))).length;
  // "My patients" / "Needs attention" keep only the matching beds and rooms
  const shown = useMemo(() => filter === "ALL" ? units : units.map(u => ({ ...u, rooms: u.rooms.map(r => ({ ...r,
    visit: filter === "MINE" && r.visit?.visible ? r.visit : null,
    beds: r.beds.filter(b => b.stay?.visible && (filter === "MINE" || b.stay.risk?.riskBand === "high" || b.stay.rounds === "OVERDUE")) }))
    .filter(r => r.beds.length || r.visit) })).filter(u => u.rooms.length), [units, filter]);

  return <PortalShell portal="doctor"><CareSyncStatus mode={mode} error={mode === "error" ? "Ward board unavailable" : undefined} />
    <StageHero focus="heart" signals={false} eyebrow="Clinic · live" title="Ward board"
      lede="Every unit, room and bed. Your patients show their day of stay, nurse rounds and the deterioration estimate; other occupied beds stay anonymous.">
      <div className="pulse-figures" role="list">
        <button role="listitem" onClick={() => setFilter("ALL")}><strong>{totals.occupied}/{totals.beds}</strong><span>Beds occupied</span></button>
        <button role="listitem" onClick={() => setFilter("MINE")}><strong>{mine}</strong><span>My inpatients</span></button>
        <button role="listitem" onClick={() => setFilter("ALERT")}><strong>{totals.high}</strong><span>High risk</span></button>
        <button role="listitem" onClick={() => setFilter("ALERT")}><strong>{totals.late}</strong><span>Rounds overdue</span></button>
      </div>
    </StageHero>
    <div className="cl-tabs" role="group" aria-label="Show">
      {([["ALL", "Whole clinic"], ["MINE", "My patients"], ["ALERT", "Needs attention"]] as [Filter, string][]).map(([f, l]) =>
        <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{l}</button>)}
    </div>
    {mode === "live" && shown.length === 0 && <div className="care-empty">{filter === "ALERT" ? "No patient needs attention right now." : "No patient to show."}</div>}
    <WardBoard units={shown} role="doctor" />
  </PortalShell>;
}
