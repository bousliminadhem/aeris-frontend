"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Filter, Search } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { StageHero } from "@/components/stage-hero";
import { ageFrom, relativeTime, ruleLevel, STATUS_LABEL, useNurseEncounters, humanize} from "@/lib/encounters-api";

const FILTERS = [
  { label: "Active (not closed)", value: "ACTIVE" },
  { label: "No vitals yet", value: "NOVITALS" },
  { label: "All encounters", value: "ALL" },
  { label: "Review needed", value: "OPEN" },
  { label: "Review in progress", value: "REVIEWING" },
  { label: "Reviewed", value: "DECIDED" },
  { label: "Closed", value: "CLOSED" },
];

export default function NursePage() {
  const { rows, mode, error } = useNurseEncounters();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ACTIVE");
  const [all, setAll] = useState(false);
  const filtered = useMemo(() => rows.filter(r => (filter === "ALL" || (filter === "ACTIVE" ? r.status !== "CLOSED" : filter === "NOVITALS" ? r.status !== "CLOSED" && r.vitals_count === 0 : r.status === filter)) && `${r.patient_name} ${r.chief_complaint}`.toLowerCase().includes(search.toLowerCase())), [rows, search, filter]);
  const active = rows.filter(r => r.status !== "CLOSED");
  return <PortalShell portal="nurse"><CareSyncStatus mode={mode} error={error} />
    <StageHero focus="lungs" signals={false} eyebrow={`${new Date().toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" })} · nursing`} title="Encounter queue"
      lede="Patients assigned to your care. Record vitals, lab results and lung-sound clips; clinical decisions stay with the treating clinician.">
      <div className="pulse-figures" role="list">
        <button role="listitem" onClick={() => setFilter("ACTIVE")}><strong>{active.length}</strong><span>Active</span></button>
        <button role="listitem" onClick={() => setFilter("NOVITALS")}><strong>{active.filter(r => r.vitals_count === 0).length}</strong><span>No vitals yet</span></button>
        <button role="listitem" onClick={() => setFilter("OPEN")}><strong>{rows.filter(r => r.status === "OPEN").length}</strong><span>Review needed</span></button>
        <button role="listitem" onClick={() => setFilter("ALL")}><strong>{rows.length}</strong><span>All assigned</span></button>
      </div>
    </StageHero>
    <section className="queue-panel"><div className="queue-panel-head"><div><h2>Assigned encounters</h2><p>Read-only clinical record — nursing entries are labeled with your identity.</p></div><span className="queue-updated"><span /> {mode === "live" ? "Connected to demo API" : "Status unavailable"}</span></div>
      <div className="queue-tools">
        <label className="queue-search"><Search size={18} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search patients or complaints" aria-label="Search encounters" /></label>
        <label className="queue-filter"><Filter size={16} /><select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter encounters">{FILTERS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}</select></label>
      </div>
      <div className="patient-record-list">{(all ? filtered : filtered.slice(0, 12)).map(r => <Link href={`/nurse/encounter/${r.id}`} key={r.id}>
        <span className="patient-avatar">{r.patient_name.split(" ").map(x => x[0]).slice(0, 2).join("")}</span>
        <span><strong>{r.patient_name} <small>· {ageFrom(r.birth_date)}</small></strong><small>{humanize(r.visit_type).toLowerCase().replace(/^./, c => c.toUpperCase())} · {r.chief_complaint}</small></span>
        <span className="record-vital">{r.latest_spo2 != null ? `SpO₂ ${r.latest_spo2}%` : "No SpO₂"} · {ruleLevel(r.latest_spo2) ?? "rule pending"}</span>
        <span className={`status-tag ${r.status === "DECIDED" || r.status === "CLOSED" ? "status-reviewed" : ""}`}>{STATUS_LABEL[r.status] ?? r.status}</span>
        <ArrowUpRight size={17} />
      </Link>)}</div>
      {mode === "live" && filtered.length === 0 && <div className="care-empty">No encounters match this view.</div>}
      <div className="queue-foot"><span className="queue-foot-count">Showing {Math.min(filtered.length, all ? filtered.length : 12)} of {filtered.length}</span>{filtered.length > 12 && <button type="button" className="queue-more" onClick={() => setAll(v => !v)}>{all ? "Show fewer" : `Show all ${filtered.length}`}</button>} <span>Last activity {relativeTime(rows[0]?.last_event_at ?? null)}</span></div>
    </section>
  </PortalShell>;
}
