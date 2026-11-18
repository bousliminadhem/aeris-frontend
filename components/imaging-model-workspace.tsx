"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClinicScene } from "./clinic-scene";
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, CircleDashed, LockKeyhole, ShieldCheck } from "lucide-react";
import { fetchImagingModelStatus, type ImagingModelStatus } from "@/lib/encounters-api";

/**
 * /doctor/ai/imaging: the connected chest X-ray model. Every figure comes from the single locked
 * evaluation on the NIH official test list (computer_vision repo, PHASE_REPORTS/PHASE_08_EVALUATION.md,
 * K5, 2026-11-15); the live status comes from Spring, which checks the worker's /ready.
 */
const STATE: Record<ImagingModelStatus["state"], { label: string; icon: typeof CircleCheck; tone: string }> = {
  READY: { label: "Connected · model ready", icon: CircleCheck, tone: "ready" },
  LOADING: { label: "Connected · model loading", icon: CircleDashed, tone: "loading" },
  UNAVAILABLE: { label: "Imaging service unavailable", icon: CircleAlert, tone: "down" },
  MISCONFIGURED: { label: "Imaging service misconfigured", icon: CircleAlert, tone: "down" },
};

const METRICS = [
  { label: "NIH official test · mean of 5 findings", value: "0.755", unit: "AUROC", note: "95% CI 0.745–0.765 · 25,596 images, 2,797 patients, opened once. Target was 0.80: not met.", warn: true },
  { label: "Edema", value: "0.83", unit: "AUROC", note: "Lower on portable AP films (0.75) than PA (0.81)" },
  { label: "Pneumothorax", value: "0.81", unit: "AUROC", note: "Sensitivity 0.98 at the validated threshold; specificity 0.27" },
  { label: "Atelectasis · Consolidation", value: "0.74 · 0.73", unit: "AUROC", note: "Just under the published range for this test set" },
  { label: "Pneumonia", value: "0.68", unit: "AUROC", note: "Weakest finding: noisy labels; the flag is barely informative (specificity 0.13)", warn: true },
  { label: "First study of a patient", value: "0.84", unit: "AUROC", note: "Exploratory: falls to 0.70 after 20+ follow-up films (long, sick stays)" },
];

/** Locked-test AUROC with 95% patient-bootstrap CI vs the published range on the same NIH official split. */
const BENCH = [
  { name: "Edema", auroc: 0.828, ci: [0.811, 0.845], lit: [0.84, 0.89] },
  { name: "Pneumothorax", auroc: 0.805, ci: [0.787, 0.823], lit: [0.82, 0.88] },
  { name: "Atelectasis", auroc: 0.738, ci: [0.724, 0.753], lit: [0.75, 0.82] },
  { name: "Consolidation", auroc: 0.727, ci: [0.711, 0.742], lit: [0.74, 0.80] },
  { name: "Pneumonia", auroc: 0.676, ci: [0.650, 0.701], lit: [0.70, 0.77] },
  { name: "Mean of 5", auroc: 0.755, ci: [0.745, 0.765], lit: [0.77, 0.83] },
];
const LO = 0.6, HI = 0.95;
const at = (v: number) => `${((v - LO) / (HI - LO)) * 100}%`;

function Benchmark() {
  return <div className="ia-bench">
    {BENCH.map(b => <div key={b.name} className="ia-bench-row">
      <span>{b.name}</span>
      <div className="ia-bench-track" role="img" aria-label={`${b.name}: AUROC ${b.auroc} (95% CI ${b.ci[0]}–${b.ci[1]}); published range ${b.lit[0]}–${b.lit[1]}`}>
        <i className="ia-bench-band" style={{ left: at(b.lit[0]), width: `calc(${at(b.lit[1])} - ${at(b.lit[0])})` }}/>
        <i className="ia-bench-ci" style={{ left: at(b.ci[0]), width: `calc(${at(b.ci[1])} - ${at(b.ci[0])})` }}/>
        <i className="ia-bench-dot" style={{ left: at(b.auroc) }}/>
      </div>
      <strong>{b.auroc.toFixed(3)}</strong>
    </div>)}
    <div className="ia-bench-axis" aria-hidden><span/><div>{[0.6, 0.7, 0.8, 0.9].map(v => <span key={v} style={{ left: at(v) }}>{v.toFixed(2)}</span>)}</div><span/></div>
    <div className="ia-bench-legend"><span><i className="ia-bench-dot-key" style={{ width: 10, height: 10, borderRadius: "50%", background: "#146f6a" }}/>Our model, NIH official test (95% CI)</span>
      <span><i style={{ width: 18, height: 10, borderRadius: 3, background: "rgba(112,211,197,.32)" }}/>Published range, same test split</span></div>
  </div>;
}

