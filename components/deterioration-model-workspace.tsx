"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClinicScene } from "./clinic-scene";
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, CircleDashed, LockKeyhole, ShieldCheck } from "lucide-react";
import { fetchDeteriorationModel, type DeteriorationModel, type EvalFigures } from "@/lib/deterioration-api";

/**
 * /doctor/ai/deterioration: the connected deterioration early-warning model. The figures are
 * read at runtime from the worker's pre-registered set B report (through Spring), never typed
 * in here; the live status comes from Spring, which checks the worker's /ready.
 */
const STATE: Record<DeteriorationModel["state"], { label: string; icon: typeof CircleCheck; tone: string }> = {
  READY: { label: "Connected · model ready", icon: CircleCheck, tone: "ready" },
  LOADING: { label: "Connected · model loading", icon: CircleDashed, tone: "loading" },
  UNAVAILABLE: { label: "Deterioration service unavailable", icon: CircleAlert, tone: "down" },
  MISCONFIGURED: { label: "Deterioration service misconfigured", icon: CircleAlert, tone: "down" },
};
const f3 = (x: number | null | undefined) => x === undefined || x === null ? "—" : x.toFixed(3);
const f2 = (x: number | null | undefined) => x === undefined || x === null ? "—" : x.toFixed(2);
const pc = (x: number | null | undefined) => x === undefined || x === null ? "—" : `${x.toFixed(1)} %`;
const ci = (c: [number, number] | undefined) => c ? ` [${f3(c[0])}, ${f3(c[1])}]` : "";

