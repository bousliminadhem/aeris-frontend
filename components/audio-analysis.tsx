"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { AiLoader } from "./ai-loader";
import { AlertTriangle, ChevronRight, CircleDashed, Info, Pause, Play, RotateCcw, ShieldCheck } from "lucide-react";

/**
 * Lung-sound analysis UI (respiratory-audio worker, via Spring only).
 * Wording follows docs/engineering/AUDIO_WORKER_INTEGRATION.md §6: it reads the
 * worker's present/absent/null flags as given, never names a diagnosis and
 * never shows a reassuring "normal" state.
 */

export type AudioSegment = { start_s: number; end_s: number; p_normal: number; p_crackles: number; p_wheezes: number; p_both: number; predicted: string };
export type AudioSummary = {
  n_segments?: number; aggregation?: string;
  score_crackles?: number | null; crackles_present?: boolean | null;
  score_wheezes?: number | null; wheezes_present?: boolean | null;
  low_confidence_outputs?: string[]; low_confidence_note?: string | null;
  thresholds?: { crackles?: number; wheezes?: number } | null; note?: string;
};
export type AudioAnalysis = {
  jobId: number;
  status: "QUEUED" | "PROCESSING" | "COMPLETED" | "ABSTAINED" | "FAILED";
  modelVersion: string | null;
  requestedAt?: string | null;
  completedAt: string | null;
  errorCode: string | null;
  errorMessage?: string | null;
  summaryText: string;
  device?: string | null;
  deviceValidated?: boolean | null;
  abstainReasons?: string[];
  summary?: AudioSummary | null;
  segments?: AudioSegment[];
  quality?: { sample_rate_hz?: number; duration_s?: number; peak_abs_amplitude?: number; clipped_sample_fraction?: number; near_zero_sample_fraction?: number } | null;
  latencyMs?: number | null;
  inputSha256?: string | null;
  simulated?: boolean; simulationPreset?: "WHEEZES" | "CRACKLES" | "CLEAR"; simulationNotice?: string;
};

export const STETHOSCOPES: { value: string; label: string }[] = [
  { value: "Litt3200", label: "Littmann 3200 (electronic)" },
  { value: "LittC2SE", label: "Littmann Classic II SE" },
  { value: "Meditron", label: "Meditron" },
  { value: "AKGC417L", label: "AKG C417L microphone" },
];
const isListed = (value?: string | null) => STETHOSCOPES.some(d => d.value === value);
const deviceLabel = (value?: string | null) => STETHOSCOPES.find(d => d.value === value)?.label ?? "an unlisted stethoscope";

const REASONS: Record<string, string> = {
  SAMPLE_RATE_TOO_LOW: "sample rate too low",
  TOO_SHORT: "recording too short",
  SIGNAL_TOO_QUIET: "signal too quiet",
  CLIPPING: "sound clipped (recorded too loud)",
  MOSTLY_SILENT: "mostly silent",
};

export const isPending = (a?: AudioAnalysis | null) => !!a && (a.status === "QUEUED" || a.status === "PROCESSING");

/** Stethoscope picker for lung-sound uploads; "" means other / unknown (nothing is sent). */
export function StethoscopeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <label className="steth-field">
    <span>Stethoscope</span>
    <select aria-label="Stethoscope" value={value} onChange={e => onChange(e.target.value)}>
      {STETHOSCOPES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
      <option value="">Other / unknown</option>
    </select>
    <small>The stethoscope changes how the AI reads the sound. WAV gives the most reliable analysis.</small>
  </label>;
}

type Tone = "amber" | "neutral" | "caution";
type Finding = { key: "wheezes" | "crackles"; label: string; detail?: string; tone: Tone; score?: number | null; threshold?: number };

function wheezeFinding(s: AudioSummary): Finding {
  const base = { key: "wheezes" as const, score: s.score_wheezes, threshold: s.thresholds?.wheezes };
  if (s.wheezes_present === true) return { ...base, label: "Wheezes detected", tone: "amber" };
  if (s.wheezes_present === false) return { ...base, label: "No wheezes detected", tone: "neutral" };
  return (s.low_confidence_outputs ?? []).includes("wheezes")
    ? { ...base, label: "Wheezes: cannot rule out", detail: "The model is not reliable for wheezes on this stethoscope.", tone: "caution" }
    : { ...base, label: "Wheezes: not assessed by the model", tone: "caution" };
}

