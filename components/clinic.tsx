"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRightLeft, BedDouble, Clock3, DoorOpen, LogOut, Sparkles } from "lucide-react";
import { BandChip } from "@/components/deterioration-risk";
import { relativeTime } from "@/lib/encounters-api";
import {
  admitPatient, BED_STATUS_LABEL, dischargePatient, dueText, fetchEncounterAdmission, fetchFreeBeds, ROUNDS_LABEL, setRoundInterval, transferPatient,
  UNIT_KIND_LABEL, type Admission, type Bed, type FreeBeds, type Room, type Rounds, type Stay, type Unit,
} from "@/lib/clinic-api";

type Role = "doctor" | "nurse" | "admin";

export function RoundsChip({ rounds, minutes }: { rounds?: Rounds; minutes?: number }) {
  if (!rounds) return null;
  return <span className={`cl-rounds cl-rounds-${rounds.toLowerCase()}`}><Clock3 size={13} /> {ROUNDS_LABEL[rounds]} · {dueText(minutes)}</span>;
}

const pctText = (r?: number | null) => r == null ? "" : `${(r * 100).toFixed(r < 0.1 ? 1 : 0)} %`;

function BedTile({ bed, room, role, onRecord, onReady }: { bed: Bed; room: Room; role: Role; onRecord?: (s: Stay) => void; onReady?: (b: Bed) => void }) {
  const s = bed.stay;
  const tone = s?.visible && s.risk?.riskBand === "high" ? " cl-bed-alert" : s?.visible && s.rounds === "OVERDUE" ? " cl-bed-late" : "";
  if (!s) return <div className={`cl-bed cl-bed-${bed.status.toLowerCase()}`}>
    <div className="cl-bed-top"><strong>{room.code} {bed.label}</strong><span className="cl-bed-status">{BED_STATUS_LABEL[bed.status]}</span></div>
    {bed.status === "CLEANING" && role === "nurse" && onReady && <button type="button" className="portal-secondary cl-small" onClick={() => onReady(bed)}>Mark clean</button>}
  </div>;
  if (!s.visible) return <div className="cl-bed cl-bed-occupied cl-bed-private">
    <div className="cl-bed-top"><strong>{room.code} {bed.label}</strong><span className="cl-bed-status">Occupied</span></div>
    <p className="cl-muted">Another team&rsquo;s patient</p>
  </div>;
  const chart = role === "nurse" ? `/nurse/encounter/${s.encounterId}` : `/doctor/encounter/${s.encounterId}`;
  return <div className={`cl-bed cl-bed-occupied${tone}`}>
    <div className="cl-bed-top"><strong>{room.code} {bed.label}</strong>{s.risk?.status === "COMPLETED" && <span className="cl-risk"><BandChip band={s.risk.riskBand} />{role === "doctor" && <b>{pctText(s.risk.calibratedRisk)}</b>}</span>}</div>
    <Link href={chart} className="cl-patient">{s.patientName}</Link>
    <p className="cl-muted">{[s.age != null ? `${s.age} y` : null, s.sex ? s.sex.toLowerCase() : null, `day ${s.dayOfStay}`].filter(Boolean).join(" · ")}</p>
    <p className="cl-reason">{s.reason}</p>
    <RoundsChip rounds={s.rounds} minutes={s.minutesToDue} />
    <p className="cl-muted">Last measurement {s.lastVitalsAt ? relativeTime(s.lastVitalsAt) : "none yet"} · every {s.observationHours} h</p>
    <div className="cl-bed-actions">
      {role === "nurse" && onRecord && <button type="button" className="portal-primary cl-small" onClick={() => onRecord(s)}><Activity size={14} /> Record round</button>}
      {role === "doctor" && <Link className="portal-secondary cl-small" href={`/doctor/encounter/${s.encounterId}/bedside`}><Sparkles size={14} /> Bedside</Link>}
      <Link className="portal-secondary cl-small" href={chart}>Open chart</Link>
    </div>
  </div>;
}

