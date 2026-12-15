"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, FileText, HeartPulse, Info, ScanLine, ShieldCheck } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { RecordingCard, StethoscopeSelect, isPending } from "@/components/audio-analysis";
import { HeartRiskNurseCard } from "@/components/heart-risk";
import { Dialog } from "@/components/dialog";
import { MeasurementForm, NurseDeteriorationCard } from "@/components/deterioration-risk";
import {
  ageFrom, fetchNurseChart, nurseAddVital, nurseMediaUrl, nurseUploadAudio, relativeTime, STATUS_LABEL,
  vitalUnit, VITAL_TYPES, type AudioRow, type EncounterChart, type ImagingRow, humanize} from "@/lib/encounters-api";

export default function NurseEncounterPage() {
  const params = useParams();
  const encounterId = String(params.id ?? "");
  const valid = /^\d+$/.test(encounterId);
  const [chart, setChart] = useState<EncounterChart | null>(null);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState("");
  const [vitalType, setVitalType] = useState("SPO2");
  const [vitalValue, setVitalValue] = useState("");
  const [vitalAt, setVitalAt] = useState("");
  const [vitalSource, setVitalSource] = useState("");
  const [audioForm, setAudioForm] = useState({ kind: "AUSCULTATION", bodyLocation: "", note: "", device: "" });
  const [measureOpen, setMeasureOpen] = useState(false);
  const [detKey, setDetKey] = useState(0);

  const load = useCallback(async () => {
    if (!valid) { setMode("error"); setError("Encounter address is not valid."); return; }
    try { setChart(await fetchNurseChart(encounterId)); setMode("live"); setError(""); }
    catch (e) { setChart(null); setMode("error"); setError(e instanceof Error ? e.message : "Encounter unavailable"); }
  }, [encounterId, valid]);
  useEffect(() => { load(); }, [load]);
  // Refresh while a lung-sound analysis is queued or running.
  const audioPending = !!chart?.audio.some(a => isPending(a.analysis));
  useEffect(() => {
    if (!audioPending) return;
    const timer = window.setInterval(() => { load(); }, 6000);
    return () => window.clearInterval(timer);
  }, [audioPending, load]);

  const run = useCallback(async (key: string, action: () => Promise<unknown>) => {
    setBusy(key); setActionError("");
    try { await action(); await load(); } catch (e) { setActionError(e instanceof Error ? e.message : "Request failed"); } finally { setBusy(""); }
  }, [load]);

  if (mode !== "live" || !chart) return <PortalShell portal="nurse"><CareSyncStatus mode={mode} error={error} />
    <div className="page-heading"><div><span className="page-eyebrow">Encounter</span><h1>Chart unavailable</h1></div></div>
    <div className="care-empty">{mode === "loading" ? "Loading the encounter…" : `${error} `}<Link href="/nurse">Back to the queue</Link></div></PortalShell>;

  const initials = chart.patient_name.split(" ").map(x => x[0]).slice(0, 2).join("");
  return <PortalShell portal="nurse"><CareSyncStatus mode={mode} error={error} />
    <div className="detail-back"><Link href="/nurse"><ArrowLeft size={16} /> Back to the queue</Link><span>Opened {relativeTime(chart.occurred_at)}</span></div>
    <div className="detail-header"><div className="detail-person"><div className="detail-avatar">{initials}</div><div><span className="page-eyebrow">{humanize(chart.visit_type).toLowerCase().replace(/^./, c => c.toUpperCase())} · encounter #{chart.id}</span><h1>{chart.patient_name}</h1><p>{ageFrom(chart.birth_date)} years · {chart.chief_complaint}</p></div></div><div className="detail-actions"><span className={`status-tag ${chart.status === "DECIDED" || chart.status === "CLOSED" ? "status-reviewed" : ""}`}>{STATUS_LABEL[chart.status] ?? chart.status}</span></div></div>
    {actionError && <p className="auth-error" role="alert">{actionError}</p>}
    <div className="detail-alert"><Info size={17} /><span>Nursing workspace — read-only clinical record. Vitals and lung-sound clips you record are labeled with your identity; diagnoses, notes and releases belong to the treating clinician.</span></div>
    <div className="care-two-column chart-grid">
      <div className="overview-main">
        <div className="care-panel"><span className="page-eyebrow">Vitals · {chart.vitals.length} observations</span><h2>Recorded observations</h2>
          <div className="vital-mini-list">{chart.vitals.slice().reverse().map(v => <div key={v.id}><span>{new Date(v.observed_at).toLocaleString("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span><strong>{v.numeric_value} {v.unit} {humanize(v.type)}</strong><span>{v.source}</span></div>)}
            {chart.vitals.length === 0 && <p className="care-empty">No vitals recorded yet.</p>}</div>
          <div className="enc-upload"><span className="page-eyebrow">Record an observation</span>
            <div className="enc-upload-row">
              <select aria-label="Vital type" value={vitalType} onChange={e => setVitalType(e.target.value)}>{VITAL_TYPES.map(t => <option key={t} value={t}>{humanize(t)} ({vitalUnit(t)})</option>)}</select>
              <input type="number" step="0.1" inputMode="decimal" placeholder={`Value (${vitalUnit(vitalType)})`} value={vitalValue} onChange={e => setVitalValue(e.target.value)} aria-label="Value" />
              <input type="datetime-local" aria-label="Observed at (now if empty)" title="Leave empty to use the current time" value={vitalAt} onChange={e => setVitalAt(e.target.value)} />
              <input placeholder="Source (optional)" value={vitalSource} onChange={e => setVitalSource(e.target.value)} aria-label="Source" />
            </div>
            <button className="portal-primary" disabled={!vitalValue || !!busy} onClick={() => run("vital", async () => { await nurseAddVital(chart.id, { type: vitalType, value: Number(vitalValue), observedAt: (vitalAt ? new Date(vitalAt) : new Date()).toISOString(), source: vitalSource.trim() || undefined }); setVitalValue(""); setVitalAt(""); setVitalSource(""); })}>{busy === "vital" ? "Recording…" : "Record observation"}</button>
          </div>
        </div>
        <NurseDeteriorationCard encounterId={chart.id} patientId={chart.patient_id} refreshKey={detKey} onRecord={() => setMeasureOpen(true)} />
        <HeartRiskNurseCard encounterId={chart.id} />
        <div className="care-panel"><span className="page-eyebrow">Lung sounds & voice · {chart.audio.length}</span><h2>Recordings</h2>
          <div className="enc-media-list">{chart.audio.map((a: AudioRow) => <RecordingCard key={a.id} kind={a.kind} device={a.device} view="nurse" src={nurseMediaUrl("audio", a.id)} analysis={a.analysis} duration={a.duration_seconds}
              title={`${a.kind === "VOICE" ? "Voice intake" : "Lung sounds"}${a.body_location ? ` · ${a.body_location}` : ""}`}
              meta={`${a.recorded_at ? `recorded ${new Date(a.recorded_at).toLocaleString("en")} · ` : ""}attached ${relativeTime(a.created_at)}`}
              notes={a.note ? <small>{a.note}</small> : null} />)}
            {chart.audio.length === 0 && <p className="care-empty">No recording attached yet.</p>}</div>
          <div className="enc-upload"><span className="page-eyebrow">Attach a recording</span>
            
            <div className="enc-upload-row">
              <select aria-label="Recording kind" value={audioForm.kind} onChange={e => setAudioForm({ ...audioForm, kind: e.target.value })}><option value="AUSCULTATION">Auscultation</option><option value="VOICE">Voice intake</option></select>
              <input placeholder="Body location (e.g. left base)" value={audioForm.bodyLocation} onChange={e => setAudioForm({ ...audioForm, bodyLocation: e.target.value })} />
            </div>
            {audioForm.kind === "AUSCULTATION" && <StethoscopeSelect value={audioForm.device} onChange={device => setAudioForm({ ...audioForm, device })} />}<input type="file" accept="audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/webm" aria-label="Audio file" onChange={e => { const file = e.target.files?.[0]; if (file) run("aud", async () => { const form = new FormData(); form.append("file", file); form.append("kind", audioForm.kind); if (audioForm.bodyLocation) form.append("bodyLocation", audioForm.bodyLocation); if (audioForm.note) form.append("note", audioForm.note); if (audioForm.kind === "AUSCULTATION" && audioForm.device) form.append("device", audioForm.device); await nurseUploadAudio(chart.id, form); e.target.value = ""; }) }} />
            <small>{busy === "aud" ? "Uploading…" : audioForm.kind === "AUSCULTATION" ? "Choose the stethoscope first, then the file. WAV, MP3, M4A or WebM · max 15 MB · lung sounds are analysed automatically" : "WAV, MP3, M4A or WebM · max 15 MB"}</small>
          </div>
        </div>
        <div className="care-panel"><span className="page-eyebrow">Review timeline</span><h2>Every event, in order.</h2>
          <div className="event-list">{chart.events.map(ev => <div className="event-row" key={ev.id}><span className="event-dot" /><div><strong>{ev.label ?? ev.event_type}</strong><small>{humanize(ev.event_type)} · {relativeTime(ev.happened_at)}{ev.actor_name ? ` · ${ev.actor_name}` : ""}</small></div></div>)}
            {chart.events.length === 0 && <p className="care-empty">No events recorded yet.</p>}</div>
        </div>
      </div>
      <aside className="overview-side">
        <div className="side-panel"><span className="page-eyebrow">Patient context</span><h2>Shared by the patient</h2>
          <div className="context-list">{chart.patientContext.map(c => <div className="context-chip" key={c.id}><span>{humanize(c.category)}</span><strong>{c.label}</strong>{c.detail && <small>{c.detail}</small>}<small className="context-meta">{c.entered_by_role === "PATIENT" ? "Entered by patient" : "Clinician recorded"} · {relativeTime(c.recorded_at)}</small></div>)}
            {chart.patientContext.length === 0 && <p className="care-empty">No background context shared yet.</p>}</div>
        </div>
        <div className="side-panel"><span className="page-eyebrow">Imaging · {chart.imaging.length}</span><h2>Attached studies</h2>
          {chart.imaging.map((img: ImagingRow) => <div className="enc-media" key={img.id} style={{ marginBottom: 12 }}>
            {(img.content_type === "image/jpeg" || img.content_type === "image/png") ? <img src={nurseMediaUrl("imaging", img.id)} alt={`Chest imaging study #${img.id}`} /> : <div className="enc-media-fallback"><ScanLine size={24} /><span>{img.content_type}</span></div>}
            <div className="enc-media-meta"><strong>{img.original_name ?? "Imaging study"}</strong><small>{img.view_position ?? "view not set"} · attached {relativeTime(img.created_at)}</small>{img.analysis && <small className="ia-nurse-line">{img.analysis.summaryText}</small>}</div></div>)}
          {chart.imaging.length === 0 && <p className="care-empty">No imaging attached.</p>}
          <div className="inline-note"><ScanLine size={16} /> Uploads and interpretation stay with the clinician workspace.</div>
        </div>
        <div className="side-panel"><ShieldCheck size={22} /><span className="page-eyebrow">Role boundary</span><h2>What nursing can do</h2>
          <p className="care-panel-lede"><HeartPulse size={13} /> Record vitals and lung-sound clips for assigned patients. <FileText size={13} /> Notes, diagnoses, prescriptions, status changes and patient releases are clinician-owned.</p>
        </div>
      </aside>
    </div>
    {measureOpen && <Dialog label="Record measurements" className="intake-modal dt-modal" onClose={() => setMeasureOpen(false)}><MeasurementForm role="nurse" encounterId={chart.id} onCancel={() => setMeasureOpen(false)} onSaved={() => { setMeasureOpen(false); setDetKey(k => k + 1); load(); }} /></Dialog>}
  </PortalShell>;
}
