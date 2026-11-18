"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClinicScene } from "./clinic-scene";
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, CircleDashed, LockKeyhole, ShieldCheck } from "lucide-react";
import { fetchHeartRiskModel, type HeartRiskModel } from "@/lib/encounters-api";

/**
 * /doctor/ai/vitals: the connected cardiac risk model. Every figure on this page is
 * read at runtime from the model package manifest (served by Spring), never typed in
 * here; the live status comes from Spring, which checks the worker's /ready.
 */
const STATE: Record<HeartRiskModel["state"], { label: string; icon: typeof CircleCheck; tone: string }> = {
  READY: { label: "Connected · model ready", icon: CircleCheck, tone: "ready" },
  LOADING: { label: "Connected · model loading", icon: CircleDashed, tone: "loading" },
  UNAVAILABLE: { label: "Cardiac risk service unavailable", icon: CircleAlert, tone: "down" },
  MISCONFIGURED: { label: "Cardiac risk service misconfigured", icon: CircleAlert, tone: "down" },
};
const f2 = (x: number | undefined) => x === undefined || x === null ? "—" : x.toFixed(2);
const f3 = (x: number | undefined) => x === undefined || x === null ? "—" : x.toFixed(3);
const ci = (c: [number, number] | undefined) => c ? `[${f3(c[0])}, ${f3(c[1])}]` : "";
const pct = (x: number) => `${Math.round(x * 100)} %`;
/** Manifest fairness flags use training vocabulary; say them in plain words. */
function flag(s: string) {
  return s.replace(/^sex=Female: sensitivity@0\.45 ([\d.]+) is > 0\.1 below pooled ([\d.]+)$/, "Women: at the 45 % reference it detects fewer with disease (sensitivity $1 vs $2 overall).")
    .replace(/^age_band=<45: sensitivity@0\.45 ([\d.]+) is > 0\.1 below pooled ([\d.]+)$/, "Under 45: at the 45 % reference it detects fewer with disease (sensitivity $1 vs $2 overall).")
    .replace(/^site=(.+): AUROC ([\d.]+) < ([\d.]+)$/, "$1-like populations: weaker ranking (AUROC $2, below the $3 floor).");
}

