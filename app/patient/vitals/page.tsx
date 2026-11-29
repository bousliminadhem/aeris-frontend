"use client";

import { useMemo, useState } from "react";
import { Activity, Plus, Trash2 } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { PATIENT_VITAL_TYPES, patientVitalUnit, usePatientVitals, humanize} from "@/lib/encounters-api";

export default function HealthLogPage() {
  const { rows, mode, add, remove } = usePatientVitals();
  const [type, setType] = useState("SPO2");
  const [value, setValue] = useState("");
  const [at, setAt] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [trendType, setTrendType] = useState("SPO2");

  const trend = useMemo(() => rows
    .filter(r => r.type === trendType)
    .slice(0, 20)
    .reverse()
    .map(r => ({ time: new Date(r.recorded_at.endsWith("Z") ? r.recorded_at : `${r.recorded_at}Z`).toLocaleDateString("en", { month: "short", day: "numeric" }), value: r.numeric_value })), [rows, trendType]);

  async function submit() {
    setError("");
    if (!value) { setError("Enter the measured value."); return; }
    setBusy(true);
    try {
      await add({ type, value: Number(value), recordedAt: (at ? new Date(at) : new Date()).toISOString(), deviceNote: note.trim() || undefined });
      setValue(""); setAt(""); setNote("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save"); }
    finally { setBusy(false); }
  }

  return <PortalShell portal="patient"><CareSyncStatus mode={mode} error={mode === "error" ? "Health log unavailable" : undefined} />
    <div className="page-heading"><div><span className="page-eyebrow">Health log · your measurements</span><h1>Health log</h1><p>Home measurements from your oximeter, thermometer or scale. Your care team sees these in your fiche — and they power future health insights.</p></div></div>
    <div className="care-two-column">
      <div>
        <section className="care-panel"><span className="page-eyebrow">Log a measurement</span><h2>Add a reading</h2>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <div className="enc-upload">
            <div className="enc-upload-row">
              <select aria-label="Measurement type" value={type} onChange={e => setType(e.target.value)}>{PATIENT_VITAL_TYPES.map(t => <option key={t} value={t}>{humanize(t)} ({patientVitalUnit(t)})</option>)}</select>
              <input type="number" step="0.1" inputMode="decimal" placeholder={`Value (${patientVitalUnit(type)})`} value={value} onChange={e => setValue(e.target.value)} aria-label="Value" />
              <input type="datetime-local" aria-label="Measured at (now if empty)" title="Leave empty to use the current time" value={at} onChange={e => setAt(e.target.value)} />
              <input placeholder="Device (optional)" value={note} onChange={e => setNote(e.target.value)} aria-label="Device" />
            </div>
            <button className="portal-primary" disabled={busy} onClick={submit}>{busy ? "Saving…" : <><Plus size={15} /> Add reading</>}</button>
          </div>
        </section>
        <section className="care-panel"><span className="page-eyebrow">Trend</span><h2>{humanize(trendType)} over time</h2>
          <div className="enc-upload-row" style={{ marginBottom: 12 }}>
            <select aria-label="Trend type" value={trendType} onChange={e => setTrendType(e.target.value)}>{PATIENT_VITAL_TYPES.map(t => <option key={t} value={t}>{humanize(t)}</option>)}</select>
          </div>
          {trend.length >= 2 ? <div className="vitals-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
            <defs><linearGradient id="pvGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#409f96" stopOpacity={.24} /><stop offset="100%" stopColor="#409f96" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid stroke="#e5eeeb" vertical={false} /><XAxis dataKey="time" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#8b9c98" }} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#8b9c98" }} domain={[(min: number) => Math.floor(min - 3), (max: number) => trendType === "SPO2" ? Math.min(100, Math.ceil(max + 3)) : Math.ceil(max + 3)]} allowDecimals={false} />
            <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #dceae6" }} />
            <Area type="monotone" dataKey="value" stroke="#318a82" strokeWidth={3} fill="url(#pvGradient)" dot={{ r: 4, fill: "#318a82", stroke: "white", strokeWidth: 2 }} />
          </AreaChart></ResponsiveContainer></div>
            : <p className="care-empty">Add at least two readings of this type to see a trend.</p>}
        </section>
      </div>
      <aside>
        <section className="care-panel"><span className="page-eyebrow">Recent readings · {rows.length}</span><h2>History</h2>
          <div className="vital-mini-list">{rows.slice(0, 14).map(r => <div key={r.id}>
            <span>{new Date(r.recorded_at.endsWith("Z") ? r.recorded_at : `${r.recorded_at}Z`).toLocaleString("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
            <strong>{r.numeric_value} {r.unit}</strong>
            <span>{humanize(r.type)}{r.device_note ? ` · ${r.device_note}` : ""}</span>
            <button className="text-danger" aria-label="Remove reading" onClick={() => remove(r.id)}><Trash2 size={14} /></button>
          </div>)}
            {mode === "live" && rows.length === 0 && <p className="care-empty">Nothing logged yet. A few readings a week give your care team a useful picture.</p>}</div>
        </section>
        <section className="care-panel"><span className="page-eyebrow">Why this matters</span><h2>Fuel for better insights</h2>
          <p className="care-panel-lede"><Activity size={14} /> Home readings give your clinician a picture between visits. They are visible to your assigned care team, and you can share a snapshot in a message.</p>
          <p className="care-panel-lede">Shared readings appear in your fiche with the time you measured them. You can remove any reading at any time.</p>
        </section>
      </aside>
    </div>
  </PortalShell>;
}