function crackleFinding(s: AudioSummary, device?: string | null): Finding {
  const base = { key: "crackles" as const, score: s.score_crackles, threshold: s.thresholds?.crackles };
  if (s.crackles_present === true) return { ...base, label: "Crackles detected", tone: "amber" };
  if (s.crackles_present === false) return { ...base, label: "No crackles detected", detail: "This model misses many crackles; this does not rule them out.", tone: "caution" };
  return (s.low_confidence_outputs ?? []).includes("crackles")
    ? { ...base, label: "Crackles: cannot rule out", detail: `${isListed(device) ? `On the ${deviceLabel(device)}` : "On this stethoscope"}, the model misses most crackles.`, tone: "caution" }
    : { ...base, label: "Crackles: not assessed by the model", tone: "caution" };
}

const pct = (v?: number | null) => (v === null || v === undefined ? "—" : `${Math.round(v * 100)}%`);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Process status of the analysis (not a finding): quiet text with a small dot, in the recording header. */
function StatusLine({ kind, analysis, view }: { kind: string; analysis?: AudioAnalysis | null; view: "doctor" | "nurse" }) {
  let tone = "idle", text = "Not analysed";
  if (kind === "VOICE") text = "Not sent to the model";
  else if (analysis?.status === "QUEUED") { tone = "live"; text = "Queued"; }
  else if (analysis?.status === "PROCESSING") { tone = "live"; text = "Analysing"; }
  else if (analysis?.status === "COMPLETED") { tone = "done"; text = view === "doctor" && analysis.latencyMs ? `Analysed in ${Math.round(analysis.latencyMs / 1000)} s` : "Analysed"; }
  else if (analysis?.status === "ABSTAINED") { tone = "warn"; text = "Not analysable"; }
  else if (analysis?.status === "FAILED") { tone = "warn"; text = analysis.errorCode === "WORKER_UNAVAILABLE" ? "Service unavailable" : "Analysis failed"; }
  return <span className={`rec-status rec-status-${tone}`}><i aria-hidden/>{text}</span>;
}

/** Score against the validated threshold: the tick is the line the model had to cross. */
function Meter({ score, threshold, tone }: { score?: number | null; threshold?: number; tone: Tone }) {
  if (score === null || score === undefined) return null;
  return <div className={`aa-meter aa-meter-${tone}`}>
    <div className="aa-meter-track" role="img" aria-label={`Model score ${pct(score)}${threshold !== undefined ? `, validated threshold ${pct(threshold)}` : ""}`}>
      <i style={{ width: `${Math.min(100, score * 100)}%` }}/>
      {threshold !== undefined && <b style={{ left: `${threshold * 100}%` }}/>}
    </div>
    <span>Score {pct(score)}{threshold !== undefined ? <> · threshold {pct(threshold)}</> : null}</span>
  </div>;
}

