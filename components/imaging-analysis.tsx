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

/** Locked NIH official test (K5, configs/test_performance.json): prevalence, flag PPV, sensitivity, specificity, ECE. */
const TEST: Record<string, { prev: number; ppv: number; sens: number; spec: number }> = {
  Pneumonia: { prev: 0.0217, ppv: 0.024, sens: 0.964, spec: 0.130 },
  Pneumothorax: { prev: 0.1041, ppv: 0.135, sens: 0.980, spec: 0.269 },
  Atelectasis: { prev: 0.1281, ppv: 0.166, sens: 0.934, spec: 0.309 },
  Consolidation: { prev: 0.0709, ppv: 0.087, sens: 0.972, spec: 0.225 },
  Edema: { prev: 0.0361, ppv: 0.074, sens: 0.910, spec: 0.571 },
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

function FindingRow({ f, active, canFocus, onFocus, simulated = false }: { f: ImagingFinding; active: boolean; canFocus: boolean; onFocus: () => void; simulated?: boolean }) {
  const flagged = f.label === "positive";
  const r = ratio(f);
  const Tag = canFocus ? "button" : "div";
  return <Tag type={canFocus ? "button" : undefined} onClick={canFocus ? onFocus : undefined}
    className={`ia-row${flagged ? " is-flagged" : ""}${active ? " is-active" : ""}${canFocus ? " is-clickable" : ""}`}
    title={canFocus ? `Show where the model looked for ${f.name}` : undefined}>
    <div className="ia-row-top">
      <span className="ia-name">{f.name}</span>
      <span className="ia-prob">{simulated ? "Example " : ""}{pct(f.probability)}</span>
    </div>
    <div className="ia-track" role="img" aria-label={`${f.name}: ${simulated ? "synthetic example score" : "calibrated probability"} ${pct(f.probability)}${!simulated && f.threshold != null ? `, validated threshold ${pct(f.threshold)}` : ""}`}>
      <i style={{ width: `${logPos(f.probability)}%` }}/>
      {!simulated && f.threshold != null && <b style={{ left: `${logPos(f.threshold)}%` }}/>
      }
    </div>
    <div className="ia-row-foot">
      <span className={`ia-chip${flagged ? " is-flagged" : ""}`}>{simulated ? `Example: ${flagged ? "positive flag" : "no flag"}` : flagged ? "Flagged for review" : "Not flagged"}</span>
      {!simulated && f.threshold != null && <span className="ia-thr">{flagged ? `×${r >= 10 ? r.toFixed(0) : r.toFixed(1)} threshold` : `threshold ${pct(f.threshold)}`}</span>}
      {!simulated && TEST[f.name] && <span className="ia-thr" title="Share of images carrying this label on the NIH official test set">base rate {pct(TEST[f.name].prev)} · {(f.probability / TEST[f.name].prev).toFixed(1)}× base</span>}
      {canFocus && <span className="ia-see">{active ? "Showing focus" : "See focus"}<ChevronRight size={12}/></span>}
    </div>
  </Tag>;
}

function ReadingPanel({ analysis, focus, setFocus, view, onRetry, busy, skipped, onSimulate }: {
  analysis?: ImagingAnalysis | null; focus: Focus; setFocus: (f: Focus) => void; view: "doctor" | "nurse";
  onRetry?: () => void; busy?: boolean; skipped?: string | null;
  onSimulate?: (preset: "PNEUMONIA" | "PNEUMOTHORAX" | "CLEAR") => Promise<void>;
}) {
  const footer = <div className="ia-foot"><ShieldCheck size={14}/><span>{analysis?.simulated ? "Synthetic demo findings only; not derived from or an interpretation of this image." : "Flags a frontal chest radiograph for clinician review; not a diagnosis. Research prototype."}</span>{analysis?.modelVersion && <code>{analysis.modelVersion}</code>}</div>;
  const retry = (label: string) => view === "doctor" && onRetry
    ? <button type="button" className="aa-retry" onClick={onRetry} disabled={busy}><RotateCcw size={14}/>{busy ? "Queuing…" : label}</button> : null;

  if (skipped) return <div className="ia-read"><div className="ia-quiet"><Info size={18}/><div><strong>{skipped === "LATERAL_VIEW" ? "Lateral view" : "DICOM study"}: not sent to the model</strong>
    <p>{skipped === "LATERAL_VIEW" ? "Lateral views are outside the chest X-ray model's intended use. Read the original." : "This model version reads PNG or JPEG. Attach an export of the frontal view to analyse it."}</p></div></div></div>;

  if (!analysis) return <div className="ia-read"><div className="ia-quiet"><CircleDashed size={18}/><div><strong>Not analysed</strong>
    <p>This study was attached before the chest X-ray model was connected.</p></div></div>{retry("Analyse now")}{view === "doctor" && onSimulate && <SimulationControls onSimulate={onSimulate}/>}</div>;

  if (isImagingPending(analysis)) return <div className="ia-read"><AiLoader compact kind="lungs" model="Chest X-ray model" since={analysis.requestedAt}
    title={analysis.status === "QUEUED" ? "Waiting for the imaging service" : "Reading the radiograph"}
    detail={<>Usually a few seconds on this server. You can keep working; this updates by itself.</>}
    steps={["Checks image quality and refuses unusable films", "Runs three DenseNet-121 models and averages them", "Calibrates each finding against its validated threshold", "Draws where the model looked for each flagged finding"]}/></div>;

  if (analysis.status === "FAILED") {
    const unavailable = analysis.errorCode === "WORKER_UNAVAILABLE";
    return <div className="ia-read"><div className="aa-alert" role="status"><AlertTriangle size={16}/>
      <div><strong>{unavailable ? "Imaging analysis is currently unavailable." : `Analysis failed${view === "doctor" && analysis.errorMessage ? `: ${analysis.errorMessage}` : "."}`}</strong>
        <p>{view === "nurse" ? "The treating doctor can retry the analysis." : "The study is saved; read the original. A retry queues a new job and this one stays in the history."}</p></div>
      {retry("Retry analysis")}{view === "doctor" && onSimulate && <SimulationControls onSimulate={onSimulate}/>}</div></div>;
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
    .sort((a, b) => analysis.simulated ? b.probability - a.probability : ratio(b) - ratio(a));
  const flagged = findings.filter(f => f.label === "positive");
  const focusable = new Set((analysis.overlays ?? []).filter(o => o.available).map(o => o.finding));
  const warnings = flags.filter(q => q.severity === "warning");
  return <div className="ia-read">
    {analysis.simulated && <div className="ia-warn" role="note"><strong>SIMULATED DEMO DATA</strong> · These findings are synthetic examples, not an interpretation of this image.</div>}
    <div className={`ia-verdict${flagged.length ? " is-flagged" : ""}`}>
      <span className="ia-eyebrow">{analysis.simulated ? "Synthetic demo example" : "Model read · research prototype"}</span>
      <h4>{flagged.length ? <>Strongest signal: {flagged[0].name}</> : "No target finding flagged"}</h4>
      <p>{analysis.simulated ? "Illustrative fixture scores only. They were not generated from this image and do not describe this patient." : flagged.length
        ? `${flagged.length} of 5 findings flagged for review, strongest first. The model is tuned not to miss, so most flags are false alarms: check them on the image.`
        : "Not an assurance of normality. The five findings below stayed under their alert thresholds."}</p>
    </div>
    <div className="ia-rows">{findings.map(f => <FindingRow key={f.name} f={f} simulated={Boolean(analysis.simulated)} active={focus.on && focus.finding === f.name}
      canFocus={focusable.has(f.name)} onFocus={() => setFocus({ ...focus, on: true, finding: f.name })}/>)}</div>
    <div className="ia-scale" aria-hidden><span>0.1%</span><span>1%</span><span>10%</span><span>100%</span><em>{analysis.simulated ? "synthetic example score · not calibrated" : <>bar: model probability · <b/> alert threshold · click a flagged finding to see where the model looked</>}</em></div>
    {!analysis.simulated && <Explainer findings={findings}/>}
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


/** How to read the percentages: every figure is from the locked NIH official test (K5), never re-tuned. */
function Explainer({ findings }: { findings: ImagingFinding[] }) {
  const top = findings[0];
  const t = top ? TEST[top.name] : undefined;
  return <details className="ia-explain">
    <summary><Info size={15}/><span>How to read these percentages</span><ChevronRight size={14}/></summary>
    <div className="ia-explain-body">
      <section><h5>1 · What the percentage is</h5>
        <p>A <b>calibrated probability</b> that this image carries the finding&apos;s label, as NIH labels define it (mined from radiology reports, not confirmed by a radiologist).
          It is the mean of three DenseNet-121 networks, then rescaled by Platt calibration fitted on a held-out set of patients never used for training.</p></section>
      <section><h5>2 · Calibrated means it can be taken literally</h5>
        <p>Of all test images scored about 20%, about 20% carried the label. On the locked test the expected calibration error was 0.4 to 0.9 percentage points for four findings, and 4.5 points for pneumothorax, which is three times more frequent in that test list than in training.</p></section>
      <section><h5>3 · Compare with the base rate, not with 50%</h5>
        <p>These findings are rare, so scores rarely pass 50%. The fair reference is how common the label is: {t && top ? <>for <b>{top.name}</b>, {pct(t.prev)} of test images. A score of {pct(top.probability)} is <b>{(top.probability / t.prev).toFixed(1)}×</b> that base rate.</> : "see the base rate under each finding."}</p></section>
      <section><h5>4 · The black tick is the alert threshold</h5>
        <p>Each threshold was fixed before the test so that at least 85% of positive cases are caught. &ldquo;×15 threshold&rdquo; means the probability is 15 times that threshold. The price of catching nearly everything is many false alarms:</p>
        <table className="ia-explain-table"><thead><tr><th>Finding</th><th>Base rate</th><th>Caught (sensitivity)</th><th>Negatives cleared (specificity)</th><th>A flag is right</th></tr></thead>
          <tbody>{Object.entries(TEST).map(([name, v]) => <tr key={name}><td>{name}</td><td>{pct(v.prev)}</td><td>{Math.round(v.sens * 100)}%</td><td>{Math.round(v.spec * 100)}%</td><td>{pct(v.ppv)}</td></tr>)}</tbody></table>
        <p className="ia-explain-src">NIH ChestX-ray14 official test list: 25,596 images, 2,797 patients, evaluated once with the model frozen. &ldquo;A flag is right&rdquo; is the positive predictive value at that test&apos;s base rate; it changes with how common the finding is where the model is used.</p></section>
      <section><h5>5 · What it does not say</h5>
        <p>It is not a diagnosis and not a severity. A finding under its threshold is not ruled out. The figures hold for NIH-like frontal films only; they were not checked on another hospital.</p></section>
    </div>
  </details>;
}

/** One chest study: header, the reading-room viewer and the reading panel, side by side when there is room. */
export function ImagingStudyCard({ img, src, view, onRetry, onSimulate, busy }: {
  img: ImagingRow; src: string; view: "doctor" | "nurse"; onRetry?: () => void;
  onSimulate?: (preset: "PNEUMONIA" | "PNEUMOTHORAX" | "CLEAR") => Promise<void>; busy?: boolean;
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
      <ReadingPanel analysis={analysis} focus={focus} setFocus={setFocus} view={view} onRetry={onRetry} busy={busy} skipped={img.analysisSkipped} onSimulate={onSimulate}/>
    </div>
  </article>;
}

/** Kept for callers that only need the result block (nurse lists, summaries). */
export function ImagingAnalysisCard(props: { analysis?: ImagingAnalysis | null; skipped?: string | null; view: "doctor" | "nurse"; onRetry?: () => void; busy?: boolean }) {
  const [focus, setFocus] = useState<Focus>({ on: false, finding: null, opacity: 60 });
  return <ReadingPanel {...props} focus={focus} setFocus={setFocus}/>;
}

function SimulationControls({ onSimulate }: { onSimulate: (preset: "PNEUMONIA" | "PNEUMOTHORAX" | "CLEAR") => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (preset: "PNEUMONIA" | "PNEUMOTHORAX" | "CLEAR") => {
    setBusy(true); setError("");
    try { await onSimulate(preset); } catch (e) { setError(e instanceof Error ? e.message : "Simulation failed"); }
    finally { setBusy(false); }
  };
  return <div className="ia-sim-demo"><strong>Demo only · findings are not read from this image</strong>
    <div>{(["PNEUMONIA", "PNEUMOTHORAX", "CLEAR"] as const).map(p => <button key={p} type="button" className="portal-secondary" disabled={busy}
      onClick={() => void run(p)}>{busy ? "Saving…" : `Load ${p === "CLEAR" ? "no flags" : p.toLowerCase()} example`}</button>)}</div>
    {error && <small role="alert">{error}</small>}
  </div>;
}

// ------------------------------------------------------------------------------ imaging workspace

const VIEWS = [
  { value: "PA", label: "PA", hint: "Frontal, standing" },
  { value: "AP", label: "AP", hint: "Frontal, bedside" },
  { value: "LATERAL", label: "Lateral", hint: "Side view · not analysed" },
] as const;

function studyBadge(img: ImagingRow): { tone: string; text: string } {
  const a = img.analysis;
  if (img.analysisSkipped) return { tone: "idle", text: img.analysisSkipped === "LATERAL_VIEW" ? "Lateral · not analysed" : "Not analysed" };
  if (!a) return { tone: "idle", text: "Not analysed" };
  if (isImagingPending(a)) return { tone: "live", text: "Analysing…" };
  if (a.status === "ABSTAINED") return { tone: "warn", text: "Not analysable" };
  if (a.status === "FAILED") return { tone: "warn", text: "Failed" };
  const n = a.flagged?.length ?? 0;
  return n ? { tone: "flag", text: `${n} flag${n > 1 ? "s" : ""} to review` } : { tone: "done", text: "Nothing flagged" };
}

/**
 * The whole Imaging tab: 1) upload (view, file, analyse), 2) the list of studies, 3) the selected
 * study in the reading room. One study is shown at a time so the page reads top to bottom.
 */
export function ImagingWorkspace({ rows, srcFor, onUpload, uploading, onRetry, busyKey, onSimulate }: {
  rows: ImagingRow[]; srcFor: (id: number) => string;
  onUpload: (file: File, viewPosition: string, note: string) => Promise<void>; uploading: boolean;
  onRetry: (id: number) => void; busyKey: string;
  onSimulate: (id: number, preset: "PNEUMONIA" | "PNEUMOTHORAX" | "CLEAR") => Promise<void>;
}) {
  const [view, setView] = useState<string>("PA");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [drag, setDrag] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const sorted = [...rows].sort((a, b) => b.id - a.id);
  const selected = sorted.find(r => r.id === picked) ?? sorted[0];

  const choose = (f?: File | null) => {
    if (!f) return;
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(f.type === "image/png" || f.type === "image/jpeg" ? URL.createObjectURL(f) : null);
  };
  const submit = async () => {
    if (!file) return;
    await onUpload(file, view, note);
    if (preview) URL.revokeObjectURL(preview);
    setFile(null); setPreview(null); setNote("");
    setPicked(null); // newest study is shown first
  };

  return <div className="ix">
    <section className="ix-upload" aria-label="Analyse a chest X-ray">
      <div className="ix-upload-head">
        <span className="page-eyebrow">New analysis</span>
        <h2>Analyse a chest X-ray</h2>
        <p>Frontal PNG or JPEG. The result appears below in a few seconds. The model flags findings for your review; it does not diagnose.</p>
      </div>
      <div className="ix-steps">
        <div className="ix-step"><span className="ix-num">1</span><div className="ix-step-body"><strong>View position</strong>
          <div className="ix-views" role="radiogroup" aria-label="View position">{VIEWS.map(v =>
            <button key={v.value} type="button" role="radio" aria-checked={view === v.value} className={view === v.value ? "is-on" : undefined} onClick={() => setView(v.value)}>
              <b>{v.label}</b><small>{v.hint}</small></button>)}</div></div></div>
        <div className="ix-step"><span className="ix-num">2</span><div className="ix-step-body"><strong>Image</strong>
          <label className={`ix-drop${drag ? " is-drag" : ""}${file ? " has-file" : ""}`}
            onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files?.[0]); }}>
            <input type="file" accept="image/jpeg,image/png,application/dicom" aria-label="Chest X-ray file" onChange={e => { choose(e.target.files?.[0]); e.target.value = ""; }}/>
            {preview ? <img src={preview} alt="Selected X-ray preview"/> : <ScanLine size={22}/>}
            <span>{file ? <><b>{file.name}</b><small>{(file.size / 1024 / 1024).toFixed(1)} MB · click to change</small></>
              : <><b>Drop the X-ray here</b><small>or click to browse · PNG, JPEG · max 25 MB</small></>}</span>
          </label>
          <input className="ix-note" placeholder="Note (optional)" value={note} onChange={e => setNote(e.target.value)}/></div></div>
        <div className="ix-step"><span className="ix-num">3</span><div className="ix-step-body"><strong>Run</strong>
          <button type="button" className="ix-go" disabled={!file || uploading} onClick={submit}>{uploading ? "Uploading…" : "Analyse"}</button>
          <small>{view === "LATERAL" ? "Lateral views are stored but not sent to the model." : "About 1–3 seconds."}</small></div></div>
      </div>
    </section>

    {sorted.length === 0 ? <p className="care-empty">No study yet. Attach a chest X-ray above.</p> : <section className="ix-results" aria-label="Studies">
      <div className="ix-list-head"><span className="page-eyebrow">Studies · {sorted.length}</span><span>Newest first · click one to open it</span></div>
      <div className="ix-list" role="tablist" aria-label="Studies">{sorted.map(r => {
        const b = studyBadge(r);
        const viewable = r.content_type === "image/png" || r.content_type === "image/jpeg";
        return <button key={r.id} type="button" role="tab" aria-selected={selected?.id === r.id} className={`ix-thumb${selected?.id === r.id ? " is-on" : ""}`} onClick={() => setPicked(r.id)}>
          <span className="ix-thumb-img">{viewable ? <img src={srcFor(r.id)} alt="" loading="lazy"/> : <ScanLine size={18}/>}</span>
          <span className="ix-thumb-text"><b>{r.original_name ?? `Study #${r.id}`}</b><small>{r.view_position ?? "View not set"}</small>
            <em className={`ix-badge ix-badge-${b.tone}`}>{b.text}</em></span>
        </button>;
      })}</div>
      {selected && <ImagingStudyCard key={selected.id} img={selected} view="doctor" src={srcFor(selected.id)} busy={busyKey === `irerun-${selected.id}`} onRetry={() => onRetry(selected.id)} onSimulate={preset => onSimulate(selected.id, preset)}/>}
    </section>}
  </div>;
}
