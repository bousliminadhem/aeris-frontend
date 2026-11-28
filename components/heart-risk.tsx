"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { AiLoader } from "./ai-loader";
import { AlertTriangle, ArrowRight, ChevronRight, Info, Loader2, RotateCcw } from "lucide-react";
import {
  ApiError, assessHeartRisk, errorMessage, getHeartRisk, getHeartRiskHistory, nurseGetHeartRisk, simulateHeartRisk,
  type HeartRiskAssessment, type HeartRiskInputs,
} from "@/lib/encounters-api";

/**
 * Cardiac risk estimate (heart-risk-logreg-v2). Clinician view: form, result card and
 * history; nurse view: the latest result only. Wording follows
 * docs/engineering/HEART_RISK_WORKER_INTEGRATION.md §6: an estimate for clinician review,
 * never a verdict; thresholds are references pending clinical sign-off; no green styling.
 */

type Field = keyof HeartRiskInputs;
const MMOL_TO_MG = 38.67;

const LABEL: Record<Field, string> = {
  age: "Age", sex: "Sex", chest_pain_type: "Chest-pain type", resting_bp_mmhg: "Resting blood pressure",
  cholesterol_mg_dl: "Cholesterol", fasting_blood_sugar_over_120: "Fasting blood sugar over 120 mg/dL", resting_ecg: "Resting ECG",
  max_heart_rate_bpm: "Maximum heart rate", st_depression_mm: "ST depression", st_slope: "ST slope", exercise_angina: "Angina on exercise",
};
const UNIT: Partial<Record<Field, string>> = { age: "years", resting_bp_mmhg: "mmHg", cholesterol_mg_dl: "mg/dL", max_heart_rate_bpm: "bpm", st_depression_mm: "mm" };
/** The worker's accepted ranges (spec §3.2); outside them it abstains. */
const RANGE: Partial<Record<Field, [number, number]>> = {
  age: [18, 100], resting_bp_mmhg: [70, 250], cholesterol_mg_dl: [80, 700], max_heart_rate_bpm: [60, 220], st_depression_mm: [-3, 7],
};
const CHOICES = {
  sex: [["female", "Female"], ["male", "Male"]],
  chest_pain_type: [["typical_angina", "Typical angina"], ["atypical_angina", "Atypical angina"], ["non_anginal", "Non-anginal pain"], ["asymptomatic", "Asymptomatic (no chest pain)"]],
  resting_ecg: [["normal", "Unremarkable"], ["st_t_abnormality", "ST-T abnormality"], ["lv_hypertrophy", "Left ventricular hypertrophy"]],
  st_slope: [["upsloping", "Upsloping"], ["flat", "Flat"], ["downsloping", "Downsloping"]],
} as const;
const EXERCISE: Field[] = ["max_heart_rate_bpm", "st_depression_mm", "st_slope", "exercise_angina"];

