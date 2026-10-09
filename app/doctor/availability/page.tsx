"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Ban, CalendarDays, CalendarOff, Loader2, Lock, Pause, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import {
  addAvailabilityRule, addUnavailability, batchSlotState, deleteAvailabilityRule, deleteUnavailability, fetchAvailability,
  fetchAvailabilityDay, minuteToTime, setAvailabilityRuleState, toggleSlotState, WEEKDAYS,
  type AvailabilityBoard, type DaySlots,
} from "@/lib/encounters-api";

function currentWeek(anchor: string): string[] {
  const base = new Date(`${anchor}T12:00:00Z`);
  return Array.from({ length: 7 }, (_, i) => new Date(base.getTime() + (i - base.getUTCDay() + 1) * 86400000).toISOString().slice(0, 10));
}

export default function AvailabilityPage() {
  const [board, setBoard] = useState<AvailabilityBoard | null>(null);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<string>(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [day, setDay] = useState<DaySlots | null>(null);
  const [dayLoading, setDayLoading] = useState(false);
  const [dayError, setDayError] = useState("");
  const [confirming, setConfirming] = useState<{ title: string; body: string; action: () => Promise<string | void>; icon: "block" | "open" | "booked" | "range" } | null>(null);
  const dragRef = useRef<{ active: boolean; moved: boolean; ids: Map<number, string> }>({ active: false, moved: false, ids: new Map() });
  const [dragIds, setDragIds] = useState<Set<number>>(new Set());
  const [ruleForm, setRuleForm] = useState({ weekday: "1", start: "09:00", end: "12:00", slotMinutes: "30" });
  const [offForm, setOffForm] = useState({ date: selected, from: "", to: "", reason: "" });

  const load = useCallback(async () => {
    setMode("loading");
    try { setBoard(await fetchAvailability()); setMode("live"); setError(""); }
    catch (e) { setBoard(null); setMode("error"); setError(e instanceof Error ? e.message : "Could not load availability"); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const loadDay = useCallback(async (target: string) => {
    setDayLoading(true); setDayError("");
    try { setDay(await fetchAvailabilityDay(target)); }
    catch (e) { setDay(null); setDayError(e instanceof Error ? e.message : "Could not load the day"); }
    finally { setDayLoading(false); }
  }, []);
  useEffect(() => { loadDay(selected); }, [selected, loadDay]);

  function openBlock(slotId: number | string, time: string) {
    setConfirming({
      title: "Mark unavailable?",
      body: `${time} on ${selected} will be hidden from patients immediately. You can re-open it later.`,
      icon: "block",
      action: async () => {
        setBusy(true); setActionError("");
        try { const r = await toggleSlotState(Number(slotId), "BLOCKED"); await load(); await loadDay(selected); setNotice(`Créneau ${r.state === "BLOCKED" ? "marked unavailable" : "updated"}.`); }
        catch (e) { setActionError(e instanceof Error ? e.message : "Toggle failed"); }
        finally { setBusy(false); }
      },
    });
  }
  function openFree(slotId: number | string, time: string) {
    setConfirming({
      title: "Re-open this créneau?",
      body: `${time} will become bookable by patients again.`,
      icon: "open",
      action: async () => {
        setBusy(true); setActionError("");
        try { await toggleSlotState(Number(slotId), "OPEN"); await load(); await loadDay(selected); setNotice("Créneau re-opened."); }
        catch (e) { setActionError(e instanceof Error ? e.message : "Toggle failed"); }
        finally { setBusy(false); }
      },
    });
  }
  const bookedInfo = (time: string, status: string | null | undefined, patient: string | null | undefined) => {
    setConfirming({ title: "This créneau is booked", body: `${time} — appointment ${status ?? "in progress"}${patient ? ` with ${patient}` : ""}. Toggle available only after the appointment is cancelled or completed.`, icon: "booked", action: async () => { setConfirming(null); } });
  };

  const slotTime = (starts: string) => new Date(starts.endsWith("Z") ? starts : `${starts}Z`).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });

  /* Drag-select: sweep across OPEN chips to batch-block. Click still works (pointer threshold). */
  const onPointerDownChip = (slotId: number) => (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const slot = daySlots.find(s => Number(s.id) === slotId);
    if (!slot || slot.state !== "OPEN") return;
    dragRef.current = { active: true, moved: false, ids: new Map([[slotId, slot.starts_at_utc]]) };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const chip = el?.closest?.(".slot-chip") as HTMLElement | null;
    if (!chip?.dataset.slot) return;
    const slotId = Number(chip.dataset.slot) as number;
    const slot = daySlots.find(s => Number(s.id) === slotId);
    if (!slot || slot.state !== "OPEN") return;
    if (!dragRef.current.moved && dragRef.current.ids.has(slotId)) return;
    dragRef.current.moved = true;
    if (!dragRef.current.ids.has(slotId)) {
      dragRef.current.ids.set(slotId, slot.starts_at_utc);
      setDragIds(new Set(dragRef.current.ids.keys()));
    }
  };
  const openRangeConfirm = (entries: Map<number, string>) => {
    const times = [...entries.values()].sort();
    setConfirming({
      title: `Block ${entries.size} créneaux`,
      body: `${slotTime(times[0])} → ${slotTime(times[times.length - 1])} on ${selected} — every selected slot becomes unavailable immediately. Patients can no longer book them.`,
      icon: "range",
      action: async () => {
        setBusy(true); setActionError("");
        try { const r = await batchSlotState([...entries.keys()], "BLOCKED"); await load(); await loadDay(selected); const extra = r.skipped?.length ? ` (${r.skipped.length} skipped)` : ""; setNotice(`${r.updated.length} créneaux blocked${extra}.`); }
        catch (err) { setActionError(err instanceof Error ? err.message : "Batch failed"); }
        finally { setBusy(false); }
        return;
      },
    });
  };
  const endDrag = () => {
    if (!dragRef.current.active) return;
    const { moved, ids } = dragRef.current;
    dragRef.current = { active: false, moved: false, ids: new Map() };
    if (moved && ids.size > 1) { setDragIds(new Set()); suppressClick.current = true; setTimeout(() => { suppressClick.current = false; }, 80); openRangeConfirm(new Map(ids)); }
    else setDragIds(new Set());
  };
  const suppressClick = useRef(false);

  async function addRule() {
    const toMinutes = (v: string) => { const [h, m] = v.split(":").map(Number); return h * 60 + m; };
    const start = toMinutes(ruleForm.start); const end = toMinutes(ruleForm.end);
    if (start < 0 || end <= start || end > 1440) { setActionError("Pick a valid time window."); return; }
    setBusy(true);
    try { const created = await addAvailabilityRule({ weekday: Number(ruleForm.weekday), startMinute: start, endMinute: end, slotMinutes: Number(ruleForm.slotMinutes), zoneId: "UTC" }); await load(); await loadDay(selected); setNotice(`Weekly rule saved — ${created.generated} slots generated.`); }
    catch (e) { setActionError(e instanceof Error ? e.message : "Could not save the rule"); }
    finally { setBusy(false); }
  }
  async function addOff() {
    if (!offForm.date || !offForm.from || !offForm.to) { setActionError("Choose a date and both times."); return; }
    const startsAt = new Date(`${offForm.date}T${offForm.from}:00`).toISOString();
    const endsAt = new Date(`${offForm.date}T${offForm.to}:00`).toISOString();
    if (endsAt <= startsAt) { setActionError("End must be after start."); return; }
    setBusy(true);
    try { const r = await addUnavailability({ startsAt, endsAt, reason: offForm.reason.trim() || undefined }); await load(); await loadDay(selected); setNotice(`Unavailable period saved — ${r.blockedSlots} slot(s) hidden from patients.`); }
    catch (e) { setActionError(e instanceof Error ? e.message : "Could not save"); }
    finally { setBusy(false); }
  }
  async function removePeriod(id: number) {
    setBusy(true);
    try { const r = await deleteUnavailability(id); await load(); await loadDay(selected); setNotice(`Period removed — ${r.reopenedSlots} slot(s) re-opened.`); }
    catch (e) { setActionError(e instanceof Error ? e.message : "Could not remove"); }
    finally { setBusy(false); }
  }
  async function pause(id: number, state: string) {
    setBusy(true);
    try { await setAvailabilityRuleState(id, state === "ACTIVE" ? "PAUSED" : "ACTIVE"); await load(); }
    finally { setBusy(false); }
  }
  async function removeRule(id: number) {
    setBusy(true);
    try { await deleteAvailabilityRule(id); await load(); }
    finally { setBusy(false); }
  }

  const week = useMemo(() => currentWeek(selected), [selected]);
  const daySlots = day?.slots ?? [];
  const openCount = daySlots.filter(s => s.state === "OPEN").length;
  const bookedCount = daySlots.filter(s => s.state === "RESERVED").length;
  const blockedCount = daySlots.filter(s => s.state === "BLOCKED").length;

  return <PortalShell portal="doctor"><CareSyncStatus mode={mode} error={error} />
    <div className="detail-back"><Link href="/doctor"><ArrowLeft size={16} /> Back to triage queue</Link><span>AVAILABILITY · DAY CALENDAR</span></div>
    <div className="page-heading"><div><span className="page-eyebrow">SCHEDULE · LIVE</span><h1>Availability<span className="heading-spark">✳</span></h1><p>Pick a day, see your créneaux. Click one to block it or re-open it — booked créneaux stay put.</p></div></div>
    {actionError && <p className="auth-error" role="alert">{actionError}</p>}
    {notice && <p className="profile-success" role="status">{notice}</p>}

    <section className="care-panel calendar-panel">
      <div className="week-strip">
        {week.map(d => <button key={d} className={`week-day ${d === selected ? "selected" : ""}`} onClick={() => setSelected(d)}>
          <small>{new Date(`${d}T12:00:00Z`).toLocaleDateString("en", { weekday: "short" })}</small>
          <strong>{d.slice(8)}</strong>
          <small>{d === new Date().toISOString().slice(0, 10) ? "Today" : " "}</small>
        </button>)}
        <label className="week-picker"><CalendarDays size={15} /><input type="date" value={selected} onChange={e => { if (e.target.value) { setSelected(e.target.value); } }} aria-label="Pick a date" /></label>
      </div>
      <div className="day-headline">
        <div><h2>{day?.date ? new Date(`${day.date}T12:00:00Z`).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }) : selected}</h2>
          <p>{openCount} bookable · {bookedCount} booked · {blockedCount} unavailable</p></div>
        <div className="slot-legend"><span className="slot-chip slot-open"><strong>Open</strong><small>Bookable</small></span><span className="slot-chip slot-booked"><strong>Booked</strong><small>Locked</small></span><span className="slot-chip slot-blocked"><strong>Blocked</strong><small>Hidden</small></span></div>
      </div>
      <div className="day-slots" onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerLeave={endDrag}>
        {daySlots.map(s => {
        const iso = s.starts_at_utc.endsWith("Z") ? s.starts_at_utc : `${s.starts_at_utc}Z`;
        const timeLabel = new Date(iso).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });
        const dragSelected = dragIds.has(Number(s.id));
        if (s.state === "RESERVED") { return <button key={s.id} type="button" className={`slot-chip slot-booked clickable ${dragSelected ? "selecting" : ""}`} onClick={() => bookedInfo(timeLabel, s.booked_status, s.booked_patient)}>
          <strong>{timeLabel}</strong><small>{s.booked_status ? `Booked · ${s.booked_status.toLowerCase()}` : "Booked"}</small>{s.booked_patient && <small className="slot-patient">{s.booked_patient}</small>}
        </button>; }
        if (s.state === "BLOCKED") { return <button key={s.id} type="button" className={`slot-chip slot-blocked clickable ${dragSelected ? "selecting" : ""}`} disabled={busy} onClick={() => openFree(s.id, timeLabel)}>
          <strong>{timeLabel}</strong><small>Unavailable — click to re-open</small><RotateCcw size={12} />
        </button>; }
        return <button key={s.id} type="button" data-slot={s.id} className={`slot-chip slot-open clickable ${dragSelected ? "selecting" : ""}`} disabled={busy} onPointerDown={onPointerDownChip(Number(s.id))} onClick={() => { if (!suppressClick.current) openBlock(s.id, timeLabel); }}>
          <strong>{timeLabel}</strong><small>Bookable — click or drag to block</small><Ban size={12} />
        </button>;
      })}
        {dayLoading && <p className="care-empty"><Loader2 size={15} className="spin" style={{ display: "inline-block", verticalAlign: "-3px" }} /> Loading the day…</p>}
        {dayError && <p className="care-empty">{dayError}</p>}
        {!dayLoading && daySlots.length === 0 && <p className="care-empty">No créneaux on this day. Add a weekly rule below or mark a period here — generation fills the calendar.</p>}
      </div>
    </section>

    <div className="care-two-column">
      <section className="care-panel"><div className="care-panel-header"><div><CalendarDays size={19} /><span>Weekly rules</span></div></div>
        <div className="enc-upload">
          <div className="enc-upload-row">
            <select aria-label="Weekday" value={ruleForm.weekday} onChange={e => setRuleForm({ ...ruleForm, weekday: e.target.value })}>{WEEKDAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select>
            <input type="time" value={ruleForm.start} onChange={e => setRuleForm({ ...ruleForm, start: e.target.value })} aria-label="From" />
            <input type="time" value={ruleForm.end} onChange={e => setRuleForm({ ...ruleForm, end: e.target.value })} aria-label="To" />
            <select aria-label="Slot length" value={ruleForm.slotMinutes} onChange={e => setRuleForm({ ...ruleForm, slotMinutes: e.target.value })}><option value="15">15 min</option><option value="30">30 min</option><option value="45">45 min</option><option value="60">60 min</option></select>
          </div>
          <button className="portal-primary" disabled={busy} onClick={addRule}>{busy ? "Saving…" : <><Plus size={15} /> Save rule</>}</button>
          <small>Recurring génère slots across the rolling horizon; unavailable periods carve exceptions from them.</small>
        </div>
        <div className="rule-list">{(board?.rules ?? []).map(rule => <div className="rule-row" key={rule.id}>
          <div><strong>{WEEKDAYS[rule.weekday - 1]} · {minuteToTime(rule.start_minute)}–{minuteToTime(rule.end_minute)}</strong><small>{rule.slot_minutes} min slots · {rule.state === "PAUSED" ? "paused" : "active"}</small></div>
          <div className="clinical-actions">
            <button className="portal-secondary" disabled={busy} onClick={() => pause(rule.id, rule.state)}>{rule.state === "ACTIVE" ? <><Pause size={13} /> Pause</> : <><Play size={13} /> Resume</>}</button>
            <button className="text-danger" disabled={busy} onClick={() => removeRule(rule.id)}><Trash2 size={13} /> Remove</button>
          </div></div>)}
          {mode === "live" && (board?.rules.length ?? 0) === 0 && <div className="care-empty">No weekly rules yet — the calendar fills once you add one.</div>}
        </div>
      </section>
      <section className="care-panel"><div className="care-panel-header"><div><CalendarOff size={19} /><span>Unavailable periods</span></div></div>
        <div className="enc-upload">
          <div className="enc-upload-row">
            <input type="date" value={offForm.date} onChange={e => setOffForm({ ...offForm, date: e.target.value })} aria-label="Date" />
            <input type="time" value={offForm.from} onChange={e => setOffForm({ ...offForm, from: e.target.value })} aria-label="From" />
            <input type="time" value={offForm.to} onChange={e => setOffForm({ ...offForm, to: e.target.value })} aria-label="To" />
            <input placeholder="Reason (optional)" value={offForm.reason} onChange={e => setOffForm({ ...offForm, reason: e.target.value })} />
          </div>
          <button className="portal-primary" disabled={busy} onClick={addOff}>{busy ? "Saving…" : <><Ban size={15} /> Mark period unavailable</>}</button>
          <small>Carves every créneau inside the window out of the calendar and patient view.</small>
        </div>
        <div className="rule-list">{(board?.unavailability ?? []).map(p => <div className="rule-row" key={p.id}>
          <div><strong>{new Date(p.starts_at_utc.endsWith("Z") ? p.starts_at_utc : `${p.starts_at_utc}Z`).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} → {new Date(p.ends_at_utc.endsWith("Z") ? p.ends_at_utc : `${p.ends_at_utc}Z`).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" })}</strong><small>{p.reason ?? "No reason recorded"}</small></div>
          <div className="clinical-actions"><button className="text-danger" disabled={busy} onClick={() => removePeriod(p.id)}><Trash2 size={13} /> Remove</button></div>
        </div>)}
          {mode === "live" && (board?.unavailability.length ?? 0) === 0 && <div className="care-empty">No unavailable periods marked.</div>}
        </div>
      </section>
    </div>

    {confirming && <div className="modal-backdrop" onMouseDown={() => setConfirming(null)}><div className="intake-modal confirm-modal" role="dialog" aria-modal="true" onMouseDown={e => e.stopPropagation()}>
      <div className="confirm-icon">{confirming.icon === "block" || confirming.icon === "range" ? <Ban size={22} /> : confirming.icon === "open" ? <RotateCcw size={22} /> : <Lock size={22} />}</div>
      <h2>{confirming.title}</h2><p>{confirming.body}</p>
      <div className="review-actions"><button className="portal-secondary" onMouseDown={(() => setConfirming(null))}>Cancel</button>
        {confirming.icon !== "booked" ? <button className="portal-primary" disabled={busy} onClick={async () => { const act = confirming.action; setConfirming(null); await act(); }}>Confirm</button> : <button className="portal-primary" onMouseDown={() => setConfirming(null)}>Understood</button>}
      </div></div></div>}
  </PortalShell>;
}
