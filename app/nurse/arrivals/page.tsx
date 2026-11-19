"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, DoorOpen } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { StageHero } from "@/components/stage-hero";
import { CareSyncStatus } from "@/components/care-sync-status";
import { checkIn, fetchArrivals, type Arrivals } from "@/lib/clinic-api";

/** Outpatient front desk: today's confirmed appointments, check-in to a consultation room. */
export default function ArrivalsPage() {
  const [data, setData] = useState<Arrivals | null>(null);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [room, setRoom] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState("");
  const load = useCallback(() => fetchArrivals().then(d => { setData(d); setMode("live"); }).catch(() => setMode("error")), []);
  useEffect(() => { load(); const t = window.setInterval(load, 30000); return () => window.clearInterval(t); }, [load]);
  const free = data?.rooms.filter(r => !r.busy) ?? [];
  const waiting = data?.appointments.filter(a => !a.encounter_id) ?? [];
  const go = async (id: number) => {
    const roomId = room[id] ?? free[0]?.id;
    if (!roomId) { setErr("No consultation room is free."); return; }
    setBusy(id); setErr("");
    try { await checkIn(id, roomId); await load(); } catch (e) { setErr(e instanceof Error ? e.message : "Check-in failed."); } finally { setBusy(0); }
  };
  const time = (s: string) => new Date(s).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });

  return <PortalShell portal="nurse"><CareSyncStatus mode={mode} error={mode === "error" ? "Arrivals unavailable" : undefined} />
    <StageHero focus="lungs" signals={false} eyebrow={`${new Date().toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" })} · outpatient clinic`} title="Arrivals"
      lede="Today's confirmed appointments. Check the patient in to a consultation room: the visit opens, the doctor is notified, and you can record vitals right away.">
      <div className="pulse-figures" role="list">
        <div role="listitem"><strong>{data?.appointments.length ?? "—"}</strong><span>Booked today</span></div>
        <div role="listitem"><strong>{waiting.length}</strong><span>Not arrived</span></div>
        <div role="listitem"><strong>{free.length}/{data?.rooms.length ?? 0}</strong><span>Rooms free</span></div>
      </div>
    </StageHero>
    <section className="queue-panel"><div className="queue-panel-head"><div><h2>Today</h2><p>Times are shown in your local time.</p></div></div>
      {data && !data.covers && <div className="care-empty">You do not cover the outpatient clinic. Ask the administrator to assign you to it.</div>}
      {data?.covers && data.appointments.length === 0 && <div className="care-empty">No confirmed appointment today.</div>}
      {err && <p className="dt-error" role="alert">{err}</p>}
      <ul className="cl-arrivals">{data?.appointments.map(a => <li key={a.id}>
        <time>{time(a.starts_at)}</time>
        <div className="cl-arrival-who"><strong>{a.patient_name}</strong>{a.age != null && <span className="cl-muted"> · {a.age} y</span>}
          <p className="cl-muted">With {a.doctor_name} · {a.reason}</p></div>
        <div className="cl-arrival-act">{a.encounter_id
          ? <><span className="cl-done"><CheckCircle2 size={16} /> Checked in · room {a.room_code} · {time(a.checked_in_at!)}</span>
              <Link className="portal-secondary cl-small" href={`/nurse/encounter/${a.encounter_id}`}>Record vitals</Link></>
          : <><label className="cl-inline"><DoorOpen size={15} /><select aria-label={`Room for ${a.patient_name}`} value={room[a.id] ?? free[0]?.id ?? ""} onChange={e => setRoom({ ...room, [a.id]: Number(e.target.value) })}>
                {free.length === 0 && <option value="">No free room</option>}{free.map(r => <option key={r.id} value={r.id}>Room {r.code}</option>)}</select></label>
              <button type="button" className="portal-primary cl-small" disabled={busy === a.id || free.length === 0} onClick={() => go(a.id)}>Check in</button></>}
        </div>
      </li>)}</ul>
    </section>
  </PortalShell>;
}