const fieldName = (f: string) => (LABEL[f as Field] ?? f.replaceAll("_", " ")).toLowerCase();
const choiceLabel = (f: Field, v: unknown) => (CHOICES as Record<string, readonly (readonly [string, string])[]>)[f]?.find(([k]) => k === v)?.[1];
function valueText(f: Field, v: unknown): string {
  if (v === null || v === undefined) return "not recorded";
  if (typeof v === "boolean") return v ? "yes" : "no";
  const choice = choiceLabel(f, v);
  if (choice) return choice.toLowerCase();
  if (typeof v === "number") return `${f === "cholesterol_mg_dl" ? Math.round(v) : Math.round(v * 10) / 10} ${UNIT[f] ?? ""}`.trim();
  return String(v);
}
/** One decimal at most: 16.4 %, 96 %. */
export function percent(p: number) {
  const v = Math.round(p * 1000) / 10;
  return `${Number.isInteger(v) ? v : v.toFixed(1)} %`;
}
const pctOf = (t: number) => `${Math.round(t * 100)} %`;
const when = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleString("en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

/** The position sentence, worded exactly as spec §6. */
function position(p: number, t: { screening: number; confirmatory: number }) {
  if (p >= t.confirmatory) return `Above the confirmatory reference (${pctOf(t.confirmatory)}); consider cardiology assessment per local protocol.`;
  if (p < t.screening) return `Below the screening reference (${pctOf(t.screening)}).`;
  return `Between the screening reference (${pctOf(t.screening)}) and the confirmatory reference (${pctOf(t.confirmatory)}).`;
}

/** "MISSING_REQUIRED:age", "OUT_OF_RANGE:cholesterol_mg_dl (allowed 80-700)" → a sentence and the field. */
function reason(code: string): { field: Field | null; text: string } {
  const [kind, rest = ""] = code.split(":");
  const field = rest.split(" ")[0] as Field;
  const known = field in LABEL ? field : null;
  const name = known ? fieldName(known) : rest;
  if (kind === "MISSING_REQUIRED") return { field: known, text: `${name} is missing` };
  if (kind === "OUT_OF_RANGE") {
    const r = known && RANGE[known];
    return { field: known, text: `${name} is outside the range the model accepts${r ? ` (${r[0]}–${r[1]} ${UNIT[known] ?? ""})`.replace(" )", ")") : ""}` };
  }
  if (kind === "UNKNOWN_VALUE") return { field: known, text: `${name} has a value the model does not accept` };
  return { field: known, text: code.toLowerCase().replaceAll("_", " ") };
}

// ------------------------------------------------------------------ form state

type Tri = "" | "yes" | "no";
type FormState = {
  age: string; sex: string; chest_pain_type: string; resting_bp_mmhg: string; cholesterol: string; cholUnit: "mg" | "mmol";
  fasting: Tri; resting_ecg: string; max_heart_rate_bpm: string; st_depression_mm: string; st_slope: string; exercise_angina: Tri;
};
const EMPTY: FormState = { age: "", sex: "", chest_pain_type: "", resting_bp_mmhg: "", cholesterol: "", cholUnit: "mg", fasting: "", resting_ecg: "", max_heart_rate_bpm: "", st_depression_mm: "", st_slope: "", exercise_angina: "" };

function ageYears(birthDate: string | null | undefined): string {
  if (!birthDate) return "";
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return "";
  const now = new Date();
  let y = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) y--;
  return y > 0 ? String(y) : "";
}
const num = (s: string) => { const t = s.trim().replace(",", "."); if (t === "") return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };
const tri = (t: Tri) => t === "" ? null : t === "yes";
const fromTri = (b: boolean | null | undefined): Tri => b === true ? "yes" : b === false ? "no" : "";
const str = (v: unknown) => v === null || v === undefined ? "" : String(v);