function RoomCard({ room, role, onRecord, onReady }: { room: Room; role: Role; onRecord?: (s: Stay) => void; onReady?: (b: Bed) => void }) {
  const v = room.visit;
  return <div className={`cl-room cl-room-${room.kind.toLowerCase()}`}>
    <div className="cl-room-head"><span>{room.kind === "CONSULTATION" ? <DoorOpen size={15} /> : <BedDouble size={15} />} Room {room.code}</span><small>{room.kind.toLowerCase()}</small></div>
    {room.beds.length > 0 ? <div className="cl-beds">{room.beds.map(b => <BedTile key={b.id} bed={b} room={room} role={role} onRecord={onRecord} onReady={onReady} />)}</div>
      : v ? <div className="cl-visit">{v.visible
          ? <><Link className="cl-patient" href={role === "nurse" ? `/nurse/encounter/${v.encounterId}` : `/doctor/encounter/${v.encounterId}`}>{v.patientName}</Link>
              <p className="cl-muted">With {v.doctor} · checked in {relativeTime(v.checkedInAt)}</p></>
          : <p className="cl-muted">In consultation · since {relativeTime(v.checkedInAt)}</p>}</div>
      : <p className="cl-muted cl-free">Free</p>}
  </div>;
}

/** Units -> rooms -> beds. Doctors and nurses see their own patients; admins see occupancy only. */
export function WardBoard({ units, role, onRecord, onReady }: { units: Unit[]; role: Role; onRecord?: (s: Stay) => void; onReady?: (b: Bed) => void }) {
  return <div className="cl-board">{units.map(u => <section key={u.id} className="cl-unit" aria-label={u.name}>
    <div className="cl-unit-head">
      <div><span className="page-eyebrow">{UNIT_KIND_LABEL[u.kind]}{u.floorLabel ? ` · ${u.floorLabel}` : ""}</span><h2>{u.name}</h2></div>
      <div className="cl-unit-figures">
        {u.summary.beds > 0 && <span><b>{u.summary.occupied}</b>/{u.summary.beds} beds</span>}
        {u.summary.beds > 0 && <span><b>{u.summary.available}</b> free</span>}
        {u.summary.cleaning > 0 && <span><b>{u.summary.cleaning}</b> cleaning</span>}
        {u.summary.roundsOverdue > 0 && <span className="cl-fig-late"><b>{u.summary.roundsOverdue}</b> rounds overdue</span>}
        {u.summary.highRisk > 0 && <span className="cl-fig-alert"><b>{u.summary.highRisk}</b> high risk</span>}
        {u.kind !== "OUTPATIENT" && <span>rounds every {u.observationHours} h</span>}
      </div>
    </div>
    <div className="cl-rooms">{u.rooms.map(r => <RoomCard key={r.id} room={r} role={role} onRecord={onRecord} onReady={onReady} />)}</div>
  </section>)}</div>;
}

