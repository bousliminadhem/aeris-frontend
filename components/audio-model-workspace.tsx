"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClinicScene } from "./clinic-scene";
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, CircleDashed, LockKeyhole, ShieldCheck } from "lucide-react";
import { fetchAudioModelStatus, type AudioModelStatus } from "@/lib/encounters-api";

/**
 * /doctor/ai/audio: the connected lung-sound model. Every number below comes from
 * the model card (AI/RespiratoryAudio/reports/MODEL_CARD.md) and the integration
 * brief; the live status comes from Spring, which checks the worker's /ready.
 */
const STATE: Record<AudioModelStatus["state"], { label: string; icon: typeof CircleCheck; tone: string }> = {
  READY: { label: "Connected · model ready", icon: CircleCheck, tone: "ready" },
  LOADING: { label: "Connected · model loading", icon: CircleDashed, tone: "loading" },
  UNAVAILABLE: { label: "Audio service unavailable", icon: CircleAlert, tone: "down" },
  MISCONFIGURED: { label: "Audio service misconfigured", icon: CircleAlert, tone: "down" },
};

const METRICS = [
  { label: "External hospital · abnormal vs normal", value: "0.876", unit: "AUROC", note: "95% CI 0.799–0.937 · Jordan, Littmann 3200, 111 patients, opened once" },
  { label: "Wheezes · external test", value: "0.88", unit: "AUROC", note: "Sensitivity 0.86" },
  { label: "Crackles · external test", value: "0.15", unit: "sensitivity", note: "AUROC 0.67: it misses most crackles", warn: true },
  { label: "ICBHI 2017 · cross-validation", value: "0.591", unit: "ICBHI score", note: "95% CI 0.546–0.643 · recording AUROC wheezes 0.89, crackles 0.61 · 77 patients, 4,025 breath cycles" },
];

export function AudioModelWorkspace() {
  const [status, setStatus] = useState<AudioModelStatus | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = () => fetchAudioModelStatus().then(s => { if (alive) { setStatus(s); setFailed(false); } }).catch(() => { if (alive) setFailed(true); });
    check();
    const timer = window.setInterval(check, 20000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  const state = status ? STATE[status.state] : null;
  const StateIcon = state?.icon ?? CircleDashed;

  return <>
    <div className="model-back"><Link href="/doctor/ai"><ArrowLeft size={15}/> AI models</Link><span>Model 3 of 5</span></div>
    <div className="model-heading" style={{ "--signal-color": "#c6accc" } as React.CSSProperties}>
      <div><span className="page-eyebrow">Audio model · research prototype · connected</span><h1>Lung sounds</h1>
        <p>Listens to a lung-sound recording and reports whether it heard wheezes or crackles, and where. Acoustic observation for clinician review: not a diagnosis.</p></div>
      <div className="model-orb"><ClinicScene focus="lungs" signals={false} tone="light"/></div>
    </div>
    <div className="model-status-strip">
      <span className={`aa-live aa-live-${state?.tone ?? (failed ? "down" : "loading")}`}><StateIcon size={16}/> {state ? state.label : failed ? "Status unavailable" : "Checking the audio service…"}</span>
      <span>{status?.modelVersion ?? "respiratory-audio-ast-b2-foldens-v2"}</span>
      <span>{status ? `${status.queued} recording${status.queued === 1 ? "" : "s"} waiting for analysis` : "Runs in the background after upload"}</span>
    </div>

    <div className="model-layout"><div className="model-main">
      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">01 / What it does</span><span className="model-tag">Lung sounds only</span></div>
        <h2>Two questions per recording</h2>
        <p className="model-section-copy">Are there <b>wheezes</b>? Are there <b>crackles</b>? The model cuts the recording into 2.5-second windows, scores each one, and marks the windows on a timeline under the player. Five Audio Spectrogram Transformer models are averaged and calibrated. Voice recordings are never sent to it, and speech transcription is a separate model that is not connected.</p>
        <div className="model-placeholder-grid">
          <div><span>Input</span><strong>WAV, MP3; M4A/WebM converted</strong></div>
          <div><span>Length</span><strong>Up to 3 minutes</strong></div>
          <div><span>Run time</span><strong>About 30–40 s on this server (CPU)</strong></div>
          <div><span>Output</span><strong>Yes / no / cannot rule out</strong></div>
        </div>
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">02 / How well it works</span><span className="model-tag">Validation</span></div>
        <h2>Good at wheezes, weak at crackles</h2>
        <div className="aa-metrics">{METRICS.map(m => <div key={m.label} className={`aa-metric${m.warn ? " is-warn" : ""}`}>
          <span className="aa-metric-label">{m.label}</span>
          <div className="aa-metric-value"><strong>{m.value}</strong><small>{m.unit}</small></div>
          <p>{m.note}</p>
        </div>)}</div>
        <p className="model-section-copy">Thresholds were chosen on cross-validation only and are applied exactly as validated. Nothing is re-thresholded in the platform.</p>
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">03 / Limits you must know</span><span className="model-tag">Read before use</span></div>
        <h2>How to read a result</h2>
        <ul className="model-evidence">
          <li><CircleAlert size={15}/>&ldquo;No crackles detected&rdquo; is never reassurance: the model misses many crackles.</li>
          <li><CircleAlert size={15}/>On the Littmann 3200 a crackle negative is reported as &ldquo;cannot rule out&rdquo;.</li>
          <li><CircleAlert size={15}/>The stethoscope changes the result. Unlisted stethoscopes are not validated: interpret with extra care.</li>
          <li><CircleAlert size={15}/>Quiet, clipped, silent, too short or low-rate recordings are refused as &ldquo;not analysable&rdquo;: re-record.</li>
          <li><CircleAlert size={15}/>It names sounds, never a disease. No result reaches a patient without your release.</li>
        </ul>
      </section>
    </div>
    <aside className="model-aside">
      <section className="model-panel"><span className="page-eyebrow">Use it</span><h2>From recording to review</h2>
        <ol className="model-steps">{["Open an encounter and choose the Audio tab", "Pick the stethoscope, then attach the lung-sound file", "The analysis runs in the background; the card updates by itself", "Listen to the windows the timeline marks, then decide"].map((step, i) =>
          <li key={step}><span>{String(i + 1).padStart(2, "0")}</span><p>{step}</p></li>)}</ol>
        <Link className="portal-primary" href="/doctor">Open an encounter <ArrowRight size={15}/></Link>
      </section>
      <section className="model-panel"><span className="page-eyebrow">Evidence contract</span><h2>Kept with every result</h2>
        <ul className="model-evidence">{["Original playable recording", "Model version and run time", "Stethoscope and whether it was validated", "Signal quality: sample rate and length", "Input file hash and the full model answer"].map(item => <li key={item}><ShieldCheck size={15}/>{item}</li>)}</ul>
      </section>
      <div className="model-safety"><LockKeyhole size={18}/><p>Research prototype trained on public research data. A clinician verifies every result against the recording. Never for real patient care.</p></div>
    </aside></div>
    <div className="model-next"><Link href="/doctor/ai">All AI models <ArrowRight size={16}/></Link></div>
  </>;
}