/** Form → worker body. Blank and "Unknown" are null, never a default. */
function toInputs(f: FormState): HeartRiskInputs {
  const chol = num(f.cholesterol);
  return {
    age: num(f.age), sex: (f.sex || null) as HeartRiskInputs["sex"], chest_pain_type: (f.chest_pain_type || null) as HeartRiskInputs["chest_pain_type"],
    resting_bp_mmhg: num(f.resting_bp_mmhg),
    cholesterol_mg_dl: chol === null || Number.isNaN(chol) ? chol : f.cholUnit === "mmol" ? Math.round(chol * MMOL_TO_MG * 10) / 10 : chol,
    fasting_blood_sugar_over_120: tri(f.fasting), resting_ecg: (f.resting_ecg || null) as HeartRiskInputs["resting_ecg"],
    max_heart_rate_bpm: num(f.max_heart_rate_bpm), st_depression_mm: num(f.st_depression_mm),
    st_slope: (f.st_slope || null) as HeartRiskInputs["st_slope"], exercise_angina: tri(f.exercise_angina),
  };
}
function fromInputs(i: Partial<HeartRiskInputs>): FormState {
  return { ...EMPTY, age: str(i.age), sex: str(i.sex), chest_pain_type: str(i.chest_pain_type), resting_bp_mmhg: str(i.resting_bp_mmhg),
    cholesterol: str(i.cholesterol_mg_dl), fasting: fromTri(i.fasting_blood_sugar_over_120), resting_ecg: str(i.resting_ecg),
    max_heart_rate_bpm: str(i.max_heart_rate_bpm), st_depression_mm: str(i.st_depression_mm), st_slope: str(i.st_slope), exercise_angina: fromTri(i.exercise_angina) };
}
/** Inline range problems; they warn but do not block (the worker then abstains and names them). */
function problems(f: FormState): Partial<Record<Field, string>> {
  const out: Partial<Record<Field, string>> = {};
  const inputs = toInputs(f);
  for (const field of Object.keys(RANGE) as Field[]) {
    const v = inputs[field] as number | null;
    if (v === null) continue;
    const [lo, hi] = RANGE[field]!;
    if (Number.isNaN(v)) out[field] = "Enter a number.";
    else if (v < lo || v > hi) out[field] = field === "cholesterol_mg_dl" && f.cholUnit === "mmol"
      ? `Allowed ${(lo / MMOL_TO_MG).toFixed(1)}–${(hi / MMOL_TO_MG).toFixed(1)} mmol/L. Check the unit.`
      : `Allowed ${lo}–${hi} ${UNIT[field]}.`;
  }
  return out;
}

// --------------------------------------------------------------- clinician panel

type Local = { kind: "running" } | { kind: "error"; message: string; unavailable: boolean };