export function HeartRiskModelWorkspace() {
  const [status, setStatus] = useState<HeartRiskModel | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = () => fetchHeartRiskModel().then(s => { if (alive) { setStatus(s); setFailed(false); } }).catch(() => { if (alive) setFailed(true); });
    check();
    const timer = window.setInterval(check, 20000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  const state = status ? STATE[status.state] : null;
  const StateIcon = state?.icon ?? CircleDashed;
  const m = status?.manifest ?? null;
  const c = m?.profiles.clinic, i = m?.profiles.intake;
  const op = (p: typeof c, t: number) => p?.test_once.operating_points.find(o => Math.abs(o.threshold - t) < 1e-9);
  const conf = m?.thresholds.confirmatory ?? 0.45;
  const count = (p: typeof c) => p ? p.inputs.numeric.length + p.inputs.categorical.length : 0;
  const rows: [string, string, string][] = c && i ? [
    ["Inputs", `${count(c)} (needs exercise test)`, `${count(i)}`],
    ["AUROC, development cross-validation [95 % CI]", `${f3(c.development_oof.auroc)} ${ci(c.development_oof.auroc_ci)}`, `${f3(i.development_oof.auroc)} ${ci(i.development_oof.auroc_ci)}`],
    ["AUROC, unseen hospital (leave-one-site-out)", f3(c.development_oof.loso_auroc), f3(i.development_oof.loso_auroc)],
    [`AUROC, held-out test (scored once) [95 % CI]`, `${f3(c.test_once.auroc)} ${ci(c.test_once.auroc_ci)}`, `${f3(i.test_once.auroc)} ${ci(i.test_once.auroc_ci)}`],
    [`Test sensitivity / specificity at ${pct(conf)}`, `${f2(op(c, conf)?.sensitivity)} / ${f2(op(c, conf)?.specificity)}`, `${f2(op(i, conf)?.sensitivity)} / ${f2(op(i, conf)?.specificity)}`],
    [`Test sensitivity / specificity at ${pct(m!.thresholds.screening)}`, `${f2(op(c, m!.thresholds.screening)?.sensitivity)} / ${f2(op(c, m!.thresholds.screening)?.specificity)}`, `${f2(op(i, m!.thresholds.screening)?.sensitivity)} / ${f2(op(i, m!.thresholds.screening)?.specificity)}`],
    ["Calibration slope (development)", f2(c.development_oof.calibration_slope), f2(i.development_oof.calibration_slope)],
  ] : [];
  const flags = m ? [...(c?.fairness_flags_dev ?? []).map(f => `Clinic model · ${flag(f)}`), ...(i?.fairness_flags_dev ?? []).map(f => `Intake model · ${flag(f)}`)] : [];

  return <>
    <div className="model-back"><Link href="/doctor/ai"><ArrowLeft size={15}/> AI models</Link><span>Model 4 of 5</span></div>
    <div className="model-heading" style={{ "--signal-color": "#d3aa85" } as React.CSSProperties}>
      <div><span className="page-eyebrow">Tabular model · research prototype · connected</span><h1>Cardiac risk</h1>
        <p>Estimates the probability that coronary artery disease would be found on angiography, from up to eleven routine clinical values. An advisory estimate for the clinician, never shown to patients.</p></div>
      <div className="model-orb"><ClinicScene focus="heart" signals={false} tone="light"/></div>
    </div>
    <div className="model-status-strip">
      <span className={`aa-live aa-live-${state?.tone ?? (failed ? "down" : "loading")}`}><StateIcon size={16}/> {state ? state.label : failed ? "Status unavailable" : "Checking the cardiac risk service…"}</span>
      <span>{status?.modelVersion ?? m?.model_version ?? "Model version unknown"}</span>
      <span>{status ? `${status.assessments} assessment${status.assessments === 1 ? "" : "s"} recorded · answers in milliseconds` : "Runs inside the request"}</span>
    </div>

    <div className="model-layout"><div className="model-main">
      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">01 / What it does</span><span className="model-tag">Clinician only</span></div>
        <h2>One probability, explained</h2>
        <p className="model-section-copy">Logistic regression. It returns a probability, where that sits against two reference thresholds, and an exact breakdown of which values raised or lowered it. Two variants are chosen automatically: the <b>clinic model</b> when maximum heart rate, ST depression and exercise angina from a stress test are all given, otherwise the <b>intake model</b>. Without age, sex or chest-pain type, or with a value outside the accepted range, it declines to estimate and says why. A value left blank is filled with a typical value and always listed.</p>
        <div className="model-placeholder-grid">
          <div><span>Clinic model</span><strong>{c ? `${count(c)} inputs, with exercise test` : "—"}</strong></div>
          <div><span>Intake model</span><strong>{i ? `${count(i)} inputs` : "—"}</strong></div>
          <div><span>Reference thresholds</span><strong>{m ? `${pct(m.thresholds.screening)} screening · ${pct(m.thresholds.confirmatory)} confirmatory` : "—"}</strong></div>
          <div><span>Threshold status</span><strong>{m ? m.thresholds.status.replace(/^./, s => s.toUpperCase()) : "—"}</strong></div>
        </div>
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">02 / Data</span><span className="model-tag">Public research data</span></div>
        <h2>Four hospitals, 1980s angiography</h2>
        <p className="model-section-copy">{m ? <>UCI Heart Disease: {m.training_rows} adults referred for coronary angiography at four hospitals (Cleveland, Budapest, Zurich and Basel, VA Long Beach). {pct(m.training_prevalence)} had disease, far more than in a general clinic, so in a lower-risk population the true probability is lower than shown. {m.algorithm}.</> : "The model manifest is not readable on this server, so the data summary is not shown."}</p>
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">03 / How well it works</span><span className="model-tag">From the model manifest</span></div>
        <h2>Ranking and calibration</h2>
        {rows.length ? <div className="hr-perf"><table>
          <thead><tr><th scope="col"></th><th scope="col">Clinic model</th><th scope="col">Intake model</th></tr></thead>
          <tbody>{rows.map(([k, a, b]) => <tr key={k}><th scope="row">{k}</th><td>{a}</td><td>{b}</td></tr>)}</tbody>
        </table></div> : <p className="model-section-copy">{failed ? "The figures could not be loaded." : status ? "The model manifest is not readable on this server, so no figures are shown." : "Loading the published figures…"}</p>}
        <p className="model-section-copy">The thresholds are references, not validated cut-offs: they are {m?.thresholds.status ?? "pending clinical sign-off"}.</p>
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">04 / Known weaknesses</span><span className="model-tag">Read before use</span></div>
        <h2>Where it is less reliable</h2>
        <ul className="model-evidence">
          {flags.map(f => <li key={f}><CircleAlert size={15}/>{f}</li>)}
          <li><CircleAlert size={15}/>Trained on patients already referred for angiography: in a lower-risk population its probabilities run high.</li>
          <li><CircleAlert size={15}/>Contributions describe the model&rsquo;s arithmetic, not causes.</li>
          <li><CircleAlert size={15}/>A new site should check calibration locally before relying on it.</li>
        </ul>
      </section>
    </div>
    <aside className="model-aside">
      <section className="model-panel"><span className="page-eyebrow">Intended use</span><h2>Support a referral decision</h2>
        <p className="model-section-copy">Helps a doctor decide whether a breathless patient needs a cardiac work-up. Not for ruling disease out, emergency triage, children, treatment decisions or display to patients.</p>
        <ol className="model-steps">{["Open an encounter and choose the Vitals tab", "Enter the values you have; leave the rest blank", "Choose Estimate cardiac risk", "Read the factors and caveats, then decide"].map((step, n) =>
          <li key={step}><span>{String(n + 1).padStart(2, "0")}</span><p>{step}</p></li>)}</ol>
        <Link className="portal-primary" href="/doctor">Open an encounter <ArrowRight size={15}/></Link>
      </section>
      <section className="model-panel"><span className="page-eyebrow">Evidence contract</span><h2>Kept with every estimate</h2>
        <ul className="model-evidence">{["The exact values sent, blanks as blanks", "The full model answer, unchanged", "Model version, model-file and input hashes", "Who ran it and when, in the audit log", "Every earlier estimate; nothing is overwritten"].map(item => <li key={item}><ShieldCheck size={15}/>{item}</li>)}</ul>
      </section>
      <div className="model-safety"><LockKeyhole size={18}/><p>Research prototype trained on public data. A clinician reviews every estimate. Never shown to patients, never for real patient care.</p></div>
    </aside></div>
    <div className="model-next"><Link href="/doctor/ai">All AI models <ArrowRight size={16}/></Link></div>
  </>;
}
