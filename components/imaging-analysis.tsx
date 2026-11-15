"use client";

import { useState } from "react";
import { AiLoader } from "./ai-loader";
import { AlertTriangle, ChevronRight, CircleDashed, Eye, EyeOff, Info, RotateCcw, ScanLine, ShieldCheck } from "lucide-react";
import { overlayUrl, type ImagingAnalysis, type ImagingFinding, type ImagingRow } from "@/lib/encounters-api";

/**
 * Chest X-ray analysis UI (CXR worker, via Spring only). Source first: the original study is shown
 * before any model output, and the model focus overlay is off until the clinician turns it on.
 * Wording rules: a flag is "for review", never a diagnosis; nothing reads as "normal"; thresholds are
 * shown as validated and never re-thresholded here.
 */

const TARGETS = ["Pneumonia", "Pneumothorax", "Atelectasis", "Consolidation", "Edema"] as const;
const QA_TEXT: Record<string, string> = {
  decode_failed: "the file could not be read as an image",
  near_uniform: "almost no contrast: no anatomy can be assessed",
  small_in_frame: "small image inside a large black frame",
  black_frame: "black border frame (collimation or padding)",
  colour_image: "colour image, not a native radiograph",
  transparency: "image contains transparency",
  low_resolution: "low resolution",
  non_square: "non-square image, padded to a square",
  frontal_view_assumed: "view not checked automatically: the model was trained on frontal (PA/AP) films only",
};

export const isImagingPending = (a?: ImagingAnalysis | null) => !!a && (a.status === "QUEUED" || a.status === "PROCESSING");
const pct = (p: number) => (p < 0.001 ? "< 0.1%" : `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`);
/** Log scale 0.1% → 100%: calibrated probabilities and validated thresholds are small (0.5–5%). */
const logPos = (p: number) => Math.max(0, Math.min(100, ((Math.log10(Math.max(p, 0.001)) + 3) / 3) * 100));

function StatusLine({ analysis, skipped, view }: { analysis?: ImagingAnalysis | null; skipped?: string | null; view: "doctor" | "nurse" }) {
  let tone = "idle", text = "Not analysed";
  if (skipped) text = "Not sent to the model";
  else if (analysis?.status === "QUEUED") { tone = "live"; text = "Queued"; }
  else if (analysis?.status === "PROCESSING") { tone = "live"; text = "Analysing"; }
  else if (analysis?.status === "COMPLETED") { tone = "done"; text = view === "doctor" && analysis.latencyMs ? `Analysed in ${(analysis.latencyMs / 1000).toFixed(1)} s` : "Analysed"; }
  else if (analysis?.status === "ABSTAINED") { tone = "warn"; text = "Not analysable"; }
  else if (analysis?.status === "FAILED") { tone = "warn"; text = analysis.errorCode === "WORKER_UNAVAILABLE" ? "Service unavailable" : "Analysis failed"; }
  return <span className={`rec-status rec-status-${tone}`}><i aria-hidden/>{text}</span>;
}

function FindingRow({ f }: { f: ImagingFinding }) {
  const flagged = f.label === "positive";
  return <div className={`ia-finding${flagged ? " is-flagged" : ""}`}>
    <div className="ia-finding-head"><strong>{f.name}</strong><span className="ia-flag">{flagged ? "Flagged for review" : "Not flagged"}</span></div>
    <div className="ia-meter" role="img" aria-label={`${f.name}: calibrated probability ${pct(f.probability)}${f.threshold != null ? `, validated threshold ${pct(f.threshold)}` : ""}`}>
      <i style={{ width: `${logPos(f.probability)}%` }}/>
      {f.threshold != null && <b style={{ left: `${logPos(f.threshold)}%` }}/>}
    </div>
    <div className="ia-meter-axis" aria-hidden><span>0.1%</span><span>1%</span><span>10%</span><span>100%</span></div>
    <span className="ia-values">Probability {pct(f.probability)}{f.threshold != null && <> · threshold {pct(f.threshold)}</>}</span>
  </div>;
}