export function HeartRiskPanel({ encounterId, birthDate, readOnly }: { encounterId: number; birthDate: string | null; readOnly?: boolean }) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [exerciseOpen, setExerciseOpen] = useState(false);
  const [latest, setLatest] = useState<HeartRiskAssessment | null>(null);
  const [history, setHistory] = useState<HeartRiskAssessment[]>([]);
  const [viewing, setViewing] = useState<number | null>(null);
  const [local, setLocal] = useState<Local | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [allHistory, setAllHistory] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoError, setDemoError] = useState("");

  const refreshHistory = useCallback(() => getHeartRiskHistory(encounterId).then(setHistory).catch(() => undefined), [encounterId]);
  useEffect(() => {
    let alive = true;
    getHeartRisk(encounterId).then(a => {
      if (!alive) return;
      setLatest(a);
      // Start from what was sent last time, so a re-run is an edit; otherwise prefill age from the birth date.
      const f = a?.inputs && !a.simulated ? fromInputs(a.inputs) : { ...EMPTY, age: ageYears(birthDate) };
      setForm(f);
      setExerciseOpen(!a?.simulated && EXERCISE.some(k => a?.inputs?.[k] !== null && a?.inputs?.[k] !== undefined));
      setLoaded(true);
    }).catch(e => { if (alive) { setLocal({ kind: "error", message: errorMessage(e), unavailable: true }); setForm({ ...EMPTY, age: ageYears(birthDate) }); setLoaded(true); } });
    refreshHistory();
    return () => { alive = false; };
  }, [encounterId, birthDate, refreshHistory]);

  const issues = useMemo(() => problems(form), [form]);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm(f => ({ ...f, [k]: v }));
  const cholSent = toInputs(form).cholesterol_mg_dl;

  async function estimate() {
    setLocal({ kind: "running" });
    setViewing(null);
    try {
      const a = await assessHeartRisk(encounterId, toInputs(form));
      setLatest(a);
      setLocal(null);
      refreshHistory();
    } catch (e) {
      setLocal({ kind: "error", message: errorMessage(e), unavailable: e instanceof ApiError && e.isUnavailable });
    }
  }
  async function loadDemo(preset: "ELEVATED" | "LOWER") {
    setDemoBusy(true); setDemoError(""); setViewing(null);
    try {
      const assessment = await simulateHeartRisk(encounterId, preset);
      setLatest(assessment);
      refreshHistory();
    } catch (e) {
      setDemoError(errorMessage(e, "Could not load the synthetic demo."));
    } finally {
      setDemoBusy(false);
    }
  }
  function focusField(f: Field) {
    if (EXERCISE.includes(f)) setExerciseOpen(true);
    window.setTimeout(() => { const el = document.getElementById(`hr-${f}`); el?.scrollIntoView({ block: "center", behavior: "smooth" }); el?.focus({ preventScroll: true }); }, 60);
  }

  const shown = viewing !== null ? history.find(h => h.jobId === viewing) ?? null : latest;
  const earlier = history.filter(h => h.jobId !== latest?.jobId);

  return <section className="hr content-panel" aria-labelledby="hr-title">
    <header className="hr-head">
      <div><span className="page-eyebrow">Cardiac risk · research model · for clinician review</span><h2 id="hr-title">Cardiac risk</h2>
        <p>Estimated probability of coronary artery disease on angiography, from routine clinical values. Leave anything not measured blank: it is never filled with a default.</p>
        {!readOnly && <div className="hr-sim-controls"><strong>Demo only · synthetic examples, not this patient’s assessment</strong><div>
          <button type="button" className="portal-secondary" disabled={demoBusy} onClick={() => void loadDemo("ELEVATED")}>{demoBusy ? "Loading…" : "Load higher-score example"}</button>
          <button type="button" className="portal-secondary" disabled={demoBusy} onClick={() => void loadDemo("LOWER")}>{demoBusy ? "Loading…" : "Load lower-score example"}</button>
        </div>{demoError && <small role="alert">{demoError}</small>}</div>}</div>
      <Link className="hr-about" href="/doctor/ai/vitals">About this model <ArrowRight size={14}/></Link>
    </header>

    <div className="hr-grid">
      <form className="hr-form" onSubmit={e => { e.preventDefault(); if (!readOnly) estimate(); }} noValidate>
        <fieldset disabled={readOnly || local?.kind === "running" || !loaded}>
          <div className="hr-fields">
            <NumberField field="age" value={form.age} onChange={v => set("age", v)} issue={issues.age} hint={birthDate ? "From the birth date; edit if needed" : undefined}/>
            <SelectField field="sex" value={form.sex} onChange={v => set("sex", v)}/>
            <SelectField field="chest_pain_type" value={form.chest_pain_type} onChange={v => set("chest_pain_type", v)} wide/>
            <NumberField field="resting_bp_mmhg" value={form.resting_bp_mmhg} onChange={v => set("resting_bp_mmhg", v)} issue={issues.resting_bp_mmhg} label="Resting systolic BP"/>
            <div className="hr-field">
              <label htmlFor="hr-cholesterol_mg_dl">Total cholesterol</label>
              <div className="hr-unit-row">
                <input id="hr-cholesterol_mg_dl" type="number" inputMode="decimal" step="any" value={form.cholesterol} onChange={e => set("cholesterol", e.target.value)} placeholder="Not recorded" aria-invalid={!!issues.cholesterol_mg_dl} aria-describedby="hr-chol-hint"/>
                <div className="hr-seg" role="radiogroup" aria-label="Cholesterol unit">
                  {(["mg", "mmol"] as const).map(u => <button type="button" key={u} role="radio" aria-checked={form.cholUnit === u} className={form.cholUnit === u ? "is-on" : ""} onClick={() => set("cholUnit", u)}>{u === "mg" ? "mg/dL" : "mmol/L"}</button>)}
                </div>
              </div>
              <small id="hr-chol-hint" className={issues.cholesterol_mg_dl ? "hr-issue" : ""}>{issues.cholesterol_mg_dl ?? (form.cholUnit === "mmol" && cholSent !== null && !Number.isNaN(cholSent) ? `Sent as ${cholSent} mg/dL (× ${MMOL_TO_MG})` : "")}</small>
            </div>
            <TriField field="fasting_blood_sugar_over_120" value={form.fasting} onChange={v => set("fasting", v)} label="Fasting sugar over 120 mg/dL"/>
            <SelectField field="resting_ecg" value={form.resting_ecg} onChange={v => set("resting_ecg", v)} wide/>
          </div>

          <details className="hr-exercise" open={exerciseOpen} onToggle={e => setExerciseOpen((e.target as HTMLDetailsElement).open)}>
            <summary><ChevronRight size={15}/> Exercise stress test (optional)<span>With max heart rate, ST depression and exercise angina, the clinic model is used</span></summary>
            <div className="hr-fields">
              <NumberField field="max_heart_rate_bpm" value={form.max_heart_rate_bpm} onChange={v => set("max_heart_rate_bpm", v)} issue={issues.max_heart_rate_bpm}/>
              <NumberField field="st_depression_mm" value={form.st_depression_mm} onChange={v => set("st_depression_mm", v)} issue={issues.st_depression_mm} step="0.1"/>
              <SelectField field="st_slope" value={form.st_slope} onChange={v => set("st_slope", v)}/>
              <TriField field="exercise_angina" value={form.exercise_angina} onChange={v => set("exercise_angina", v)}/>
            </div>
          </details>

          <div className="hr-actions">
            <button className="portal-primary" type="submit">{local?.kind === "running" ? <><Loader2 size={16} className="aa-spin"/> Estimating…</> : "Estimate cardiac risk"}</button>
            <p>{readOnly ? "This encounter is closed. Reopen it to run a new estimate." : Object.keys(issues).length
              ? `${Object.keys(issues).length} value${Object.keys(issues).length > 1 ? "s are" : " is"} outside the model's range: the model will not estimate until corrected.`
              : "Age, sex and chest-pain type are needed. Each run is stored as a new, unchangeable record."}</p>
          </div>
        </fieldset>
      </form>

      <div className="hr-side">
        {local?.kind === "running" ? <AiLoader compact kind="heart" model="Cardiac risk model" title="Estimating" detail="The cardiac risk service usually answers in under a second." steps={["Checks every value against the accepted range", "Chooses the clinic or intake model from what was recorded", "Computes one probability and what moved it"]}/>
          : local?.kind === "error" ? <div className="aa-alert"><AlertTriangle size={18}/><div><strong>{local.unavailable ? "Cardiac risk service unavailable" : "The estimate could not run"}</strong><p>{local.message}</p></div>
            {!readOnly && <button type="button" className="aa-retry" onClick={estimate}><RotateCcw size={14}/> Try again</button>}</div>
          : !loaded ? <div className="aa-pending"><div><Loader2 size={16} className="aa-spin"/><strong>Loading</strong></div></div>
          : shown ? <>
              {viewing !== null && <p className="hr-viewing">Showing an earlier estimate from {when(shown.completedAt ?? shown.requestedAt)}. <button type="button" onClick={() => setViewing(null)}>Back to latest</button></p>}
              <HeartRiskResult a={shown} view="doctor" onRetry={readOnly ? undefined : estimate} onField={focusField}/>
            </>
          : <div className="hr-empty"><Info size={16}/><p>No estimate yet for this encounter. Enter the values you have and choose <b>Estimate cardiac risk</b>.</p></div>}

        {earlier.length > 0 && <div className="hr-history">
          <h3>Earlier estimates</h3>
          <ol>{(allHistory ? earlier : earlier.slice(0, 5)).map(h => <li key={h.jobId}>
            <button type="button" className={viewing === h.jobId ? "is-current" : ""} onClick={() => setViewing(viewing === h.jobId ? null : h.jobId)}>
              <span className="hr-history-when">{when(h.completedAt ?? h.requestedAt)}</span>
              <span className="hr-history-what">{h.status === "COMPLETED" && h.probability != null ? percent(h.probability) : h.status === "ABSTAINED" ? "Not estimated" : h.status === "FAILED" ? "Did not run" : "Running"}</span>
              <span className="hr-history-model">{h.simulated ? "SIMULATED DEMO" : h.profile === "clinic" ? "Clinic model" : h.profile === "intake" ? "Intake model" : "—"}{h.requestedBy ? ` · ${h.requestedBy}` : ""}</span>
            </button></li>)}</ol>
          {earlier.length > 5 && <button type="button" className="hr-history-more" onClick={() => setAllHistory(v => !v)}>{allHistory ? "Show fewer" : `Show all ${earlier.length}`}</button>}
        </div>}
      </div>
    </div>
  </section>;
}

