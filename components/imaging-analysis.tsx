"use client";

import { useState } from "react";
import { AiLoader } from "./ai-loader";
import { AlertTriangle, ChevronRight, CircleDashed, Contrast, Eye, EyeOff, Info, RotateCcw, ScanLine, ShieldCheck, Sun, SunDim } from "lucide-react";
import { overlayUrl, type ImagingAnalysis, type ImagingFinding, type ImagingRow } from "@/lib/encounters-api";

/**
 * Chest X-ray analysis UI (CXR worker, via Spring only), laid out like a reading room:
 * a dark viewer for the original study (window/level, invert, opt-in model focus) beside a
 * reading panel (verdict, findings ranked by how far they sit from their validated threshold,
 * quality, provenance).
 *
 * Rules kept from the platform brief: the original comes first and the overlay is off until the
 * clinician turns it on; a flag is "for review", never a diagnosis; nothing reads as "normal";
 * thresholds are shown as validated and never re-thresholded; no fake progress.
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
  frontal_view_assumed: "view not checked automatically: trained on frontal (PA/AP) films only",
};

export const isImagingPending = (a?: ImagingAnalysis | null) => !!a && (a.status === "QUEUED" || a.status === "PROCESSING");
const pct = (p: number) => (p < 0.001 ? "<0.1%" : `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`);
/** Log scale 0.1% → 100%: calibrated probabilities and validated thresholds are small (0.5–5%). */
const logPos = (p: number) => Math.max(0, Math.min(100, ((Math.log10(Math.max(p, 0.001)) + 3) / 3) * 100));
const ratio = (f: ImagingFinding) => (f.threshold ? f.probability / f.threshold : 0);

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

// ------------------------------------------------------------------------------------------ viewer

type Focus = { on: boolean; finding: string | null; opacity: number };

function Viewer({ img, src, analysis, focus, setFocus }: {
  img: ImagingRow; src: string; analysis?: ImagingAnalysis | null; focus: Focus; setFocus: (f: Focus) => void;
}) {
  const [level, setLevel] = useState(100);     // brightness %
  const [width, setWidth] = useState(100);     // contrast %
  const [invert, setInvert] = useState(false);
  const overlays = (analysis?.status === "COMPLETED" ? analysis.overlays ?? [] : []).filter(o => o.available && o.path);
  const current = overlays.find(o => o.finding === focus.finding) ?? overlays[0];
  const scanning = isImagingPending(analysis);
  const viewable = img.content_type === "image/jpeg" || img.content_type === "image/png";
  const adjusted = level !== 100 || width !== 100 || invert;

  if (!viewable) return <div className="ia-viewer ia-viewer-empty"><ScanLine size={28}/><span>{img.content_type}: not viewable in the browser</span>
    <a href={src} target="_blank" rel="noreferrer">Open the original file</a></div>;

  return <div className="ia-viewer">
    <div className="ia-stage">
      <div className="ia-frame">
        <img src={src} alt={`Chest imaging study #${img.id}`} style={{ filter: `brightness(${level}%) contrast(${width}%)${invert ? " invert(1)" : ""}` }}/>
        {focus.on && current?.path && <img className="ia-heat" src={overlayUrl(current.path)} alt="" aria-hidden style={{ opacity: focus.opacity / 100 }}/>}
        {scanning && <span className="ia-sweep" aria-hidden/>}
      </div>
      <span className="ia-corner ia-tl">{img.modality}{img.view_position ? ` · ${img.view_position}` : ""}</span>
      <span className="ia-corner ia-tr">Study #{img.id}</span>
      <span className="ia-corner ia-bl">{focus.on && current ? <><i className="ia-dot"/>Model focus · {current.finding}</> : "Original"}</span>
      <span className="ia-corner ia-br">{invert ? "INV · " : ""}L {level} · W {width}</span>
    </div>
    <div className="ia-tools" role="toolbar" aria-label="Viewer tools">
      {overlays.length > 0 && <button type="button" className={`ia-pill${focus.on ? " is-on" : ""}`} aria-pressed={focus.on}
        onClick={() => setFocus({ ...focus, on: !focus.on, finding: focus.finding ?? current?.finding ?? null })}>
        {focus.on ? <EyeOff size={14}/> : <Eye size={14}/>}{focus.on ? "Hide model focus" : "Show model focus"}</button>}
      {focus.on && overlays.length > 1 && <div className="ia-seg" role="group" aria-label="Overlay for finding">{overlays.map(o =>
        <button key={o.finding} type="button" className={o.finding === current?.finding ? "is-on" : undefined}
          onClick={() => setFocus({ ...focus, finding: o.finding })}>{o.finding}</button>)}</div>}
      {focus.on && <label className="ia-slider" title="Overlay opacity"><span>Opacity</span>
        <input type="range" min={10} max={100} value={focus.opacity} onChange={e => setFocus({ ...focus, opacity: Number(e.target.value) })} aria-label="Overlay opacity"/></label>}
      <span className="ia-tools-gap"/>
      <label className="ia-slider" title="Brightness (level)"><SunDim size={14}/>
        <input type="range" min={50} max={160} value={level} onChange={e => setLevel(Number(e.target.value))} aria-label="Brightness"/></label>
      <label className="ia-slider" title="Contrast (window)"><Contrast size={14}/>
        <input type="range" min={50} max={200} value={width} onChange={e => setWidth(Number(e.target.value))} aria-label="Contrast"/></label>
      <button type="button" className={`ia-icon${invert ? " is-on" : ""}`} aria-pressed={invert} onClick={() => setInvert(v => !v)} title="Invert grey levels"><Sun size={14}/></button>
      {adjusted && <button type="button" className="ia-icon" onClick={() => { setLevel(100); setWidth(100); setInvert(false); }} title="Reset view"><RotateCcw size={14}/></button>}
    </div>
    {focus.on && current && <p className="ia-viewer-note">Where the model looked for {current.finding} (Grad-CAM). It explains the score; it does not localise disease.</p>}
  </div>;
}

