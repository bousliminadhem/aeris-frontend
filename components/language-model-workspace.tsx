"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClinicScene } from "./clinic-scene";
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, CircleDashed, LockKeyhole, ShieldCheck } from "lucide-react";
import { fetchNotesModelStatus, type NotesModelStatus } from "@/lib/encounters-api";

/**
 * /doctor/ai/language: the connected clinical-language model (Nadhem's aeris-clinical-rag worker).
 * The benchmark figure comes from that repo's README (scripts/benchmark.py); the live status and the
 * corpus counts come from Spring, which checks the worker's /ready and counts only this organization's
 * approved guideline passages.
 */
const STATE: Record<NotesModelStatus["state"], { label: string; icon: typeof CircleCheck; tone: string }> = {
  READY: { label: "Connected · model ready", icon: CircleCheck, tone: "ready" },
  LOADING: { label: "Connected · model loading", icon: CircleDashed, tone: "loading" },
  UNAVAILABLE: { label: "Language service unavailable", icon: CircleAlert, tone: "down" },
};

const METRICS = [
  { label: "Guideline retrieval · top-5 recall", value: "80%", unit: "8 of 10", note: "10 clinical vignettes written against GINA 2026, GOLD 2026, ATS/IDSA CAP and BTS pleural, with the target passage fixed in advance. A small test: read it as a smoke test, not a validated figure.", warn: true },
  { label: "Entity extraction", value: "GLiNER", unit: "small v2.1", note: "Zero-shot model on DeBERTa-v3-small: symptoms, conditions, medications, with negation (“denies”, “no”) and history marked. Not evaluated on a labelled clinical set yet.", warn: true },
];

export function LanguageModelWorkspace() {
  const [status, setStatus] = useState<NotesModelStatus | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = () => fetchNotesModelStatus().then(s => { if (alive) { setStatus(s); setFailed(false); } }).catch(() => { if (alive) setFailed(true); });
    check();
    const timer = window.setInterval(check, 20000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  const state = status ? STATE[status.state] : null;
  const StateIcon = state?.icon ?? CircleDashed;

  return <>
    <div className="model-back"><Link href="/doctor/ai"><ArrowLeft size={15}/> AI models</Link><span>Model 2 of 5</span></div>
    <div className="model-heading" style={{ "--signal-color": "#9cb7d4" } as React.CSSProperties}>
      <div><span className="page-eyebrow">NLP + guideline retrieval · research prototype · connected</span><h1>Clinical language</h1>
        <p>Reads each note you write, lists the symptoms, conditions and medications it mentions, and finds the guideline passages that match. Reading support for clinician review: not a diagnosis.</p></div>
      <div className="model-orb"><ClinicScene focus="lungs" signals={false} tone="light"/></div>
    </div>
    <div className="model-status-strip">
      <span className={`aa-live aa-live-${state?.tone ?? (failed ? "down" : "loading")}`}><StateIcon size={16}/> {state ? state.label : failed ? "Status unavailable" : "Checking the language service…"}</span>
      <span>{status?.modelVersion ?? "nlp-rag-v1"} · GLiNER small v2.1 · MiniLM-L6</span>
      <span>{status ? `${status.approvedDocuments} approved guideline${status.approvedDocuments === 1 ? "" : "s"} · ${status.approvedPassages} passages` : "Guideline corpus managed by your admin"}</span>
      {status && status.queued > 0 && <span>{status.queued} note{status.queued === 1 ? "" : "s"} being read</span>}
    </div>

    <div className="model-layout"><div className="model-main">
      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">01 / What it does</span><span className="model-tag">Your notes only</span></div>
        <h2>From a note to the guideline passage</h2>
        <p className="model-section-copy">When you save a note, the worker extracts its <b>symptoms</b>, <b>conditions</b> and <b>medications</b>, and marks what is denied or past. For each current condition it searches the guideline corpus (keyword BM25 plus MiniLM sentence embeddings, then a rerank) and keeps the three best passages. Only <b>approved</b> guidelines of your organization are searched; the platform re-checks every passage before showing it. The clinical assistant uses the same search and cites each passage it relies on.</p>
        <div className="model-placeholder-grid">
          <div><span>Input</span><strong>The clinician note, after you save it</strong></div>
          <div><span>Corpus</span><strong>{status ? `${status.approvedDocuments} approved · ${status.approvedPassages} passages` : "Approved guidelines only"}</strong></div>
          <div><span>Run time</span><strong>A few seconds per note on this server (CPU)</strong></div>
          <div><span>Output</span><strong>Entities and up to 3 passages per condition</strong></div>
        </div>
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">02 / How well it works</span><span className="model-tag">Early evidence</span></div>
        <h2>Promising retrieval, small test</h2>
        <div className="aa-metrics">{METRICS.map(m => <div key={m.label} className={`aa-metric${m.warn ? " is-warn" : ""}`}>
          <span className="aa-metric-label">{m.label}</span>
          <div className="aa-metric-value"><strong>{m.value}</strong><small>{m.unit}</small></div>
          <p>{m.note}</p>
        </div>)}</div>
      </section>

      <section className="model-panel"><div className="model-section-top"><span className="page-eyebrow">03 / Limits you must know</span><span className="model-tag">Read before use</span></div>
        <h2>How to read a suggestion</h2>
        <ul className="model-evidence">
          <li><CircleAlert size={15}/>A passage is general guidance matched to a word in your note, never a finding about this patient.</li>
          <li><CircleAlert size={15}/>Extraction can miss or mislabel a term; negation is rule-based. Check each entity against your sentence.</li>
          <li><CircleAlert size={15}/>Guidelines are excerpts loaded by your admin. A missing topic means no passage, not no recommendation.</li>
          <li><CircleAlert size={15}/>A retired or unapproved guideline disappears at once, including from earlier notes.</li>
        </ul>
      </section>
    </div>
    <aside className="model-aside">
      <section className="model-panel"><span className="page-eyebrow">Use it</span><h2>From note to review</h2>
        <ol className="model-steps">{["Open an encounter and choose the Notes tab", "Write and save a clinician note", "Entities and guideline support appear beside it within seconds", "Open a passage, read it in full, then decide"].map((step, i) =>
          <li key={step}><span>{String(i + 1).padStart(2, "0")}</span><p>{step}</p></li>)}</ol>
        <Link className="portal-primary" href="/doctor">Open an encounter <ArrowRight size={15}/></Link>
      </section>
      <section className="model-panel"><span className="page-eyebrow">Evidence contract</span><h2>Kept with every result</h2>
        <ul className="model-evidence">{["The note and the exact span of each entity", "Negation and history flags", "Guideline title, publisher, year and passage", "The entity that triggered each passage and its score", "Model version and run time"].map(item => <li key={item}><ShieldCheck size={15}/>{item}</li>)}</ul>
      </section>
      <div className="model-safety"><LockKeyhole size={18}/><p>Research prototype. A clinician reads every passage in full before acting on it. Never for real patient care.</p></div>
    </aside></div>
    <div className="model-next"><Link href="/doctor/ai">All AI models <ArrowRight size={16}/></Link></div>
  </>;
}