function FieldShell({ field, label, issue, hint, wide, children }: { field: Field; label?: string; issue?: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return <div className={`hr-field${wide ? " is-wide" : ""}`}>
    <label htmlFor={`hr-${field}`}>{label ?? LABEL[field]}{UNIT[field] && field !== "age" ? <span> · {UNIT[field]}</span> : null}</label>
    {children}
    <small id={`hr-${field}-hint`} className={issue ? "hr-issue" : ""}>{issue ?? hint ?? ""}</small>
  </div>;
}
function NumberField({ field, value, onChange, issue, hint, label, step = "1" }: { field: Field; value: string; onChange: (v: string) => void; issue?: string; hint?: string; label?: string; step?: string }) {
  return <FieldShell field={field} label={label} issue={issue} hint={hint}>
    <input id={`hr-${field}`} type="number" inputMode="decimal" step={step} value={value} onChange={e => onChange(e.target.value)} placeholder="Not recorded" aria-invalid={!!issue} aria-describedby={`hr-${field}-hint`}/>
  </FieldShell>;
}
function SelectField({ field, value, onChange, wide }: { field: keyof typeof CHOICES; value: string; onChange: (v: string) => void; wide?: boolean }) {
  return <FieldShell field={field} wide={wide}>
    <select id={`hr-${field}`} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">Unknown / not recorded</option>
      {CHOICES[field].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  </FieldShell>;
}
function TriField({ field, value, onChange, label }: { field: Field; value: Tri; onChange: (v: Tri) => void; label?: string }) {
  return <FieldShell field={field} label={label}>
    <div className="hr-seg hr-seg-3" role="radiogroup" id={`hr-${field}`} tabIndex={-1} aria-label={label ?? LABEL[field]}>
      {([["yes", "Yes"], ["no", "No"], ["", "Unknown"]] as const).map(([k, l]) => <button type="button" key={l} role="radio" aria-checked={value === k} className={value === k ? "is-on" : ""} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  </FieldShell>;
}

// -------------------------------------------------------------------- result

export function HeartRiskResult({ a, view, onRetry, onField }: { a: HeartRiskAssessment; view: "doctor" | "nurse"; onRetry?: () => void; onField?: (f: Field) => void }) {
  if (a.status === "PROCESSING") return <AiLoader compact kind="heart" model="Cardiac risk model" title="Estimating" since={a.requestedAt} steps={["Checks every value against the accepted range", "Chooses the clinic or intake model from what was recorded", "Computes one probability and what moved it"]}/>;

  if (a.status === "FAILED") {
    const unavailable = a.errorCode === "WORKER_UNAVAILABLE" || a.errorCode === "INTERRUPTED";
    return <div className="aa-alert"><AlertTriangle size={18}/><div>
      <strong>{unavailable ? "Cardiac risk service unavailable" : "The estimate could not run"}</strong>
      <p>{view === "doctor" ? a.errorMessage ?? "No estimate was produced." : "No estimate was produced. The treating doctor can run it again."}</p>
      <p className="hr-meta">{when(a.completedAt ?? a.requestedAt)}</p></div>
      {view === "doctor" && onRetry && a.retryable !== false && <button type="button" className="aa-retry" onClick={onRetry}><RotateCcw size={14}/> Try again</button>}
    </div>;
  }

  if (a.status === "ABSTAINED") {
    const reasons = (a.abstainReasons ?? []).map(reason);
    return <div className="hr-result">
      <div className="aa-alert"><Info size={18}/><div>
        {reasons.length === 1 ? <strong>Not enough information to estimate: {reasons[0].text}.</strong> : <strong>Not enough information to estimate:</strong>}
        {reasons.length > 1 && <ul className="hr-reasons">{reasons.map(r => <li key={r.text}>{r.text}{view === "doctor" && r.field && onField ? <> · <button type="button" onClick={() => onField(r.field!)}>Go to {fieldName(r.field)}</button></> : null}</li>)}</ul>}
        {reasons.length === 1 && view === "doctor" && reasons[0].field && onField && <p><button type="button" className="hr-link" onClick={() => onField(reasons[0].field!)}>Go to {fieldName(reasons[0].field)}</button>{a.abstainReasons?.[0]?.startsWith("OUT_OF_RANGE") ? " and check the value and its unit." : " and enter it."}</p>}
      </div></div>
      <Foot a={a}/>
    </div>;
  }

  const p = a.probability ?? 0;
  const t = a.thresholds ?? { screening: 0.2, confirmatory: 0.45, status: "pending clinical sign-off" };
  const woman = a.sex === "female" && p < t.confirmatory;
  const factors = (a.contributions ?? []).slice(0, 5);
  const max = Math.max(...factors.map(f => Math.abs(f.log_odds)), 0.01);
  const imputed = (a.imputedInputs ?? []).map(fieldName);
  const ignored = (a.ignoredInputs ?? []).map(fieldName);

  return <div className="hr-result">
    {a.simulated && <div className="hr-caveat" role="note"><AlertTriangle size={16}/><p><b>SIMULATED DEMO ONLY.</b> No cardiac-risk model ran. This fabricated example does not describe the patient or provide a real risk estimate.</p></div>}
    <div className="hr-estimate">
      <span className="hr-estimate-label">{a.simulated ? "Synthetic example score · not a probability estimate" : "Estimated probability of coronary artery disease"}</span>
      <div className="hr-estimate-row"><strong>{percent(p)}</strong><span>{a.simulated ? "Illustrative demo value only." : "For clinician review."}</span></div>
      {!a.simulated && <><Scale p={p} t={t}/><p className="hr-position">{position(p, t)}</p><p className="hr-signoff">Reference thresholds pending clinical sign-off.</p></>}
    </div>

    {!a.simulated && woman && <div className="hr-caveat" role="note"><AlertTriangle size={16}/><p><b>This model detects fewer women with disease at the {pctOf(t.confirmatory)} reference.</b> Interpret an estimate below it with care for this patient.</p></div>}

    <dl className="hr-facts">
      {a.simulated
        ? <><div><dt>Demo preset</dt><dd>{a.simulationPreset === "ELEVATED" ? "Higher-score example" : "Lower-score example"}</dd></div><div><dt>Data source</dt><dd>Fabricated example values; not patient data</dd></div></>
        : <><div><dt>Model used</dt><dd>{a.profile === "clinic" ? "Clinic model, includes exercise test" : "Intake model, no exercise test values"}</dd></div>
          <div><dt>Not recorded, typical value used</dt><dd>{imputed.length ? imputed.join(", ") : "None: every value the model uses was recorded"}</dd></div>
          {ignored.length > 0 && <div><dt>Recorded but not used by this model</dt><dd>{ignored.join(", ")}</dd></div>}</>}
    </dl>

    {a.simulated && a.inputs && <div className="hr-factors"><h4>Synthetic example input values</h4><dl className="hr-facts">{(Object.keys(LABEL) as Field[]).map(field => <div key={field}><dt>{LABEL[field]}</dt><dd>{valueText(field, a.inputs?.[field])}{UNIT[field] && a.inputs?.[field] != null ? ` ${UNIT[field]}` : ""}</dd></div>)}</dl></div>}

    {view === "doctor" && factors.length > 0 && <div className="hr-factors">
      <h4>What moved the estimate</h4>
      <ul>{factors.map(f => <li key={f.input} className={f.direction === "raises" ? "is-up" : "is-down"}>
        <span className="hr-factor-name">{f.imputed ? `${LABEL[f.input]}: not recorded, typical value used` : `${LABEL[f.input]}: ${valueText(f.input, f.value)}`}</span>
        <span className="hr-factor-bar" aria-hidden><i style={{ width: `${Math.max(4, Math.abs(f.log_odds) / max * 100)}%` }}/></span>
        <span className="hr-factor-dir">{f.direction === "raises" ? "Raises" : "Lowers"}</span>
      </li>)}</ul>
      <p>Relative to an average patient in the training data. These describe the model&rsquo;s arithmetic, not causes.</p>
    </div>}

    {(a.caveats?.length ?? 0) > 0 && <details className="aa-details">
      <summary><ChevronRight size={14}/> Caveats ({a.caveats!.length})</summary>
      <ul className="hr-caveats">{a.caveats!.map(c => <li key={c}>{c}</li>)}</ul>
    </details>}
    <Foot a={a}/>
  </div>;
}

function Scale({ p, t }: { p: number; t: { screening: number; confirmatory: number } }) {
  const at = (x: number) => `${Math.min(100, Math.max(0, x * 100))}%`;
  return <div className="hr-scale" role="img" aria-label={`${percent(p)} on a scale from 0 to 100 %, with the screening reference at ${pctOf(t.screening)} and the confirmatory reference at ${pctOf(t.confirmatory)}`}>
    <div className="hr-scale-track"><i style={{ width: at(p) }}/><b className="hr-tick" style={{ left: at(t.screening) }}/><b className="hr-tick" style={{ left: at(t.confirmatory) }}/><em style={{ left: at(p) }}/></div>
    <div className="hr-scale-labels" aria-hidden><span style={{ left: at(t.screening) }}>Screening<em> reference</em> {pctOf(t.screening)}</span><span style={{ left: at(t.confirmatory) }}>Confirmatory<em> reference</em> {pctOf(t.confirmatory)}</span></div>
  </div>;
}

function Foot({ a }: { a: HeartRiskAssessment }) {
  return <footer className="aa-foot"><span>{a.simulated ? "SIMULATED DEMO ONLY · no model ran; not patient evidence." : "Advisory estimate for clinician review. Research prototype; never shown to patients."}</span>
    <code>{a.modelVersion}</code><span className="hr-when">{when(a.completedAt ?? a.requestedAt)}{a.requestedBy ? ` · ${a.requestedBy}` : ""}</span></footer>;
}

// ----------------------------------------------------------------- nurse card

/** Read-only latest estimate for the nursing chart. Nurses cannot run one. */
export function HeartRiskNurseCard({ encounterId }: { encounterId: number }) {
  const [a, setA] = useState<HeartRiskAssessment | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    nurseGetHeartRisk(encounterId).then(r => { if (alive) setA(r); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [encounterId]);
  return <section className="hr hr-nurse care-panel">
    <span className="page-eyebrow">Cardiac risk · read-only</span><h3>Cardiac risk estimate</h3>
    {failed ? <p className="care-empty">The estimate could not be loaded.</p>
      : a === undefined ? <p className="care-empty">Loading…</p>
      : a === null ? <p className="care-empty">No cardiac risk estimate has been run by the treating doctor.</p>
      : <HeartRiskResult a={a} view="nurse"/>}
  </section>;
}
