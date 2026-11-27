"use client";
/**
 * Deterioration early-warning UI: the doctor's risk card (with the risk-over-time chart),
 * the measurement form shared by doctors and nurses, and the nurse's read-only card.
 * Research prototype, decision support only: the model output never reaches patients.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, Check, FlaskConical, Info, Loader2, RotateCcw, X } from "lucide-react";
import { errorMessage, parseUtc } from "@/lib/api-client";
import {
  BAND_LABEL, INPUT_LABEL, LAB_TYPES, NORMAL, fetchDeteriorationHistory, fetchInputCatalog, fetchLabs, getDeteriorationRisk,
  reviewDeteriorationRisk, runDeteriorationRisk, saveMeasurements, setPatientSex,
  type DeteriorationEstimate, type InputCatalog, type InputField, type LabRow, type RiskPoint, type Role,
} from "@/lib/deterioration-api";

type Vital = { id: number; type: string; numeric_value: number; observed_at: string };

const pct = (p: number | null | undefined, digits = 1) => (p == null ? "—" : `${(p * 100).toFixed(digits)} %`);
const clock = (iso: string | null | undefined) => {
  const d = parseUtc(iso);
  return d ? d.toLocaleString("en", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) : "—";
};
const localNow = () => {
  const d = new Date();
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

// ---------------------------------------------------------------- band chip
export function BandChip({ band, partial }: { band?: string | null; partial?: boolean }) {
  if (!band) return null;
  return <span className="dt-chips"><span className={`dt-band dt-band-${band}`}>{BAND_LABEL[band as keyof typeof BAND_LABEL]?.toUpperCase() ?? band}</span>
    {partial && <span className="dt-band dt-band-partial">PARTIAL</span>}</span>;
}

// ---------------------------------------------------------------- sex quick set
function SexQuickSet({ role, patientId, onDone }: { role: Role; patientId: number; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pick = async (sex: "FEMALE" | "MALE") => {
    setBusy(true); setErr("");
    try { await setPatientSex(role, patientId, sex); onDone(); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };
  return <div className="dt-sex" role="group" aria-label="Record the patient's sex">
    <span>Sex is not recorded. Record it (as on the ID document):</span>
    <button type="button" className="portal-secondary" disabled={busy} onClick={() => pick("FEMALE")}>Female</button>
    <button type="button" className="portal-secondary" disabled={busy} onClick={() => pick("MALE")}>Male</button>
    {err && <small className="dt-error">{err}</small>}
  </div>;
}

// ---------------------------------------------------------------- risk over time
type Series = { label: string; unit: string; color: string; points: { t: number; v: number }[] };

export function RiskTimeline({ history, vitals, labs, threshold }: { history: RiskPoint[]; vitals: Vital[]; labs: LabRow[]; threshold: number }) {
  const pts = history.filter(h => h.status === "COMPLETED" && h.calibratedRisk != null)
    .map(h => ({ t: (parseUtc(h.predictionTime) ?? parseUtc(h.completedAt))!.getTime(), r: h.calibratedRisk as number }))
    .sort((a, b) => a.t - b.t);
  if (pts.length === 0) return null;
  const firstVital = vitals.map(v => parseUtc(v.observed_at)!.getTime()).sort((a, b) => a - b)[0];
  const t1 = pts[pts.length - 1].t;
  const t0 = Math.min(pts[0].t, firstVital ?? pts[0].t, t1 - 3600_000);
  // left gutter holds the y labels and the vital names; the right column holds the latest values
  const W = 680, X0 = 104, X1 = 580, Y0 = 12, Y1 = 190, VX = 676;
  const rMax = Math.max(0.12, ...pts.map(p => p.r * 1.15), threshold * 1.6);
  const x = (t: number) => X0 + ((t - t0) / Math.max(t1 - t0, 1)) * (X1 - X0);
  const y = (r: number) => Y1 - (r / rMax) * (Y1 - Y0);
  const line = pts.map(p => `${x(p.t).toFixed(1)},${y(p.r).toFixed(1)}`).join(" ");
  const low = 0.02;
  const crossing = pts.find((p, i) => p.r >= threshold && (i === 0 || pts[i - 1].r < threshold));
  const labTimes = Array.from(new Set(labs.map(l => l.measuredAt))).map(s => parseUtc(s)!.getTime()).filter(t => t >= t0 && t <= t1);
  // y labels: skip one that would sit on top of the previous one (2 % and 5 % are close on a tall scale)
  const yLabels = [0, low, threshold, rMax * 0.85].sort((a, b) => a - b)
    .reduce<number[]>((kept, r) => kept.length && y(kept[kept.length - 1]) - y(r) < 13 ? kept : [...kept, r], []);
  const ticks = Array.from({ length: 4 }, (_, i) => t0 + (i / 3) * (t1 - t0));   // 4 labels: dated ones need the room
  // over several days an hour alone is ambiguous: show the date too
  const when = (t: number) => new Date(t).toLocaleString("en", t1 - t0 > 36 * 3600_000
    ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" } : { hour: "2-digit", minute: "2-digit" });
  const last = pts[pts.length - 1];
  const series: Series[] = [
    { label: "Heart rate", unit: "bpm", color: "#c0533f", points: [] },
    { label: "Resp. rate", unit: "/min", color: "#c0533f", points: [] },
    { label: "Temperature", unit: "°C", color: "#b5650c", points: [] },
    { label: "SpO2", unit: "%", color: "#146f6a", points: [] },
  ];
  const typeIdx: Record<string, number> = { HEART_RATE: 0, RESP_RATE: 1, TEMPERATURE: 2, SPO2: 3 };
  for (const v of vitals) {
    const i = typeIdx[v.type];
    const t = parseUtc(v.observed_at)!.getTime();
    if (i !== undefined && t >= t0 && t <= t1) series[i].points.push({ t, v: Number(v.numeric_value) });
  }
  series.forEach(s => s.points.sort((a, b) => a.t - b.t));
  return <div className="dt-timeline">
    <svg viewBox={`0 0 ${W} ${Y1 + 42}`} role="img" aria-label={`Risk over time: ${pts.length} estimates, latest ${pct(last.r)}${crossing ? `, crossed the ${pct(threshold, 0)} alarm threshold at ${when(crossing.t)}` : ""} (alarm threshold pending clinical sign-off)`}>
      <rect x={X0} y={y(low)} width={X1 - X0} height={Y1 - y(low)} fill="#eef7f5"/>
      <rect x={X0} y={y(threshold)} width={X1 - X0} height={y(low) - y(threshold)} fill="#fdf6ea"/>
      <rect x={X0} y={Y0} width={X1 - X0} height={y(threshold) - Y0} fill="#fdf0ed"/>
      <line x1={X0} x2={X1} y1={y(threshold)} y2={y(threshold)} stroke="#a33a2a" strokeWidth={1.5} strokeDasharray="5 4"/>
      <text x={X1 + 6} y={y(threshold) + 4} className="dt-axis dt-alarm-text">alarm {pct(threshold, 0)}</text>
      {yLabels.map(r => <text key={r} x={X0 - 8} y={y(r) + 4} textAnchor="end" className="dt-axis">{Math.round(r * 100)} %</text>)}
      <text x={X0 - 8} y={Y1 + 15} textAnchor="end" className="dt-axis dt-lab-text">Labs</text>
      <line x1={X0} x2={X1} y1={Y1 + 11} y2={Y1 + 11} stroke="#d5e2df"/>
      {labTimes.map(t => <line key={t} x1={x(t)} x2={x(t)} y1={Y1 + 5} y2={Y1 + 17} stroke="#146f6a" strokeWidth={1.5}/>)}
      <polygon points={`${x(pts[0].t)},${Y1} ${line} ${x(last.t)},${Y1}`} fill="#146f6a" fillOpacity={0.08}/>
      <polyline points={line} fill="none" stroke="#146f6a" strokeWidth={2.5} strokeLinejoin="round"/>
      {pts.length <= 60 && pts.map(p => <circle key={p.t} cx={x(p.t)} cy={y(p.r)} r={3} fill="#146f6a"/>)}
      {crossing && <circle cx={x(crossing.t)} cy={y(threshold)} r={5} fill="#fff" stroke="#a33a2a" strokeWidth={2}/>}
      <circle className="dt-pulse" cx={x(last.t)} cy={y(last.r)} r={6} fill={last.r >= threshold ? "#c0533f" : "#146f6a"}/>
      <circle cx={x(last.t)} cy={y(last.r)} r={6} fill={last.r >= threshold ? "#c0533f" : "#146f6a"} stroke="#fff" strokeWidth={2}/>
      {ticks.map((t, i) => <text key={t} x={x(t)} y={Y1 + 36} textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"} className="dt-axis">{when(t)}</text>)}
    </svg>
    {(crossing || labTimes.length > 0) && <p className="dt-timeline-note">
      {crossing && <><span className="dt-key-alarm"/> First crossed the alarm on {when(crossing.t)}</>}
      {crossing && labTimes.length > 0 && " · "}
      {labTimes.length > 0 && <><span className="dt-key-lab"/> {labTimes.length} lab sample{labTimes.length === 1 ? "" : "s"}</>}</p>}
    {series.filter(s => s.points.length >= 2).map(s => {
      const vs = s.points.map(p => p.v);
      const lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
      const pl = s.points.map(p => `${x(p.t).toFixed(1)},${(26 - ((p.v - lo) / span) * 22).toFixed(1)}`).join(" ");
      return <svg key={s.label} viewBox={`0 0 ${W} 30`} role="img" aria-label={`${s.label} from ${vs[0]} to ${vs[vs.length - 1]} ${s.unit}`}>
        <text x={0} y={19} className="dt-spark-label">{s.label}</text>
        <line x1={X0} x2={X1} y1={27} y2={27} stroke="#edf2f1"/>
        <polyline points={pl} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round"/>
        <text x={VX} y={19} textAnchor="end" className="dt-spark-last">{vs[vs.length - 1]} {s.unit}</text>
      </svg>;
    })}
  </div>;
}

// ---------------------------------------------------------------- doctor panel
export function DeteriorationPanel({ encounterId, patientId, vitals, readOnly, refreshKey, onRecord, onChange }:
  { encounterId: number; patientId: number; vitals: Vital[]; readOnly: boolean; refreshKey: number; onRecord: () => void; onChange?: (e: DeteriorationEstimate | null) => void }) {
  const [est, setEst] = useState<DeteriorationEstimate | null | undefined>(undefined);
  const [history, setHistory] = useState<RiskPoint[]>([]);
  const [labs, setLabs] = useState<LabRow[]>([]);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [comment, setComment] = useState("");

  const load = useCallback(async () => {
    try {
      const [latest, hist, labRows] = await Promise.all([getDeteriorationRisk("doctor", encounterId), fetchDeteriorationHistory(encounterId), fetchLabs("doctor", encounterId)]);
      setEst(latest); setHistory(hist); setLabs(labRows); onChange?.(latest);
    } catch (e) { setErr(errorMessage(e, "The deterioration estimate could not be loaded.")); setEst(null); }
  }, [encounterId, onChange]);
  useEffect(() => { load(); }, [load, refreshKey]);

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setErr("");
    try { await fn(); await load(); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(""); }
  };
  const run = () => act("run", () => runDeteriorationRisk(encounterId));

  const missing = est?.missingInputs ?? [];
  const missingLabs = missing.filter(m => LAB_TYPES.includes(m));
  const missingOther = missing.filter(m => !LAB_TYPES.includes(m) && m !== "SEX");
  const maxContribution = Math.max(0.01, ...(est?.topFactors ?? []).map(f => Math.abs(f.contribution)));
  const threshold = est?.threshold ?? 0.05;
  const latestVital = useMemo(() => {
    const m: Record<string, string> = {};
    for (const v of vitals) if (!m[v.type] || v.observed_at > m[v.type]) m[v.type] = v.observed_at;
    return m;
  }, [vitals]);
  const labsRecent = useMemo(() => {
    const cutoff = Date.now() - 48 * 3600_000;
    const m: Record<string, string> = {};
    for (const l of labs) if (parseUtc(l.measuredAt)!.getTime() >= cutoff && (!m[l.type] || l.measuredAt > m[l.type])) m[l.type] = l.measuredAt;
    return m;
  }, [labs]);
  const recent = [...history].reverse().filter(h => h.status === "COMPLETED").slice(0, 6);

  return <section className="dt-panel care-panel" aria-labelledby="dt-title">
    <div className="dt-main">
      <span className="page-eyebrow">Deterioration risk · research model · for clinician review</span>
      {est === undefined && <p className="care-empty"><Loader2 size={15} className="aa-spin"/> Loading the estimate…</p>}

      {est === null && <><h2 id="dt-title">Deterioration risk not estimated</h2>
        <p className="dt-muted">The model reads every vital and lab result recorded in this encounter and estimates the risk of sepsis onset in the next 6 hours.</p>
        {!readOnly && <div className="dt-actions"><button className="portal-primary" disabled={!!busy} onClick={run}>{busy === "run" ? "Estimating…" : "Estimate now"}</button>
          <button className="portal-secondary" onClick={onRecord}>Record measurements</button></div>}</>}

      {est?.status === "FAILED" && <><h2 id="dt-title">The risk service is not responding</h2>
        <p className="dt-muted">{est.errorMessage} Measurements are saved and the clinical workflow is unaffected.</p>
        {est.retryable && !readOnly && <button className="aa-retry" disabled={!!busy} onClick={run}><RotateCcw size={14}/> Try again</button>}</>}

      {est?.status === "ABSTAINED" && <><h2 id="dt-title">The model declined to estimate</h2>
        <p className="dt-muted">{(est.qualityFlags ?? []).includes("AGE_OUTSIDE_MODEL_DATA") ? "This patient is younger than the patients the model was built on (14 years and older)."
          : <>No value in the last 12 h for: <strong>{missingOther.filter(m => ["HEART_RATE", "SPO2", "RESP_RATE", "BP_SYSTOLIC"].includes(m)).map(m => INPUT_LABEL[m] ?? m).join(", ")}</strong>.</>}</p>
        {!readOnly && <button className="portal-secondary" onClick={onRecord}>Record vital signs</button>}</>}

      {est?.status === "COMPLETED" && <>
        <h2 id="dt-title">{est.riskBand === "high" ? "High risk of deterioration in the next 6 hours" : est.riskBand === "elevated" ? "Elevated risk of deterioration in the next 6 hours" : "Low risk of deterioration in the next 6 hours"}</h2>
        <div className="dt-headline">
          <div className="dt-big"><span>{pct(est.calibratedRisk)}</span><BandChip band={est.riskBand} partial={est.completeness === "PARTIAL"}/></div>
          <dl className="dt-facts">
            <div><dt>Alarm threshold</dt><dd>{pct(threshold)} <small className="dt-signoff">{est.thresholdStatus ?? "pending clinical sign-off"}</small></dd></div>
            <div><dt>NEWS2-lite</dt><dd>{est.news2Lite ?? "—"}{est.news2Lite != null ? (est.news2Lite >= 7 ? " · high" : est.news2Lite >= 5 ? " · medium" : " · low") : ""}</dd></div>
            <div><dt>Inputs</dt><dd>{est.completeness === "PARTIAL" ? "Vitals only" : "Vitals + labs"}</dd></div>
            <div><dt>Data up to</dt><dd>{clock(est.predictionTime)}</dd></div>
          </dl>
        </div>
        <div className="dt-scale" aria-hidden><div className="dt-scale-track"><span/><span/><span/></div>
          <i style={{ left: `${Math.min(97, ((est.calibratedRisk ?? 0) / 0.15) * 100)}%` }}/></div>
        <div className="dt-scale-labels"><span>Low &lt; 2 %</span><span>Elevated 2 % – {pct(threshold, 0)}</span><span>High ≥ {pct(threshold, 0)} (alarm)</span></div>
        <p className="dt-signoff">The alarm threshold is a reference from the research report, {est.thresholdStatus ?? "pending clinical sign-off"}; it is not a validated cut-off.</p>

        <h3>Risk over the stay</h3>
        {history.filter(h => h.calibratedRisk != null).length >= 2
          ? <RiskTimeline history={history} vitals={vitals} labs={labs} threshold={threshold}/>
          : <p className="dt-muted">The chart appears after the second estimate. Each “Save and update risk” adds a point.</p>}

        <h3>What moved the estimate</h3>
        <ul className="dt-factors">{(est.topFactors ?? []).map(f => <li key={f.feature}>
          <span>{f.label}{f.value != null ? <> · <strong>{f.value}</strong></> : <> · <em>not measured</em></>}</span>
          <span className="dt-bar" aria-hidden><b className={f.contribution > 0 ? "up" : "down"} style={{ width: `${(Math.abs(f.contribution) / maxContribution) * 50}%` }}/></span>
          <span className={f.contribution > 0 ? "dt-up" : "dt-down"}>{f.direction}</span></li>)}</ul>
        <p className="dt-note">Model factors, not causes: they show what pushed this estimate up or down.</p>
      </>}

      {est && est.status !== "FAILED" && missing.includes("SEX") && !readOnly && <SexQuickSet role="doctor" patientId={patientId} onDone={run}/>}
      {est?.status === "COMPLETED" && missingLabs.length > 0 && <div className="dt-callout">
        <strong>{missingLabs.length} lab result{missingLabs.length > 1 ? "s" : ""} not entered in the last 48 h</strong>
        <p>{missingLabs.map(m => INPUT_LABEL[m] ?? m).join(", ")}. {est.completeness === "PARTIAL" ? "Without any lab the model was much less reliable in external testing: interpret with caution." : "The estimate is more reliable when labs are recent."}</p>
        {!readOnly && <button className="portal-secondary" onClick={onRecord}><FlaskConical size={15}/> Enter lab results</button>}
      </div>}

      {est?.status === "COMPLETED" && <>
        <div className="dt-actions">
          {est.reviewStatus && est.reviewStatus !== "PENDING"
            ? <span className={`dt-reviewed ${est.reviewStatus === "ACCEPTED" ? "ok" : "no"}`}><Check size={14}/> {est.reviewStatus === "ACCEPTED" ? "Accepted" : "Rejected"}{est.reviewComment ? ` · “${est.reviewComment}”` : ""}</span>
            : !readOnly && <>
              <input aria-label="Review comment (optional)" placeholder="Comment (optional)" value={comment} maxLength={500} onChange={e => setComment(e.target.value)}/>
              <button className="portal-primary" disabled={!!busy} onClick={() => act("acc", () => reviewDeteriorationRisk(encounterId, est.jobId, "ACCEPTED", comment.trim() || undefined))}>Accept</button>
              <button className="portal-secondary" disabled={!!busy} onClick={() => act("rej", () => reviewDeteriorationRisk(encounterId, est.jobId, "REJECTED", comment.trim() || undefined))}>Reject</button></>}
          {!readOnly && <button className="dt-link" disabled={!!busy} onClick={run}>{busy === "run" ? "Updating…" : "Update estimate"}</button>}
        </div>
        <p className="dt-note">{est.disclaimer ?? "Decision support only. Not a diagnosis."} Model {est.modelVersion} · {clock(est.completedAt)} · {est.hoursOfData} h of data.</p>
      </>}
      {err && <p className="dt-error" role="alert">{err}</p>}
    </div>

    <aside className="dt-side">
      {recent.length > 0 && <div className="dt-box"><h3>Earlier estimates</h3>
        <ol className="dt-history">{recent.map((h, i) => <li key={h.jobId}><span>{clock(h.predictionTime ?? h.completedAt)}{i === 0 ? " · latest" : ""}</span>
          <span><strong>{pct(h.calibratedRisk)}</strong> · <span className={`dt-t-${h.riskBand}`}>{h.riskBand}</span></span></li>)}</ol></div>}
      <div className="dt-box"><h3>Model inputs</h3><p className="dt-muted">20 measurements + age + sex</p>
        <span className="dt-group">Vital signs · {Object.keys(latestVital).filter(t => ["HEART_RATE", "SPO2", "RESP_RATE", "TEMPERATURE", "BP_SYSTOLIC", "BP_DIASTOLIC", "MAP"].includes(t)).length} / 7</span>
        <ul className="dt-inputs">{["HEART_RATE", "SPO2", "RESP_RATE", "TEMPERATURE", "BP_SYSTOLIC", "BP_DIASTOLIC", "MAP"].map(t =>
          <li key={t} className={latestVital[t] ? "" : "dt-missing"}>{INPUT_LABEL[t]}{latestVital[t] ? ` · ${clock(latestVital[t])}` : " · missing"}</li>)}</ul>
        <span className="dt-group">Lab results · {Object.keys(labsRecent).length} / 13 in 48 h</span>
        <ul className="dt-inputs">{LAB_TYPES.map(t => <li key={t} className={labsRecent[t] ? "" : "dt-missing"}>{INPUT_LABEL[t]}{labsRecent[t] ? ` · ${clock(labsRecent[t])}` : ""}</li>)}</ul>
        {!readOnly && <button className="portal-primary dt-record" onClick={onRecord}><Activity size={15}/> Record measurements</button>}
      </div>
    </aside>
  </section>;
}

// ---------------------------------------------------------------- nurse card
export function NurseDeteriorationCard({ encounterId, patientId, refreshKey, onRecord }: { encounterId: number; patientId: number; refreshKey: number; onRecord: () => void }) {
  const [est, setEst] = useState<DeteriorationEstimate | null | undefined>(undefined);
  const load = useCallback(() => { getDeteriorationRisk("nurse", encounterId).then(setEst).catch(() => setEst(null)); }, [encounterId]);
  useEffect(() => { load(); }, [load, refreshKey]);
  const missing = est?.missingInputs ?? [];
  return <section className="care-panel dt-nurse" aria-label="Deterioration risk">
    <div>
      <span className="page-eyebrow">Deterioration risk{est?.completedAt ? ` · ${clock(est.completedAt)}` : ""}</span>
      {est === undefined && <p className="care-empty">Loading…</p>}
      {est === null && <p className="dt-muted">Not estimated yet. Record measurements and choose “Save and update risk”.</p>}
      {est?.status === "COMPLETED" && <div className="dt-nurse-band"><BandChip band={est.riskBand} partial={est.completeness === "PARTIAL"}/>
        <strong>{est.riskBand === "high" ? "Inform the responsible doctor" : est.riskBand === "elevated" ? "Keep monitoring closely" : "Continue routine monitoring"}</strong></div>}
      {est?.status === "ABSTAINED" && <p className="dt-muted">Not enough recent vital signs to estimate (heart rate, SpO2, respiratory rate and systolic BP in the last 12 h).</p>}
      {est?.status === "FAILED" && <p className="dt-muted">The risk service is not responding. Measurements are saved.</p>}
      {missing.length > 0 && est?.status !== "FAILED" && <p className="dt-muted">Missing: {missing.map(m => INPUT_LABEL[m] ?? m).join(", ")}</p>}
      {missing.includes("SEX") && <SexQuickSet role="nurse" patientId={patientId} onDone={load}/>}
    </div>
    <button className="portal-primary" onClick={onRecord}><Activity size={15}/> Record measurements</button>
  </section>;
}

// ---------------------------------------------------------------- measurement form
const GROUP_ORDER = ["Vital signs", "Blood gas", "Chemistry", "Liver", "Haematology"];

export function MeasurementForm({ role, encounterId, onSaved, onCancel }:
  { role: Role; encounterId: number; onSaved: (risk?: DeteriorationEstimate) => void; onCancel: () => void }) {
  const [catalog, setCatalog] = useState<InputCatalog | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [vitalsAt, setVitalsAt] = useState(localNow());
  const [labsAt, setLabsAt] = useState(localNow());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { fetchInputCatalog(role).then(setCatalog).catch(e => setErr(errorMessage(e, "The form could not be loaded."))); }, [role]);

  const fields: InputField[] = useMemo(() => catalog ? [...catalog.vitals, ...catalog.labs] : [], [catalog]);
  const problem = (f: InputField) => {
    const raw = values[f.type];
    if (raw === undefined || raw === "") return "";
    const v = Number(raw);
    if (!Number.isFinite(v) || v < f.min || v > f.max) return `Must be between ${f.min} and ${f.max}${f.unit ? ` ${f.unit}` : ""}.${f.type === "LACTATE" && v > f.max ? " Check the unit (mg/dL ÷ 9 = mmol/L)." : ""}`;
    return "";
  };
  const filled = fields.filter(f => (values[f.type] ?? "") !== "");
  const invalid = filled.filter(f => problem(f));
  const vitalsFilled = filled.filter(f => f.group === "Vital signs");
  const labsFilled = filled.filter(f => f.group !== "Vital signs");

  const submit = async (updateRisk: boolean) => {
    setBusy(true); setErr("");
    try {
      const res = await saveMeasurements(role, encounterId, {
        vitals: vitalsFilled.map(f => ({ type: f.type, value: Number(values[f.type]) })),
        vitalsAt: vitalsFilled.length ? new Date(vitalsAt).toISOString() : undefined,
        labs: labsFilled.map(f => ({ type: f.type, value: Number(values[f.type]) })),
        labsAt: labsFilled.length ? new Date(labsAt).toISOString() : undefined,
        updateRisk,
      });
      setValues({});
      onSaved(res.risk);
    } catch (e) { setErr(errorMessage(e, "The measurements could not be saved.")); } finally { setBusy(false); }
  };

  if (!catalog) return <div className="dt-form">{err ? <p className="dt-error" role="alert">{err}</p> : <p className="care-empty">Loading the form…</p>}</div>;
  const groups = GROUP_ORDER.map(g => ({ name: g, fields: fields.filter(f => f.group === g) })).filter(g => g.fields.length);
  return <form className="dt-form" onSubmit={e => { e.preventDefault(); submit(true); }}>
    <span className="page-eyebrow">Inputs of the deterioration model · 7 vital signs + 13 lab results</span>
    <h2>Record measurements</h2>
    <p className="dt-muted">Fill in what you measured and leave the rest empty. Each value is saved with the time it was taken, because the model reads trends. Impossible values are refused before saving.</p>
    {groups.map((g, gi) => <fieldset key={g.name} className="dt-fieldset">
      <legend>{g.name === "Vital signs" ? "Vital signs" : g.name}</legend>
      {gi === 0 && <label className="dt-time">Measured at<input type="datetime-local" value={vitalsAt} max={localNow()} onChange={e => setVitalsAt(e.target.value)} required={vitalsFilled.length > 0}/></label>}
      {gi === 1 && <label className="dt-time">Sample taken at (all lab results)<input type="datetime-local" value={labsAt} max={localNow()} onChange={e => setLabsAt(e.target.value)} required={labsFilled.length > 0}/></label>}
      <div className="dt-grid">{g.fields.map(f => {
        const p = problem(f);
        return <label key={f.type} className={`dt-field${p ? " dt-invalid" : ""}`}>
          <span>{f.label}{f.unit ? <em> · {f.unit === "10^3/uL" ? "10³/µL" : f.unit}</em> : null}{f.required ? <b title="Required for an estimate"> *</b> : null}</span>
          <input type="number" step="any" inputMode="decimal" value={values[f.type] ?? ""} aria-invalid={!!p} aria-describedby={`dt-h-${f.type}`}
            onChange={e => setValues({ ...values, [f.type]: e.target.value })}/>
          <small id={`dt-h-${f.type}`}>{p || `normal ${NORMAL[f.type] ?? "—"} · accepted ${f.min}–${f.max}`}</small>
        </label>;
      })}</div>
      {gi === 0 && <p className="dt-hint"><Info size={14}/> * Heart rate, SpO2, respiratory rate and systolic BP are required for an estimate (at least one each in the last {catalog.requiredWindowHours} h).</p>}
    </fieldset>)}
    {err && <p className="dt-error" role="alert">{err}</p>}
    <div className="dt-form-actions">
      <span className="dt-muted">{invalid.length ? `${invalid.length} value${invalid.length > 1 ? "s" : ""} to correct · ` : ""}{filled.length} filled</span>
      <button type="button" className="portal-secondary" onClick={onCancel}><X size={14}/> Cancel</button>
      <button type="button" className="portal-secondary" disabled={busy || !filled.length || !!invalid.length} onClick={() => submit(false)}>Save</button>
      <button type="submit" className="portal-primary" disabled={busy || !filled.length || !!invalid.length}>{busy ? <><Loader2 size={15} className="aa-spin"/> Saving…</> : "Save and update risk"}</button>
    </div>
  </form>;
}