// --------------------------------------------------------------------------------- reading panel

function FindingRow({ f, active, canFocus, onFocus }: { f: ImagingFinding; active: boolean; canFocus: boolean; onFocus: () => void }) {
  const flagged = f.label === "positive";
  const r = ratio(f);
  const Tag = canFocus ? "button" : "div";
  return <Tag type={canFocus ? "button" : undefined} onClick={canFocus ? onFocus : undefined}
    className={`ia-row${flagged ? " is-flagged" : ""}${active ? " is-active" : ""}${canFocus ? " is-clickable" : ""}`}
    title={canFocus ? `Show where the model looked for ${f.name}` : undefined}>
    <div className="ia-row-top">
      <span className="ia-name">{f.name}</span>
      <span className="ia-prob">{pct(f.probability)}</span>
    </div>
    <div className="ia-track" role="img" aria-label={`${f.name}: calibrated probability ${pct(f.probability)}${f.threshold != null ? `, validated threshold ${pct(f.threshold)}` : ""}`}>
      <i style={{ width: `${logPos(f.probability)}%` }}/>
      {f.threshold != null && <b style={{ left: `${logPos(f.threshold)}%` }}/>}
    </div>
    <div className="ia-row-foot">
      <span className={`ia-chip${flagged ? " is-flagged" : ""}`}>{flagged ? "Flagged for review" : "Not flagged"}</span>
      {f.threshold != null && <span className="ia-thr">{flagged ? `×${r >= 10 ? r.toFixed(0) : r.toFixed(1)} threshold` : `threshold ${pct(f.threshold)}`}</span>}
      {canFocus && <span className="ia-see">{active ? "Showing focus" : "See focus"}<ChevronRight size={12}/></span>}
    </div>
  </Tag>;
}