/** Result under one chest study. `view="nurse"` shows status and the summary line only. */
export function ImagingAnalysisCard({ analysis, skipped, view, onRetry, busy }: {
  analysis?: ImagingAnalysis | null; skipped?: string | null; view: "doctor" | "nurse"; onRetry?: () => void; busy?: boolean;
}) {
  const footer = <div className="aa-foot"><ShieldCheck size={14}/><span>Flags a frontal chest radiograph for clinician review; not a diagnosis. Research prototype: a clinician must review.</span>{analysis?.modelVersion && <code>{analysis.modelVersion}</code>}</div>;
  const retry = (label: string) => view === "doctor" && onRetry
    ? <button type="button" className="aa-retry" onClick={onRetry} disabled={busy}><RotateCcw size={14}/>{busy ? "Queuing…" : label}</button> : null;

  if (skipped) return <p className="aa-note"><Info size={16}/>{skipped === "LATERAL_VIEW"
    ? "Lateral views are outside the chest X-ray model's intended use; inspect the original."
    : "DICOM studies are not analysed by this model version. Attach a PNG or JPEG export to analyse it."}</p>;

  if (!analysis) return <div className="aa-note-row"><p className="aa-note"><CircleDashed size={16}/>Not analysed. This study was attached before the chest X-ray model was connected</p>{retry("Analyse now")}</div>;

  if (isImagingPending(analysis)) return <AiLoader compact kind="lungs" model="Chest X-ray model" since={analysis.requestedAt}
    title={analysis.status === "QUEUED" ? "Waiting for the imaging service" : "Analysing the chest radiograph"}
    detail={<>Usually a few seconds on this server. You can keep working; this updates by itself.</>}
    steps={["Checks image quality and refuses unusable films", "Runs three DenseNet-121 models and averages them", "Calibrates each finding and compares it with its validated threshold", "Draws where the model looked for each flagged finding"]}/>;

  if (analysis.status === "FAILED") {
    const unavailable = analysis.errorCode === "WORKER_UNAVAILABLE";
    return <div className="aa-alert" role="status"><AlertTriangle size={16}/>
      <div><strong>{unavailable ? "Imaging analysis is currently unavailable. Review the original image." : `Analysis failed${view === "doctor" && analysis.errorMessage ? `: ${analysis.errorMessage}` : "."}`}</strong>
        <p>{view === "nurse" ? "The treating doctor can retry the analysis." : "The study is saved. A retry queues a new job; this one stays in the history."}</p></div>
      {retry("Retry analysis")}</div>;
  }

  if (view === "nurse") return <div className="aa-result">
    <p className={`aa-summary${analysis.status === "ABSTAINED" ? " is-warn" : ""}`}>{analysis.summaryText}</p>{footer}
  </div>;

  const flags = analysis.qualityFlags ?? [];
  if (analysis.status === "ABSTAINED") {
    const reasons = flags.filter(q => q.severity === "abstain").map(q => QA_TEXT[q.code] ?? q.message);
    return <div className="aa-result">
      <div className="aa-alert" role="status"><AlertTriangle size={16}/><div>
        <strong>Image not analysable{reasons.length ? `: ${reasons.join(", ")}` : ""}.</strong>
        <p>The model declines rather than guess. No finding is reported for an image it could not analyse.</p></div></div>
      {footer}
    </div>;
  }

  const findings = TARGETS.map(t => (analysis.findings ?? []).find(f => f.name === t)).filter((f): f is ImagingFinding => !!f);
  const warnings = flags.filter(q => q.severity === "warning");
  return <div className="aa-result">
    <p className="aa-summary">{analysis.summaryText}</p>
    <div className="ia-findings">{findings.map(f => <FindingRow key={f.name} f={f}/>)}</div>
    {warnings.length > 0 && <ul className="ia-qa">{warnings.map(q => <li key={q.code}><AlertTriangle size={13}/>{QA_TEXT[q.code] ?? q.message}</li>)}</ul>}
    <details className="aa-details"><summary><ChevronRight size={14}/>Provenance and quality</summary>
      <dl>
        {analysis.latencyMs != null && <div><dt>Run time</dt><dd>{(analysis.latencyMs / 1000).toFixed(1)} s</dd></div>}
        {analysis.preprocessingVersion && <div><dt>Preprocessing</dt><dd><code>{analysis.preprocessingVersion}</code></dd></div>}
        {analysis.inputSha256 && <div><dt>Input hash</dt><dd><code>{analysis.inputSha256.slice(0, 12)}</code></dd></div>}
        {flags.filter(q => q.severity === "info").map(q => <div key={q.code}><dt>Note</dt><dd>{QA_TEXT[q.code] ?? q.message}</dd></div>)}
      </dl>
      <p>Probabilities are calibrated on held-out data (log scale above). Each flag uses its validated threshold, set to catch at least 85% of cases: expect false alarms. Nothing is re-thresholded here.</p>
    </details>
    {footer}
  </div>;
}