export function ImagingModelWorkspace() {
  const [status, setStatus] = useState<ImagingModelStatus | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = () => fetchImagingModelStatus().then(s => { if (alive) { setStatus(s); setFailed(false); } }).catch(() => { if (alive) setFailed(true); });
    check();
    const timer = window.setInterval(check, 20000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  const state = status ? STATE[status.state] : null;
  const StateIcon = state?.icon ?? CircleDashed;

  return <>
    <div className="model-back"><Link href="/doctor/ai"><ArrowLeft size={15}/> AI models</Link><span>Model 1 of 5</span></div>
    <div className="model-heading" style={{ "--signal-color": "#79bdad" } as React.CSSProperties}>
      <div><span className="page-eyebrow">Vision model · research prototype · connected</span><h1>Chest imaging</h1>
        <p>Reads a frontal chest radiograph and flags five findings for clinician review, with a calibrated probability, the validated threshold, quality checks and where it looked. Not a diagnosis.</p></div>
      <div className="model-orb"><ClinicScene focus="lungs" signals={false} tone="light"/></div>
    </div>
    <div className="model-status-strip">
      <span className={`aa-live aa-live-${state?.tone ?? (failed ? "down" : "loading")}`}><StateIcon size={16}/> {state ? state.label : failed ? "Status unavailable" : "Checking the imaging service…"}</span>
      <span>{status?.modelVersion ?? "aeris-cxr-m1-densenet121-ens3"}</span>
      <span>{status ? `${status.queued} stud${status.queued === 1 ? "y" : "ies"} waiting for analysis` : "Runs in the background after upload"}</span>
    </div>

    <div className="model-layout"><div className="model-main">
      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">01 / What it does</span><span className="model-tag">Frontal films only</span></div>
        <h2>Five findings per radiograph</h2>
        <p className="model-section-copy"><b>Pneumonia</b>, <b>pneumothorax</b>, <b>atelectasis</b>, <b>consolidation</b> and <b>edema</b>. Three DenseNet-121 networks, started from a CheXpert-trained model and fine-tuned on NIH ChestX-ray14, are averaged. Each probability is calibrated, then compared with a threshold fixed before the test. A quality gate refuses unusable images instead of guessing. Grad-CAM overlays show where the model looked for each flagged finding.</p>
        <div className="model-placeholder-grid">
          <div><span>Input</span><strong>PNG or JPEG, frontal PA/AP</strong></div>
          <div><span>Not analysed</span><strong>DICOM, lateral views</strong></div>
          <div><span>Run time</span><strong>About 1 s (GPU) to a few s (CPU)</strong></div>
          <div><span>Output</span><strong>Flag for review · probability · overlay</strong></div>
        </div>
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">02 / How well it works</span><span className="model-tag">Locked test</span></div>
        <h2>Useful for edema and pneumothorax, weak for pneumonia</h2>
        <Benchmark/>
        <div className="aa-metrics">{METRICS.map(m => <div key={m.label} className={`aa-metric${m.warn ? " is-warn" : ""}`}>
          <span className="aa-metric-label">{m.label}</span>
          <div className="aa-metric-value"><strong>{m.value}</strong><small>{m.unit}</small></div>
          <p>{m.note}</p>
        </div>)}</div>
        <p className="model-section-copy">Model, calibration and thresholds were frozen before the test set was opened, once. Nothing was changed after seeing the result, and nothing is re-thresholded in the platform.</p>
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">03 / Limits you must know</span><span className="model-tag">Read before use</span></div>
        <h2>How to read a result</h2>
        <ul className="model-evidence">
          <li><CircleAlert size={15}/>Thresholds catch at least 85% of cases on held-out data: several findings are often flagged at once, and most flags are false alarms.</li>
          <li><CircleAlert size={15}/>&ldquo;Not flagged&rdquo; is never reassurance, and the model never reports &ldquo;normal&rdquo;.</li>
          <li><CircleAlert size={15}/>Weaker on portable (AP) films and on patients with long hospital stays; part of the edema signal may be the film type itself.</li>
          <li><CircleAlert size={15}/>Trained and tested on one US hospital (NIH, 1992–2015) with report-mined labels; not validated elsewhere.</li>
          <li><CircleAlert size={15}/>The overlay explains the score; it is not a localisation of disease and was not reviewed by radiologists.</li>
        </ul>
      </section>
    </div>
    <aside className="model-aside">
      <section className="model-panel"><span className="page-eyebrow">Use it</span><h2>From film to review</h2>
        <ol className="model-steps">{["Open an encounter and choose the Imaging tab", "Attach a frontal PNG or JPEG and set the view position", "The analysis runs in the background; the card updates by itself", "Read the original first, then the flags, then the overlay"].map((step, i) =>
          <li key={step}><span>{String(i + 1).padStart(2, "0")}</span><p>{step}</p></li>)}</ol>
        <Link className="portal-primary" href="/doctor">Open an encounter <ArrowRight size={15}/></Link>
      </section>
      <section className="model-panel"><span className="page-eyebrow">Evidence contract</span><h2>Kept with every result</h2>
        <ul className="model-evidence">{["Original study, shown first", "Model and preprocessing versions, run time", "Per-finding probability and validated threshold", "Quality flags, or the reason for abstaining", "Input file hash and the full model answer", "Overlays of flagged findings, stored and audited"].map(item => <li key={item}><ShieldCheck size={15}/>{item}</li>)}</ul>
      </section>
      <div className="model-safety"><LockKeyhole size={18}/><p>Research prototype trained on public research data. A clinician verifies every result against the original image. Never for real patient care.</p></div>
    </aside></div>
    <div className="model-next"><Link href="/doctor/ai">All AI models <ArrowRight size={16}/></Link></div>
  </>;
}