function ReadingPanel({ analysis, focus, setFocus, view, onRetry, busy, skipped }: {
  analysis?: ImagingAnalysis | null; focus: Focus; setFocus: (f: Focus) => void; view: "doctor" | "nurse";
  onRetry?: () => void; busy?: boolean; skipped?: string | null;
}) {
  const footer = <div className="ia-foot"><ShieldCheck size={14}/><span>Flags a frontal chest radiograph for clinician review; not a diagnosis. Research prototype.</span>{analysis?.modelVersion && <code>{analysis.modelVersion}</code>}</div>;
  const retry = (label: string) => view === "doctor" && onRetry
    ? <button type="button" className="aa-retry" onClick={onRetry} disabled={busy}><RotateCcw size={14}/>{busy ? "Queuing…" : label}</button> : null;

  if (skipped) return <div className="ia-read"><div className="ia-quiet"><Info size={18}/><div><strong>{skipped === "LATERAL_VIEW" ? "Lateral view" : "DICOM study"}: not sent to the model</strong>
    <p>{skipped === "LATERAL_VIEW" ? "Lateral views are outside the chest X-ray model's intended use. Read the original." : "This model version reads PNG or JPEG. Attach an export of the frontal view to analyse it."}</p></div></div></div>;

  if (!analysis) return <div className="ia-read"><div className="ia-quiet"><CircleDashed size={18}/><div><strong>Not analysed</strong>
    <p>This study was attached before the chest X-ray model was connected.</p></div></div>{retry("Analyse now")}</div>;

  if (isImagingPending(analysis)) return <div className="ia-read"><AiLoader compact kind="lungs" model="Chest X-ray model" since={analysis.requestedAt}
    title={analysis.status === "QUEUED" ? "Waiting for the imaging service" : "Reading the radiograph"}
    detail={<>Usually a few seconds on this server. You can keep working; this updates by itself.</>}
    steps={["Checks image quality and refuses unusable films", "Runs three DenseNet-121 models and averages them", "Calibrates each finding against its validated threshold", "Draws where the model looked for each flagged finding"]}/></div>;

  if (analysis.status === "FAILED") {
    const unavailable = analysis.errorCode === "WORKER_UNAVAILABLE";
    return <div className="ia-read"><div className="aa-alert" role="status"><AlertTriangle size={16}/>
      <div><strong>{unavailable ? "Imaging analysis is currently unavailable." : `Analysis failed${view === "doctor" && analysis.errorMessage ? `: ${analysis.errorMessage}` : "."}`}</strong>
        <p>{view === "nurse" ? "The treating doctor can retry the analysis." : "The study is saved; read the original. A retry queues a new job and this one stays in the history."}</p></div>
      {retry("Retry analysis")}</div></div>;
  }

  if (view === "nurse") return <div className="ia-read"><p className={`aa-summary${analysis.status === "ABSTAINED" ? " is-warn" : ""}`}>{analysis.summaryText}</p>{footer}</div>;

  const flags = analysis.qualityFlags ?? [];
  if (analysis.status === "ABSTAINED") {
    const reasons = flags.filter(q => q.severity === "abstain").map(q => QA_TEXT[q.code] ?? q.message);
    return <div className="ia-read">
      <div className="ia-verdict is-abstain"><span className="ia-eyebrow">Model read · declined</span>
        <h4>Image not analysable</h4><p>{reasons.length ? `${reasons.join("; ")}. ` : ""}The model declines rather than guess; no finding is reported.</p></div>
      {footer}</div>;
  }

  const findings = TARGETS.map(t => (analysis.findings ?? []).find(f => f.name === t)).filter((f): f is ImagingFinding => !!f)
    .sort((a, b) => ratio(b) - ratio(a));
  const flagged = findings.filter(f => f.label === "positive");
  const focusable = new Set((analysis.overlays ?? []).filter(o => o.available).map(o => o.finding));
  const warnings = flags.filter(q => q.severity === "warning");
  return <div className="ia-read">
    <div className={`ia-verdict${flagged.length ? " is-flagged" : ""}`}>
      <span className="ia-eyebrow">Model read · research prototype</span>
      <h4>{flagged.length ? `${flagged.length} finding${flagged.length > 1 ? "s" : ""} flagged for review` : "No target finding flagged"}</h4>
      <p>{flagged.length
        ? "Ranked by distance from the validated threshold. Thresholds are set to catch most cases, so expect false alarms."
        : "Not an assurance of normality. The five findings below stayed under their validated thresholds."}</p>
    </div>
    <div className="ia-rows">{findings.map(f => <FindingRow key={f.name} f={f} active={focus.on && focus.finding === f.name}
      canFocus={focusable.has(f.name)} onFocus={() => setFocus({ ...focus, on: true, finding: f.name })}/>)}</div>
    <div className="ia-scale" aria-hidden><span>0.1%</span><span>1%</span><span>10%</span><span>100%</span><em>calibrated probability · log scale · <b/> validated threshold</em></div>
    {warnings.length > 0 && <ul className="ia-warn">{warnings.map(q => <li key={q.code}><AlertTriangle size={13}/>{QA_TEXT[q.code] ?? q.message}</li>)}</ul>}
    <details className="ia-prov"><summary><ChevronRight size={14}/>Provenance and quality</summary>
      <dl>
        {analysis.modelVersion && <div><dt>Model</dt><dd><code>{analysis.modelVersion}</code></dd></div>}
        {analysis.preprocessingVersion && <div><dt>Preprocessing</dt><dd><code>{analysis.preprocessingVersion}</code></dd></div>}
        {analysis.latencyMs != null && <div><dt>Run time</dt><dd>{(analysis.latencyMs / 1000).toFixed(1)} s</dd></div>}
        {analysis.inputSha256 && <div><dt>Input hash</dt><dd><code>{analysis.inputSha256.slice(0, 16)}…</code></dd></div>}
        {flags.filter(q => q.severity === "info").map(q => <div key={q.code}><dt>Note</dt><dd>{QA_TEXT[q.code] ?? q.message}</dd></div>)}
      </dl>
    </details>
    {footer}
  </div>;
}