/** Original study with the optional model focus overlay. The overlay is off by default (source first). */
function StudyFigure({ img, src, analysis }: { img: ImagingRow; src: string; analysis?: ImagingAnalysis | null }) {
  const overlays = (analysis?.status === "COMPLETED" ? analysis.overlays ?? [] : []).filter(o => o.available && o.path);
  const [show, setShow] = useState(false);
  const [finding, setFinding] = useState<string | null>(null);
  const [opacity, setOpacity] = useState(60);
  const current = overlays.find(o => o.finding === finding) ?? overlays[0];
  const viewable = img.content_type === "image/jpeg" || img.content_type === "image/png";
  if (!viewable) return <div className="enc-media-fallback"><ScanLine size={26}/><span>{img.content_type} — open the file externally</span><a href={src} target="_blank" rel="noreferrer">Open file</a></div>;
  return <div className="ia-figure-wrap">
    <div className="ia-figure">
      <img src={src} alt={`Chest imaging study #${img.id}`}/>
      {show && current?.path && <img className="ia-overlay" src={overlayUrl(current.path)} alt="" aria-hidden style={{ opacity: opacity / 100 }}/>}
    </div>
    {overlays.length > 0 && <div className="ia-overlay-bar">
      <button type="button" className={`ia-toggle${show ? " is-on" : ""}`} onClick={() => setShow(v => !v)} aria-pressed={show}>
        {show ? <EyeOff size={14}/> : <Eye size={14}/>}{show ? "Hide model focus" : "Show model focus"}</button>
      {show && <>
        {overlays.length > 1 && <div className="ia-chips" role="group" aria-label="Overlay for finding">{overlays.map(o =>
          <button key={o.finding} type="button" className={o.finding === current?.finding ? "is-on" : undefined} onClick={() => setFinding(o.finding)}>{o.finding}</button>)}</div>}
        <label className="ia-opacity">Opacity<input type="range" min={10} max={100} value={opacity} onChange={e => setOpacity(Number(e.target.value))}/></label>
      </>}
      <small>Where the model looked for {current?.finding ?? "the flagged finding"} (Grad-CAM). It explains the score; it does not localise disease.</small>
    </div>}
  </div>;
}

/** One chest study: what and when, its status, the original (with optional overlay), then the analysis. */
export function ImagingStudyCard({ img, src, view, onRetry, busy }: {
  img: ImagingRow; src: string; view: "doctor" | "nurse"; onRetry?: () => void; busy?: boolean;
}) {
  return <article className="enc-media rec ia-study">
    <header className="rec-head">
      <div className="rec-title"><h3>{img.original_name ?? "Chest imaging study"}</h3>
        <p>{img.modality}{img.view_position ? ` · ${img.view_position}` : ""} · {img.acquired_at ? new Date(img.acquired_at).toLocaleDateString("en") : "acquisition date not set"}</p>
        {img.note && <small>{img.note}</small>}</div>
      <StatusLine analysis={img.analysis} skipped={img.analysisSkipped} view={view}/>
    </header>
    <StudyFigure img={img} src={src} analysis={view === "doctor" ? img.analysis : null}/>
    <ImagingAnalysisCard analysis={img.analysis} skipped={img.analysisSkipped} view={view} onRetry={onRetry} busy={busy}/>
  </article>;
}
