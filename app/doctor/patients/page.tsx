"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, FileHeart, Search } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { ageFrom, fetchRoster, type RosterRow } from "@/lib/encounters-api";

export default function PatientsPage() {
  const [rows, setRows] = useState<RosterRow[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const load = useCallback(async (q: string) => {
    setMode("loading");
    try { setRows(await fetchRoster(q || undefined)); setMode("live"); setError(""); }
    catch (e) { setRows([]); setMode("error"); setError(e instanceof Error ? e.message : "Could not load your roster"); }
  }, []);
  useEffect(() => {
    // Debounced search; clearing the box restores the full roster.
    const timer = setTimeout(() => { void load(query.trim()); }, query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [query, load]);
  return <PortalShell portal="doctor"><CareSyncStatus mode={mode} error={error} />
    <div className="page-heading"><div><span className="page-eyebrow">CLINICAL RECORDS · LIVE ROSTER</span><h1>Patients<span className="heading-spark">✳</span></h1><p>Assigned patients from the connected backend. Open the fiche for background context and encounter history.</p></div></div>
    <section className="care-panel"><div className="care-panel-header"><div><Search size={19} /><span>Assigned patients</span></div><span>{rows.length} records</span></div>
      <label className="queue-search roster-search"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name" aria-label="Search patients" /></label>
      <div className="patient-record-list">{rows.map(p => <Link href={`/doctor/patients/${p.id}`} key={p.id}>
        <span className="patient-avatar">{p.display_name.split(" ").map(x => x[0]).slice(0, 2).join("")}</span>
        <span><strong>{p.display_name}</strong><small>{ageFrom(p.birth_date)} years · {p.preferred_language ?? "language not set"}</small></span>
        <span className="record-vital">Fiche & history</span>
        <FileHeart size={17} /><ArrowUpRight size={17} />
      </Link>)}</div>
      {mode === "live" && rows.length === 0 && <div className="care-empty">No assigned patients match this search.</div>}
    </section>
  </PortalShell>;
}