/** Result under one lung-sound recording. `view="nurse"` shows the status and summary line only. */
export function AudioAnalysisCard({ kind, analysis, view, onRetry, onSimulate, busy, simulationBusy, simulationError }: {
  kind: string; analysis?: AudioAnalysis | null; view: "doctor" | "nurse"; onRetry?: () => void; onSimulate?: (preset: "WHEEZES" | "CRACKLES" | "CLEAR") => void; busy?: boolean; simulationBusy?: boolean; simulationError?: string;
}) {
  if (kind === "VOICE") return <p className="aa-note"><Info size={16}/>Voice recordings are not sent to the lung-sound model</p>;
  const footer = <div className="aa-foot"><ShieldCheck size={14}/><span>{analysis?.simulated ? "SIMULATED DEMO ONLY · no audio model ran; not a real finding." : "Acoustic observation for clinician review, not a diagnosis. Research prototype: a clinician must review."}</span>{analysis?.modelVersion && <code>{analysis.modelVersion}</code>}</div>;
  const retry = (label: string) => view === "doctor" && onRetry
    ? <button type="button" className="aa-retry" onClick={onRetry} disabled={busy}><RotateCcw size={14}/>{busy ? "Queuing…" : label}</button> : null;

  const demoControls = view === "doctor" && onSimulate ? <div className="audio-sim"><strong>Synthetic demo examples · not real findings</strong><div>{(["WHEEZES", "CRACKLES", "CLEAR"] as const).map(p => <button type="button" className="portal-secondary" key={p} disabled={simulationBusy || !!busy} onClick={() => onSimulate(p)}>{simulationBusy ? "Loading…" : p === "WHEEZES" ? "Example: wheezes" : p === "CRACKLES" ? "Example: crackles" : "Example: neither"}</button>)}</div>{simulationError && <small role="alert">{simulationError}</small>}</div> : null;
  if (!analysis) return <>{demoControls}<div className="aa-note-row"><p className="aa-note"><CircleDashed size={16}/>Not analysed. This recording was attached before the lung-sound model was connected</p>{retry("Analyse now")}</div></>;

  if (isPending(analysis)) return <AiLoader compact kind="spectrum" model="Lung-sound model" since={analysis.requestedAt}
    title={analysis.status === "QUEUED" ? "Waiting for the audio service" : "Analysing lung sounds"}
    detail={<>{analysis.status === "QUEUED" ? "Queued on this server." : "Usually under a minute on this server."} You can keep working; this updates by itself.</>}
    steps={["Cuts the recording into 2.5-second windows", "Scores each window for wheezes and crackles", "Averages five models and calibrates the result", "Marks where it heard them on the timeline"]}/>;

  if (analysis.status === "FAILED") {
    const unavailable = analysis.errorCode === "WORKER_UNAVAILABLE";
    return <div className="aa-alert" role="status"><AlertTriangle size={16}/>
      <div><strong>{unavailable ? "Audio analysis is currently unavailable. Listen to the recording." : `Analysis failed${view === "doctor" && analysis.errorMessage ? `: ${analysis.errorMessage}` : "."}`}</strong>
        <p>{view === "nurse" ? "The treating doctor can retry the analysis." : "The recording is saved and playable. A retry queues a new job; this one stays in the history."}</p></div>
      {retry("Retry analysis")}</div>;
  }

  if (view === "nurse") return <div className="aa-result">
    <p className={`aa-summary${analysis.status === "ABSTAINED" ? " is-warn" : ""}`}>{analysis.summaryText}</p>{footer}
  </div>;

  if (analysis.status === "ABSTAINED") {
    const reasons = (analysis.abstainReasons ?? []).map(r => REASONS[r] ?? "quality check failed");
    return <div className="aa-result">
      <div className="aa-alert" role="status"><AlertTriangle size={16}/><div>
        <strong>Recording not analysable{reasons.length ? `: ${reasons.join(", ")}` : ""}. Please re-record.</strong>
        <p>No finding is reported for a recording the model could not analyse.</p></div></div>
      {footer}
    </div>;
  }

  const summary = analysis.summary ?? {};
  const findings = [wheezeFinding(summary), crackleFinding(summary, analysis.device)];
  return <div className="aa-result">
    {analysis.simulated && <p className="aa-unvalidated"><AlertTriangle size={14}/>SIMULATED DEMO ONLY · no lung-sound model ran; these are fabricated example findings.</p>}
    {demoControls}
    <div className="aa-findings">{findings.map(f => <div key={f.key} className={`aa-finding aa-${f.tone}`}>
      <span className="aa-finding-label">{f.key === "wheezes" ? "Wheezes" : "Crackles"}</span>
      <strong>{f.label}</strong>{f.detail && <p>{f.detail}</p>}
      <Meter score={f.score} threshold={f.threshold} tone={f.tone}/>
    </div>)}</div>
    {analysis.deviceValidated === false && <p className="aa-unvalidated"><AlertTriangle size={14}/>Stethoscope not validated: interpret with extra care</p>}
    <details className="aa-details"><summary><ChevronRight size={14}/>Provenance and signal</summary>
      <dl>
        <div><dt>Windows</dt><dd>{summary.n_segments ?? analysis.segments?.length ?? 0} × 2.5 s{summary.aggregation === "top3_mean" ? ", scored on the 3 strongest" : summary.aggregation ? `, ${summary.aggregation}` : ""}</dd></div>
        {analysis.quality && <div><dt>Signal</dt><dd>{analysis.quality.sample_rate_hz} Hz · {analysis.quality.duration_s?.toFixed(1)} s</dd></div>}
        {analysis.latencyMs != null && <div><dt>Run time</dt><dd>{(analysis.latencyMs / 1000).toFixed(1)} s</dd></div>}
        {analysis.inputSha256 && <div><dt>Input hash</dt><dd><code>{analysis.inputSha256.slice(0, 12)}</code></dd></div>}
      </dl>
      <p>Scores are calibrated model outputs, not probabilities of disease. The findings use the thresholds as validated; nothing is re-thresholded here.</p>
    </details>
    {footer}
  </div>;
}