// ---------------------------------------------------------------- doctor: stay of an encounter
/** Admit, transfer, discharge and round interval for the encounter's patient (doctor encounter page). */
export function AdmissionPanel({ encounterId, readOnly, onChange }: { encounterId: number; readOnly: boolean; onChange?: () => void }) {
  const [adm, setAdm] = useState<Admission | null | undefined>(undefined);
  const [beds, setBeds] = useState<FreeBeds>([]);
  const [mode, setMode] = useState<"" | "admit" | "transfer" | "discharge">("");
  const [unitId, setUnitId] = useState<number | "">("");
  const [bedId, setBedId] = useState<number | "">("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [hours, setHours] = useState<number | "">("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(() => fetchEncounterAdmission(encounterId).then(setAdm).catch(() => setAdm(null)), [encounterId]);
  useEffect(() => { load(); }, [load]);
  const open = async (m: typeof mode) => {
    setErr(""); setMode(m); setBedId(""); setReason(""); setNote("");
    if (m === "admit" || m === "transfer") {
      const list = await fetchFreeBeds().catch(() => [] as FreeBeds);
      setBeds(list);
      const first = list.find(u => u.beds.length);
      setUnitId(first?.unitId ?? ""); setHours(first?.observationHours ?? "");
    }
  };
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr("");
    try { await fn(); setMode(""); await load(); onChange?.(); }
    catch (e) { setErr(e instanceof Error ? e.message : "The change could not be saved."); }
    finally { setBusy(false); }
  };
  const unit = beds.find(u => u.unitId === unitId);

  if (adm === undefined) return null;
  const active = adm?.status === "ADMITTED";
  return <section className="cl-stay" aria-label="Hospital stay">
    <div className="cl-stay-main">
      <span className="page-eyebrow">{active ? "Inpatient stay" : adm ? "Past stay" : "Not admitted"}</span>
      {adm ? <>
        <h3>{adm.unit}{adm.room ? ` · room ${adm.room} ${adm.bed}` : ""}</h3>
        <p className="cl-muted">{active ? `Day ${adm.dayOfStay}` : `Discharged ${relativeTime(adm.dischargedAt)}`} · admitted {new Date(adm.admittedAt).toLocaleString("en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {adm.reason}</p>
        {active && <p className="cl-muted">Nurse rounds every <b>{adm.observationHours} h</b> · attending {adm.attendingDoctor}</p>}
        {adm.bedHistory && adm.bedHistory.length > 1 && <p className="cl-muted">Bed history: {adm.bedHistory.map(h => `${h.bed} (${h.unit})`).join(" → ")}</p>}
      </> : <p className="cl-muted">This visit is not a hospital stay. Admit the patient to a bed if they need to stay for monitoring.</p>}
    </div>
    {!readOnly && <div className="cl-stay-actions">
      {!adm && <button type="button" className="portal-primary" onClick={() => open("admit")}><BedDouble size={15} /> Admit to a bed</button>}
      {active && <>
        <button type="button" className="portal-secondary" onClick={() => open("transfer")}><ArrowRightLeft size={15} /> Transfer</button>
        <label className="cl-inline">Rounds every <select value={adm.observationHours} disabled={busy} onChange={e => run(() => setRoundInterval(adm.id, Number(e.target.value)))}>
          {[1, 2, 4, 6, 8, 12, 24].map(h => <option key={h} value={h}>{h} h</option>)}</select></label>
        <button type="button" className="portal-secondary" onClick={() => open("discharge")}><LogOut size={15} /> Discharge</button>
      </>}
    </div>}
    {(mode === "admit" || mode === "transfer") && <form className="cl-form" onSubmit={e => { e.preventDefault(); if (bedId === "") return;
      run(() => mode === "admit" ? admitPatient(encounterId, { unitId: Number(unitId), bedId: Number(bedId), reason: reason.trim(), observationHours: hours === "" ? undefined : Number(hours) })
        : transferPatient(adm!.id, Number(bedId), reason.trim() || undefined)); }}>
      {beds.every(u => !u.beds.length) ? <p className="dt-error">No free bed right now. Ask a nurse to mark cleaned beds as free.</p> : <>
        <label>Unit<select value={unitId} onChange={e => { const id = Number(e.target.value); setUnitId(id); setBedId(""); setHours(beds.find(u => u.unitId === id)?.observationHours ?? ""); }}>
          {beds.filter(u => u.beds.length).map(u => <option key={u.unitId} value={u.unitId}>{u.unitName} · {u.beds.length} free</option>)}</select></label>
        <label>Bed<select value={bedId} required onChange={e => setBedId(Number(e.target.value))}><option value="">Choose a bed</option>
          {unit?.beds.map(b => <option key={b.id} value={b.id}>{b.label}</option>)}</select></label>
        {mode === "admit" && <label>Rounds every<select value={hours} onChange={e => setHours(Number(e.target.value))}>{[1, 2, 4, 6, 8, 12, 24].map(h => <option key={h} value={h}>{h} h</option>)}</select></label>}
        <label className="cl-wide">{mode === "admit" ? "Reason for admission" : "Reason (optional)"}<input value={reason} onChange={e => setReason(e.target.value)} required={mode === "admit"} minLength={mode === "admit" ? 3 : 0} maxLength={mode === "admit" ? 500 : 300} placeholder={mode === "admit" ? "e.g. Suspected sepsis, needs hourly monitoring" : "e.g. Stepped down from ICU"} /></label>
      </>}
      <div className="cl-form-actions"><button type="button" className="dt-link" onClick={() => setMode("")}>Cancel</button>
        <button type="submit" className="portal-primary" disabled={busy || bedId === ""}>{mode === "admit" ? "Admit" : "Move patient"}</button></div>
    </form>}
    {mode === "discharge" && adm && <form className="cl-form" onSubmit={e => { e.preventDefault(); run(() => dischargePatient(adm.id, note.trim() || undefined)); }}>
      <label className="cl-wide">Discharge note (optional)<input value={note} onChange={e => setNote(e.target.value)} maxLength={1000} placeholder="e.g. Stable, oral antibiotics, review in 7 days" /></label>
      <p className="cl-muted cl-wide">The bed goes to cleaning. The encounter stays open so you can finish notes, letters and the release.</p>
      <div className="cl-form-actions"><button type="button" className="dt-link" onClick={() => setMode("")}>Cancel</button><button type="submit" className="portal-primary" disabled={busy}>Discharge</button></div>
    </form>}
    {err && <p className="dt-error" role="alert">{err}</p>}
  </section>;
}