/** One chest study: header, the reading-room viewer and the reading panel, side by side when there is room. */
export function ImagingStudyCard({ img, src, view, onRetry, busy }: {
  img: ImagingRow; src: string; view: "doctor" | "nurse"; onRetry?: () => void; busy?: boolean;
}) {
  const [focus, setFocus] = useState<Focus>({ on: false, finding: null, opacity: 60 });
  const analysis = img.analysis;
  return <article className="enc-media ia-study">
    <header className="ia-head">
      <div><h3>{img.original_name ?? "Chest imaging study"}</h3>
        <p>{img.modality}{img.view_position ? ` · ${img.view_position}` : ""} · {img.acquired_at ? new Date(img.acquired_at).toLocaleDateString("en") : "acquisition date not set"}{img.note ? ` · ${img.note}` : ""}</p></div>
      <StatusLine analysis={analysis} skipped={img.analysisSkipped} view={view}/>
    </header>
    <div className="ia-body">
      <Viewer img={img} src={src} analysis={view === "doctor" ? analysis : null} focus={focus} setFocus={setFocus}/>
      <ReadingPanel analysis={analysis} focus={focus} setFocus={setFocus} view={view} onRetry={onRetry} busy={busy} skipped={img.analysisSkipped}/>
    </div>
  </article>;
}

/** Kept for callers that only need the result block (nurse lists, summaries). */
export function ImagingAnalysisCard(props: { analysis?: ImagingAnalysis | null; skipped?: string | null; view: "doctor" | "nurse"; onRetry?: () => void; busy?: boolean }) {
  const [focus, setFocus] = useState<Focus>({ on: false, finding: null, opacity: 60 });
  return <ReadingPanel {...props} focus={focus} setFocus={setFocus}/>;
}
