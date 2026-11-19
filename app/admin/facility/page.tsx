"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { StageHero } from "@/components/stage-hero";
import { CareSyncStatus } from "@/components/care-sync-status";
import {
  assignNurse, BED_STATUS_LABEL, createBed, createRoom, createUnit, fetchFacility, removeNurse, setBedStatus, updateUnit, UNIT_KIND_LABEL, type Facility, type Unit,
} from "@/lib/clinic-api";

const ROOM_KINDS: Record<string, string[]> = { OUTPATIENT: ["CONSULTATION", "TRIAGE"], EMERGENCY: ["WARD", "TRIAGE"], WARD: ["WARD"], ICU: ["ICU"] };

/** Facility setup: units, rooms, beds and nurse coverage. Occupancy only, never patient names. */
export default function FacilityPage() {
  const [data, setData] = useState<Facility | null>(null);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [err, setErr] = useState("");
  const [unitForm, setUnitForm] = useState({ code: "", name: "", kind: "WARD", floorLabel: "" });
  const load = useCallback(() => fetchFacility().then(d => { setData(d); setMode("live"); }).catch(() => setMode("error")), []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: () => Promise<unknown>) => {
    setErr("");
    try { await fn(); await load(); return true; } catch (e) { setErr(e instanceof Error ? e.message : "The change could not be saved."); return false; }
  };
  const beds = data?.units.reduce((n, u) => n + u.summary.beds, 0) ?? 0;
  const occupied = data?.units.reduce((n, u) => n + u.summary.occupied, 0) ?? 0;

  return <PortalShell portal="admin"><CareSyncStatus mode={mode} error={mode === "error" ? "Facility unavailable" : undefined} />
    <StageHero eyebrow="Admin console · facility" title="Facility" focus="all" signals={false}
      lede="Care units, rooms and beds, and which nurses cover each unit. Nurses covering a unit get access to the patients admitted there. You see occupancy only, never who is in a bed.">
      <div className="pulse-figures" role="list">
        <div role="listitem"><strong>{data?.units.length ?? "—"}</strong><span>Units</span></div>
        <div role="listitem"><strong>{data?.units.reduce((n, u) => n + u.rooms.length, 0) ?? "—"}</strong><span>Rooms</span></div>
        <div role="listitem"><strong>{occupied}/{beds}</strong><span>Beds occupied</span></div>
        <div role="listitem"><strong>{data?.nurses.length ?? "—"}</strong><span>Nurses</span></div>
      </div>
    </StageHero>
    {err && <p className="dt-error" role="alert">{err}</p>}
    <section className="admin-panel"><div className="admin-panel-head"><div><span className="page-eyebrow">New unit</span><h2>Add a care unit</h2>
      <p>Round interval defaults to 1 h for emergency and ICU, 4 h otherwise; you can change it per unit.</p></div></div>
      <form className="cl-admin-forms" onSubmit={async e => { e.preventDefault(); if (await run(() => createUnit({ ...unitForm, floorLabel: unitForm.floorLabel || undefined }))) setUnitForm({ code: "", name: "", kind: "WARD", floorLabel: "" }); }}>
        <label>Code<input required maxLength={16} value={unitForm.code} onChange={e => setUnitForm({ ...unitForm, code: e.target.value })} placeholder="SURG" /></label>
        <label>Name<input required minLength={2} maxLength={120} value={unitForm.name} onChange={e => setUnitForm({ ...unitForm, name: e.target.value })} placeholder="Surgical ward" /></label>
        <label>Kind<select value={unitForm.kind} onChange={e => setUnitForm({ ...unitForm, kind: e.target.value })}>{Object.entries(UNIT_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Floor<input maxLength={40} value={unitForm.floorLabel} onChange={e => setUnitForm({ ...unitForm, floorLabel: e.target.value })} placeholder="4th floor" /></label>
        <button type="submit" className="portal-primary"><Plus size={15} /> Add unit</button>
      </form>
    </section>
    {data?.units.map(u => <UnitEditor key={u.id} unit={u} nurses={data.nurses} run={run} />)}
    {data && data.inactiveUnits.length > 0 && <section className="admin-panel"><div className="admin-panel-head"><div><span className="page-eyebrow">Hidden</span><h2>Inactive units</h2></div></div>
      <div className="cl-nurses">{data.inactiveUnits.map(u => <span key={u.id} className="cl-nurse">{u.code} · {u.name}<button type="button" title="Reactivate" aria-label={`Reactivate ${u.name}`} onClick={() => run(() => updateUnit(u.id, { active: true }))}>↺</button></span>)}</div>
    </section>}
  </PortalShell>;
}

function UnitEditor({ unit, nurses, run }: { unit: Unit; nurses: Facility["nurses"]; run: (fn: () => Promise<unknown>) => Promise<boolean> }) {
  const kinds = ROOM_KINDS[unit.kind];
  const [room, setRoom] = useState({ code: "", kind: kinds[0], beds: unit.kind === "ICU" ? 1 : unit.kind === "OUTPATIENT" ? 0 : 2 });
  const [nurse, setNurse] = useState("");
  const covering = new Set((unit.nurses ?? []).map(n => n.id));
  return <section className="cl-unit" style={{ marginTop: 18 }}>
    <div className="cl-unit-head">
      <div><span className="page-eyebrow">{UNIT_KIND_LABEL[unit.kind]} · {unit.code}{unit.floorLabel ? ` · ${unit.floorLabel}` : ""}</span><h2>{unit.name}</h2></div>
      <div className="cl-unit-figures">
        {unit.summary.beds > 0 && <span><b>{unit.summary.occupied}</b>/{unit.summary.beds} occupied</span>}
        {unit.kind !== "OUTPATIENT" && <label className="cl-inline">Rounds every <select value={unit.observationHours} onChange={e => run(() => updateUnit(unit.id, { observationHours: Number(e.target.value) }))}>
          {[1, 2, 4, 6, 8, 12, 24].map(h => <option key={h} value={h}>{h} h</option>)}</select></label>}
        <button type="button" className="portal-secondary cl-small" disabled={unit.summary.occupied > 0} title={unit.summary.occupied > 0 ? "Patients are admitted here" : undefined}
          onClick={() => { if (window.confirm(`Hide ${unit.name}? It can be reactivated later.`)) run(() => updateUnit(unit.id, { active: false })); }}>Hide unit</button>
      </div>
    </div>
    <div className="cl-rooms">{unit.rooms.map(r => <div key={r.id} className="cl-room">
      <div className="cl-room-head"><span>Room {r.code}</span><small>{r.kind.toLowerCase()}</small></div>
      {r.beds.map(b => <div key={b.id} className={`cl-bed cl-bed-${b.status.toLowerCase()}`}><div className="cl-bed-top"><strong>Bed {b.label}</strong>
        {b.status === "OCCUPIED" ? <span className="cl-bed-status">Occupied</span>
          : <select className="cl-bedstate" aria-label={`Status of bed ${r.code} ${b.label}`} value={b.status} onChange={e => run(() => setBedStatus(b.id, e.target.value))}>
              {["AVAILABLE", "CLEANING", "OUT_OF_SERVICE"].map(s => <option key={s} value={s}>{BED_STATUS_LABEL[s]}</option>)}</select>}</div></div>)}
      {(r.kind === "WARD" || r.kind === "ICU") && <button type="button" className="dt-link" onClick={() => run(() => createBed(r.id, String.fromCharCode(65 + r.beds.length)))}>+ Add bed {String.fromCharCode(65 + r.beds.length)}</button>}
      {r.visit && <p className="cl-muted">In consultation</p>}
    </div>)}</div>
    <form className="cl-admin-forms" onSubmit={async e => { e.preventDefault(); if (await run(() => createRoom(unit.id, room))) setRoom({ ...room, code: "" }); }}>
      <label>New room<input required maxLength={16} value={room.code} onChange={e => setRoom({ ...room, code: e.target.value })} placeholder={unit.kind === "OUTPATIENT" ? "C4" : "204"} /></label>
      <label>Kind<select value={room.kind} onChange={e => setRoom({ ...room, kind: e.target.value, beds: e.target.value === "CONSULTATION" || e.target.value === "TRIAGE" ? 0 : e.target.value === "ICU" ? 1 : 2 })}>{kinds.map(k => <option key={k} value={k}>{k.toLowerCase()}</option>)}</select></label>
      <label>Beds<input type="number" min={0} max={8} value={room.beds} onChange={e => setRoom({ ...room, beds: Number(e.target.value) })} /></label>
      <button type="submit" className="portal-secondary"><Plus size={15} /> Add room</button>
    </form>
    <div className="cl-nurses"><b>Nurses:</b>
      {(unit.nurses ?? []).map(n => <span key={n.id} className="cl-nurse">{n.name}<button type="button" aria-label={`Remove ${n.name} from ${unit.name}`} onClick={() => run(() => removeNurse(unit.id, n.id))}>×</button></span>)}
      {(unit.nurses ?? []).length === 0 && <span className="cl-muted">none yet</span>}
      <select className="cl-bedstate" aria-label={`Assign a nurse to ${unit.name}`} value={nurse} onChange={e => { const id = Number(e.target.value); setNurse(""); if (id) run(() => assignNurse(unit.id, id)); }}>
        <option value="">+ Assign a nurse</option>{nurses.filter(n => !covering.has(n.id)).map(n => <option key={n.id} value={n.id}>{n.name}</option>)}</select>
    </div>
  </section>;
}