export function DeteriorationModelWorkspace() {
  const [status, setStatus] = useState<DeteriorationModel | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = () => fetchDeteriorationModel().then(s => { if (alive) { setStatus(s); setFailed(false); } }).catch(() => { if (alive) setFailed(true); });
    check();
    const timer = window.setInterval(check, 20000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  const state = status ? STATE[status.state] : null;
  const StateIcon = state?.icon ?? CircleDashed;
  const ev = status?.evaluation ?? null;
  const m = ev?.model, n = ev?.news2_lite ?? undefined;
  const row = (k: string, get: (e: EvalFigures) => string): [string, string, string] => [k, m ? get(m) : "—", n ? get(n) : "—"];
  const rows: [string, string, string][] = m ? [
    row("AUROC [95 % CI]", e => `${f3(e.auroc)}${ci(e.auroc_ci)}`),
    row("AUPRC (prevalence " + pc((ev?.prevalence ?? 0) * 100) + ")", e => f3(e.auprc)),
    row("Calibration slope", e => f2(e.cal_slope)),
    row("Septic patients warned within 24 h", e => pc(e.warned_in_24h_pct)),
    row("Median warning lead time", e => e.median_lead_time_h === null ? "—" : `${e.median_lead_time_h} h`),
    row("Non-septic patients with a false alarm", e => pc(e.non_septic_false_alarm_pct)),
    row("Alarms per patient-day", e => f2(e.flags_per_patient_day)),
    row("Alarms followed by sepsis", e => pc(e.precision_of_flags_pct)),
  ] : [];

  return <>
    <div className="model-back"><Link href="/doctor/ai"><ArrowLeft size={15}/> AI models</Link><span>Model 5 of 5</span></div>
    <div className="model-heading" style={{ "--signal-color": "#c0533f" } as React.CSSProperties}>
      <div><span className="page-eyebrow">Time-series model · research prototype · connected</span><h1>Deterioration early warning</h1>
        <p>Estimates the probability that a patient meets sepsis criteria within the next 6 hours, from the hourly vital signs and lab results already recorded in the encounter. An advisory estimate for the doctor; nurses see the band only, patients never see it.</p></div>
      <div className="model-orb"><ClinicScene focus="heart" signals={false} tone="light"/></div>
    </div>
    <div className="model-status-strip">
      <span className={`aa-live aa-live-${state?.tone ?? (failed ? "down" : "loading")}`}><StateIcon size={16}/> {state ? state.label : failed ? "Status unavailable" : "Checking the deterioration service…"}</span>
      <span>{status?.modelVersion ?? "Model version unknown"}</span>
      <span>{status ? `${status.estimates} estimate${status.estimates === 1 ? "" : "s"} recorded · answers in milliseconds` : "Runs when a doctor asks"}</span>
    </div>

    <div className="model-layout"><div className="model-main">
      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">01 / What it does</span><span className="model-tag">Doctor: full · nurse: band</span></div>
        <h2>One probability, explained, over time</h2>
        <p className="model-section-copy">Gradient-boosted trees (LightGBM) over 127 trend features: latest value, change over 6 and 12 hours, variability and time since each lab was measured. It returns a calibrated probability, a band, the factors that raised or lowered it, and which inputs were missing. Every estimate is kept, so the doctor sees how the risk evolved.</p>
        <div className="model-placeholder-grid">
          <div><span>Inputs</span><strong>7 vital signs + 13 lab results + age + sex</strong></div>
          <div><span>Horizon</span><strong>Sepsis criteria within 6 h</strong></div>
          <div><span>Alarm threshold</span><strong>{status?.threshold ? `${(status.threshold * 100).toFixed(1)} %` : "—"} (budget: at most 2 alarms per patient-day) · {status?.thresholdStatus ?? "pending clinical sign-off"}</strong></div>
          <div><span>Declines when</span><strong>No heart rate, SpO2, respiratory rate or systolic BP in 12 h, or under 14</strong></div>
        </div>
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">02 / Data</span><span className="model-tag">Public research data</span></div>
        <h2>Two ICUs, 40,000 stays</h2>
        <p className="model-section-copy">PhysioNet / Computing in Cardiology Challenge 2019 (CC-BY 4.0): de-identified hourly ICU records from two US hospitals, labelled with Sepsis-3 onset. Trained on hospital A only (5 patient-level folds); hospital B was locked away and scored once, after the analysis plan was committed.</p>
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">03 / How well it works</span><span className="model-tag">Locked test, scored once</span></div>
        <h2>On a hospital it never saw</h2>
        {rows.length ? <div className="hr-perf"><table>
          <thead><tr><th scope="col"></th><th scope="col">This model</th><th scope="col">NEWS2-lite score</th></tr></thead>
          <tbody>{rows.map(([k, a, b]) => <tr key={k}><th scope="row">{k}</th><td>{a}</td><td>{b}</td></tr>)}</tbody>
        </table></div> : <p className="model-section-copy">{failed ? "The figures could not be loaded." : status ? "The evaluation report is not readable on this server, so no figures are shown." : "Loading the published figures…"}</p>}
        {ev?.development_auroc ? <p className="model-section-copy">On the training hospital (cross-validation) the AUROC was {f3(ev.development_auroc)}: some performance is lost when moving to a new hospital, which is why a site should check it locally first.</p> : null}
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">04 / Known weaknesses</span><span className="model-tag">Read before use</span></div>
        <h2>Where it is less reliable</h2>
        <ul className="model-evidence">
          <li><CircleAlert size={15}/>Most alarms are not followed by sepsis: an alarm asks for a look, not a diagnosis.</li>
          <li><CircleAlert size={15}/>About half of septic patients are not warned within 24 h: a low band never rules sepsis out.</li>
          <li><CircleAlert size={15}/>With vital signs only and no labs, it transfers poorly to a new hospital; record labs when available.</li>
          <li><CircleAlert size={15}/>Trained on ICU adults: not validated for wards, emergency triage or children.</li>
          <li><CircleAlert size={15}/>Factors describe the model&rsquo;s arithmetic, not causes.</li>
        </ul>
      </section>
    </div>
    <aside className="model-aside">
      <section className="model-panel"><span className="page-eyebrow">Intended use</span><h2>A second look, earlier</h2>
        <p className="model-section-copy">Helps a doctor notice a patient who may be heading towards sepsis, so they review sooner. Not for diagnosis, treatment decisions or display to patients.</p>
        <ol className="model-steps">{["Nurse or doctor records vitals and labs (Record measurements)", "Choose Save and update risk", "Doctor reads the chart, factors and missing inputs", "Accept or reject with a comment, then decide"].map((step, i) =>
          <li key={step}><span>{String(i + 1).padStart(2, "0")}</span><p>{step}</p></li>)}</ol>
        <Link className="portal-primary" href="/doctor">Open an encounter <ArrowRight size={15}/></Link>
      </section>
      <section className="model-panel"><span className="page-eyebrow">Evidence contract</span><h2>Kept with every estimate</h2>
        <ul className="model-evidence">{["The exact timestamped values sent, no names or identifiers", "The full model answer, unchanged", "Model version and input hash", "Who ran it and when, in the audit log", "The doctor's review and comment"].map(item => <li key={item}><ShieldCheck size={15}/>{item}</li>)}</ul>
      </section>
      <div className="model-safety"><LockKeyhole size={18}/><p>Research prototype trained on public data. A clinician reviews every estimate. Never shown to patients, never for real patient care.</p></div>
    </aside></div>
    <div className="model-next"><Link href="/doctor/ai">All AI models <ArrowRight size={16}/></Link></div>
  </>;
}