/** Smooth path through points (Catmull-Rom as cubic Béziers), clamped to the chart box. */
function smoothPath(pts: { x: number; y: number }[], h: number) {
  if (pts.length === 0) return "";
  const c = (v: number) => Math.max(0, Math.min(h, v));
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    d += ` C${(p1.x + (p2.x - p0.x) / 6).toFixed(1)},${c(p1.y + (p2.y - p0.y) / 6).toFixed(1)} ${(p2.x - (p3.x - p1.x) / 6).toFixed(1)},${c(p2.y - (p3.y - p1.y) / 6).toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

/** Player in a dark monitor well. When analysed (doctor view), it draws what the model heard over time. */
export function LungSoundPlayer({ src, label, analysis, duration: knownDuration }: { src: string; label: string; analysis?: AudioAnalysis | null; duration?: number | null }) {
  const ref = useRef<HTMLAudioElement>(null);
  const fillId = `aa-fill-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const segments = analysis?.status === "COMPLETED" ? analysis.segments ?? [] : [];
  const total = Math.max(loaded, analysis?.quality?.duration_s ?? 0, knownDuration ?? 0, ...segments.map(s => s.end_s), 0);
  const hop = segments.length > 1 ? segments[1].start_s - segments[0].start_s : 2.5;
  const seek = (t: number) => { const a = ref.current; if (!a) return; a.currentTime = t; setNow(t); void a.play().catch(() => undefined); };
  const toggle = () => { const a = ref.current; if (!a) return; if (a.paused) void a.play().catch(() => undefined); else a.pause(); };
  const onDuration = (d: number) => { if (Number.isFinite(d)) setLoaded(d); };

  const W = 1000, H = 100;
  const chart = segments.length > 1 && total > 0 ? (() => {
    const at = (s: AudioSegment, p: number) => ({ x: ((s.start_s + (s.end_s - s.start_s) / 2) / total) * W, y: H - 8 - p * (H - 16) });
    // Hold the first and last window values out to the chart edges so the line spans the whole recording.
    const span = (pts: { x: number; y: number }[]) => [{ x: 0, y: pts[0].y }, ...pts, { x: W, y: pts[pts.length - 1].y }];
    const wheeze = span(segments.map(s => at(s, Math.max(s.p_wheezes, s.p_both))));
    const crackle = span(segments.map(s => at(s, Math.max(s.p_crackles, s.p_both))));
    const line = smoothPath(wheeze, H);
    return { wheeze: line, area: `${line} L${wheeze.at(-1)!.x.toFixed(1)},${H} L${wheeze[0].x.toFixed(1)},${H} Z`, crackle: smoothPath(crackle, H) };
  })() : null;

  return <div className="aa-player">
    <audio ref={ref} preload="metadata" src={src} aria-label={label}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
      onTimeUpdate={e => setNow(e.currentTarget.currentTime)}
      onLoadedMetadata={e => onDuration(e.currentTarget.duration)} onDurationChange={e => onDuration(e.currentTarget.duration)}/>
    <button type="button" className="rec-play" onClick={toggle} aria-label={playing ? `Pause ${label}` : `Play ${label}`}>{playing ? <Pause size={16}/> : <Play size={16}/>}</button>
    <div className="rec-track">
      {chart ? <div className="aa-chart">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
          <defs><linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e3a24a" stopOpacity=".26"/><stop offset="1" stopColor="#e3a24a" stopOpacity="0"/></linearGradient></defs>
          <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="aa-grid"/><line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} className="aa-grid"/>
          <path d={chart.area} fill={`url(#${fillId})`}/>
          <path d={chart.crackle} className="aa-line-crackle"/>
          <path d={chart.wheeze} className="aa-line-wheeze"/>
        </svg>
        <div className="aa-windows" role="group" aria-label="Analysed windows. Select one to play from its start.">
          {segments.map((s, i) => {
            const end = segments[i + 1]?.start_s ?? Math.min(s.end_s, s.start_s + hop);
            const current = (playing || now > 0) && now >= s.start_s && now < end;
            return <button key={i} type="button" className={current ? "is-current" : undefined}
              style={{ left: `${(s.start_s / total) * 100}%`, width: `${((end - s.start_s) / total) * 100}%` }}
              title={`${clock(s.start_s)} · wheeze ${pct(s.p_wheezes)} · crackle ${pct(s.p_crackles)}`}
              aria-label={`Play from ${s.start_s.toFixed(1)} seconds, wheeze ${pct(s.p_wheezes)}, crackle ${pct(s.p_crackles)}`} onClick={() => seek(s.start_s)}/>;
          })}
        </div>
        <span className="aa-playhead" style={{ left: `${Math.min(100, (now / total) * 100)}%` }} aria-hidden/>
      </div> : <div className="aa-scrub">
        <input type="range" min={0} max={total || 0} step={0.1} value={Math.min(now, total || 0)} aria-label={`Position in ${label}`} onChange={e => seek(Number(e.target.value))} disabled={!total}
          style={{ "--fill": `${total ? (now / total) * 100 : 0}%` } as React.CSSProperties}/>
      </div>}
      <div className="rec-time"><span>{clock(now)}</span>
        {chart && <span className="aa-legend"><span><i className="aa-key-wheeze"/>Wheeze-like</span><span><i className="aa-key-crackle"/>Crackle-like</span><span className="aa-legend-hint">Select a moment to listen</span></span>}
        <span>{total ? clock(total) : "–:––"}</span></div>
    </div>
  </div>;
}

/** One recording: what and where, its status, the player, then the analysis. Shared by doctor and nurse. */
export function RecordingCard({ kind, title, meta, notes, src, analysis, view, onRetry, onSimulate, busy, simulationBusy, simulationError, duration, device: stored }: {
  kind: string; device?: string | null; title: string; meta: string; notes?: ReactNode; src: string; analysis?: AudioAnalysis | null;
  view: "doctor" | "nurse"; onRetry?: () => void; onSimulate?: (preset: "WHEEZES" | "CRACKLES" | "CLEAR") => void; busy?: boolean; simulationBusy?: boolean; simulationError?: string; duration?: number | null;
}) {
  const device = kind === "VOICE" ? null : stored ?? analysis?.device;
  return <article className="enc-media rec">
    <header className="rec-head">
      <div className="rec-title"><h3>{title}</h3>
        <p>{device ? `${STETHOSCOPES.find(d => d.value === device)?.label ?? device} · ` : ""}{meta}</p>{notes}</div>
      <StatusLine kind={kind} analysis={analysis} view={view}/>
    </header>
    <LungSoundPlayer src={src} label={`${kind === "VOICE" ? "voice" : "lung-sound"} recording`} analysis={analysis} duration={duration}/>
    <AudioAnalysisCard kind={kind} analysis={analysis} view={view} onRetry={onRetry} onSimulate={onSimulate} busy={busy} simulationBusy={simulationBusy} simulationError={simulationError}/>
  </article>;
}
