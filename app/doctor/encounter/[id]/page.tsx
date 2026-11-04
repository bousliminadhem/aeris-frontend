"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, ArrowLeft, ArrowRight, AudioLines, BookOpen, CircleCheck, Download, FileText, HeartPulse, Info, ScanLine, ShieldCheck, Sparkles, X } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import {
  addDiagnosis, addEncounterNote, addEncounterVital, addPrescription, ageFrom, createNoteTemplate, fetchEncounterChart,
  fetchNoteTemplates, fetchRoster, mediaUrl, reassignEncounter, relativeTime,
  releaseDiagnosis, releasePrescription, releaseSummary, retractDiagnosis, setDiagnosisStatus,
  updateEncounter, signPrescription, uploadAudio, uploadImaging, voidPrescription, vitalUnit, VITAL_TYPES,
  type EncounterChart, type ImagingRow, type AudioRow, type NoteTemplate,
} from "@/lib/encounters-api";
import { AssistantChat } from "@/components/assistant-chat";
import { askDoctor, fetchBrief } from "@/lib/grounded-api";
import { Dialog } from "@/components/dialog";
import { errorMessage } from "@/lib/api-client";
import { EncounterDocuments } from "@/components/encounter-documents";
import { documentUrl, draftExplainer } from "@/lib/documents-api";

type Tab = "Overview" | "Imaging" | "Notes" | "Audio" | "Vitals" | "Decisions";
const tabs: { name: Tab; icon: typeof Activity }[] = [
  { name: "Overview", icon: Activity }, { name: "Imaging", icon: ScanLine }, { name: "Notes", icon: FileText },
  { name: "Audio", icon: AudioLines }, { name: "Vitals", icon: HeartPulse }, { name: "Decisions", icon: ShieldCheck },
];
const NEXT_STATUS: Record<string, string[]> = {
  OPEN: ["REVIEWING"], REVIEWING: ["OPEN", "DECIDED"], DECIDED: ["REVIEWING", "CLOSED"], CLOSED: ["REVIEWING"],
};
const STATUS_LABEL: Record<string, string> = { OPEN: "Review needed", REVIEWING: "Review in progress", DECIDED: "Reviewed", CLOSED: "Closed" };

/** Maps a grounded citation back to the tab that holds its source. */
function tabForCitation(label: string): Tab {
  const l = label.toLowerCase();
  if (l.includes("series") || l.includes("vital")) return "Vitals";
  if (l.includes("note")) return "Notes";
  if (l.includes("imaging")) return "Imaging";
  if (l.includes("audio")) return "Audio";
  if (l.includes("diagnos") || l.includes("prescri")) return "Decisions";
  return "Overview";
}

export default function EncounterPage() {
  const params = useParams();
  const encounterId = String(params.id ?? "");
  const valid = /^\d+$/.test(encounterId);
  const [chart, setChart] = useState<EncounterChart | null>(null);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("Overview");
  const [busy, setBusy] = useState("");
  const [actionError, setActionError] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [explainerDraft, setExplainerDraft] = useState<{ model: string; notice: string } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState("");
  const [reason, setReason] = useState("");
  const [planDraft, setPlanDraft] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [vitalType, setVitalType] = useState("SPO2");
  const [vitalValue, setVitalValue] = useState("");
  const [vitalAt, setVitalAt] = useState("");
  const [vitalSource, setVitalSource] = useState("");
  const [imagingForm, setImagingForm] = useState<{ viewPosition: string; note: string }>({ viewPosition: "", note: "" });
  const [audioForm, setAudioForm] = useState<{ kind: string; bodyLocation: string; note: string }>({ kind: "AUSCULTATION", bodyLocation: "", note: "" });
  const [dxDraft, setDxDraft] = useState({ description: "", code: "" });
  const [rxDraft, setRxDraft] = useState({ item: "", instructions: "" });
  const [explainer, setExplainer] = useState({ summary: "", findings: "", nextSteps: "", warningSigns: "" });
  const [templates, setTemplates] = useState<NoteTemplate[] | null>(null);
  const [templateForm, setTemplateForm] = useState({ title: "", visitType: "" });
  const [showTemplateSave, setShowTemplateSave] = useState(false);
  const [transferTo, setTransferTo] = useState("");
  const [brief, setBrief] = useState<string | null>(null);
  const [briefBusy, setBriefBusy] = useState(false);
  const [transferReason, setTransferReason] = useState("");
  const [roster, setRoster] = useState<{ id: number; display_name: string }[]>([]);

  const load = useCallback(async () => {
    if (!valid) { setMode("error"); setError("Encounter address is not valid."); return; }
    // Refreshes after an action keep the current chart on screen instead of flashing a loader.
    try {
      const data = await fetchEncounterChart(encounterId);
      setChart(data); setMode("live"); setError("");
    } catch (e) {
      setChart(null); setMode("error");
      setError(errorMessage(e, "Encounter unavailable"));
    }
  }, [encounterId, valid]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (tab === "Notes" && templates === null) fetchNoteTemplates().then(setTemplates).catch(() => setTemplates([]));
  }, [tab, templates]);

  const run = useCallback(async (key: string, action: () => Promise<unknown>) => {
    setBusy(key); setActionError("");
    try { await action(); } catch (e) { setActionError(errorMessage(e, "Request failed")); } finally { await load(); setBusy(""); }
  }, [load]);

  const spo2 = useMemo(() => (chart?.vitals ?? []).filter(v => v.type === "SPO2").sort((a, b) => a.observed_at.localeCompare(b.observed_at)), [chart]);
  const latestSpo2 = spo2.length ? spo2[spo2.length - 1] : null;
  const chartData = spo2.map(v => ({ time: new Date(v.observed_at).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" }), spo2: v.numeric_value }));
  const lastEvent = chart?.events?.[0];
  const vitalsFormReady = vitalValue !== "" && vitalAt !== "";

  if (!chart || mode !== "live") return <PortalShell portal="doctor"><CareSyncStatus mode={mode} error={error} />
    <div className="page-heading"><div><span className="page-eyebrow">ENCOUNTER</span><h1>Chart unavailable</h1></div></div>
    <div className="care-empty">{mode === "loading" ? "Loading the encounter…" : `${error} Check that the local API is running, or return to the queue.`} <Link href="/doctor">Back to triage queue</Link></div>
  </PortalShell>;

  const encounter = chart;
  const initials = encounter.patient_name.split(" ").map(x => x[0]).slice(0, 2).join("");
  const transitions = NEXT_STATUS[encounter.status] ?? [];
  const evidenceCounts = { imaging: encounter.imaging.length, notes: encounter.notes.length, audio: encounter.audio.length, vitals: encounter.vitals.length };

  return <PortalShell portal="doctor"><CareSyncStatus mode={mode} error={error} />
    <div className="detail-back"><Link href="/doctor"><ArrowLeft size={16}/> Back to triage queue</Link><span>ENCOUNTER / #{encounter.id}</span></div>
    <div className="detail-header"><div className="detail-person"><div className="detail-avatar">{initials}</div><div><span className="page-eyebrow">{encounter.visit_type.replaceAll("_"," ")} <span>•</span> SYNTHETIC DEMO RECORD</span><h1>{encounter.patient_name}</h1><p>{ageFrom(encounter.birth_date)} years · {encounter.chief_complaint}</p></div></div><div className="detail-actions"><button className="portal-secondary" onClick={()=>setDocsOpen(true)}><Download size={16}/> Documents</button><button className="portal-secondary" onClick={()=>setChatOpen(true)}><Sparkles size={16}/> Ask assistant</button><button className="portal-primary" onClick={()=>{setReviewOpen(true);setNextStatus(transitions[0]?? "");setPlanDraft(encounter.plan_text?? "");setFollowUp(encounter.follow_up_at?encounter.follow_up_at.slice(0,16):"");setReason("");if(!roster.length)fetchRoster().then(setRoster).catch(()=>undefined)}}><FileText size={16}/> Review & plan</button></div></div>
    {actionError&&<p className="auth-error" role="alert">{actionError}</p>}
    <div className="detail-alert"><Info size={17}/><span>AI models are not connected to this chart yet. Everything shown is recorded evidence; future model output will carry its version and always needs your review. Synthetic demo data, not for real patient care.</span></div>
    <div className="detail-summary"><div className="score-card"><span className="score-caption">FUSED TRIAGE VIEW <Info size={13}/></span><div className="score-main"><strong>—</strong><span className="priority-tag priority-moderate"><span/> AI fusion not connected</span></div><p>No fused score is displayed until evaluated models are connected. Review each signal at its source.</p><span className="score-footer">No model connected · opened {relativeTime(encounter.occurred_at)}</span></div>
      <div className="summary-metrics"><div><span>LATEST OXYGEN</span><strong>{latestSpo2?`${latestSpo2.numeric_value}%`:"—"}</strong><small>{latestSpo2?`SpO₂ · ${relativeTime(latestSpo2.observed_at)}`:"No SpO₂ recorded"}</small></div><div><span>ENCOUNTER STATUS</span><strong className="metric-status">{STATUS_LABEL[encounter.status]??encounter.status}</strong><small>Opened {relativeTime(encounter.occurred_at)}</small></div><div><span>LAST ACTIVITY</span><strong>{relativeTime(lastEvent?.happened_at??encounter.occurred_at)}</strong><small>{lastEvent?.label??"No recorded activity"}</small></div></div></div>
    <div className="detail-tabs">{tabs.map(({name,icon:Icon})=><button key={name} className={tab===name?"detail-tab active":"detail-tab"} onClick={()=>setTab(name)}><Icon size={16}/>{name}{name==="Imaging"&&` · ${evidenceCounts.imaging}`}{name==="Audio"&&` · ${evidenceCounts.audio}`}{name==="Vitals"&&` · ${evidenceCounts.vitals}`}</button>)}</div>

    {tab==="Overview"&&<div className="overview-grid"><div className="overview-main"><div className="panel-title"><div><span className="page-eyebrow">THE EVIDENCE</span><h2>Four signals, in context.</h2></div><span className="panel-meta">Recorded evidence · no model output</span></div>
      <div className="evidence-grid"><button className="evidence-card" onClick={()=>setTab("Imaging")}><span className="evidence-icon"><ScanLine size={22}/></span><span className="evidence-number">01 / IMAGING · {evidenceCounts.imaging}</span><strong>Chest imaging</strong><p>{evidenceCounts.imaging?`${evidenceCounts.imaging} study attached. Inspect the original before any model output.`:"No study attached yet. Upload one in the Imaging tab."}</p><span className="evidence-link">View imaging <ArrowRight size={15}/></span></button>
        <button className="evidence-card" onClick={()=>setTab("Notes")}><span className="evidence-icon"><FileText size={22}/></span><span className="evidence-number">02 / NOTES · {evidenceCounts.notes}</span><strong>Notes & guidance</strong><p>{evidenceCounts.notes?`${evidenceCounts.notes} clinician note recorded. Guideline citations connect after the NLP service ships.`:"No clinician note recorded yet."}</p><span className="evidence-link">Read notes <ArrowRight size={15}/></span></button>
        <button className="evidence-card" onClick={()=>setTab("Audio")}><span className="evidence-icon"><AudioLines size={22}/></span><span className="evidence-number">03 / AUDIO · {evidenceCounts.audio}</span><strong>Respiratory audio</strong><p>{evidenceCounts.audio?`${evidenceCounts.audio} recording attached. Listen to the original before interpreting.`:"No recording attached yet."}</p><span className="evidence-link">Inspect audio <ArrowRight size={15}/></span></button>
        <button className="evidence-card" onClick={()=>setTab("Vitals")}><span className="evidence-icon"><HeartPulse size={22}/></span><span className="evidence-number">04 / VITALS · {evidenceCounts.vitals}</span><strong>Vitals trend</strong><p>{evidenceCounts.vitals?`${evidenceCounts.vitals} observations recorded with units and source times.`:"No vitals recorded yet — the signal is incomplete."}</p><span className="evidence-link">View trends <ArrowRight size={15}/></span></button></div>
      <div className="ai-brief-card"><div className="ai-brief-head"><Sparkles size={17}/><div><span className="page-eyebrow">AI PRE-REVIEW BRIEF · GROUNDED</span><p>One glance before the evidence: snapshot, signals, gaps — cited from this record only.</p></div>{brief&&<button className="portal-secondary" onClick={()=>setBrief(null)}>Hide</button>}</div>
{brief?<div className="assistant-prose brief-body">{brief}</div>:<button className="portal-primary" disabled={briefBusy} onClick={async()=>{setBriefBusy(true);setActionError("");try{const reply=await fetchBrief(encounter.id);setBrief(reply.answer)}catch(e){setBrief(null);setActionError(errorMessage(e,"The brief could not be generated."))}finally{setBriefBusy(false)}}}>{briefBusy?"Reading the records…":"Generate AI pre-review brief"}</button>}</div><div className="care-panel"><span className="page-eyebrow">REVIEW TIMELINE</span><h2>Every event, in order.</h2><div className="event-list">{encounter.events.map(ev=><div className="event-row" key={ev.id}><span className="event-dot"/><div><strong>{ev.label??ev.event_type}</strong><small>{ev.event_type.replaceAll("_"," ")} · {relativeTime(ev.happened_at)}{ev.actor_name?` · ${ev.actor_name}`:""}</small></div></div>)}{encounter.events.length===0&&<p className="care-empty">No events recorded yet.</p>}</div></div></div>
      <aside className="overview-side"><div className="side-panel"><span className="page-eyebrow">REVIEW LIFECYCLE</span><h2>What happens next</h2><p>Current status: <strong>{STATUS_LABEL[encounter.status]??encounter.status}</strong></p>{transitions.map(s=><button key={s} className={s==="DECIDED"||s==="CLOSED"?"portal-primary":"portal-secondary"} disabled={!!busy} onClick={()=>run("status",()=>updateEncounter(encounter.id,{status:s,reason:reason.trim()||undefined,version:encounter.version}))}>{s==="OPEN"?"Reopen review":s==="REVIEWING"?"Move to review":"Mark reviewed"}</button>)}{transitions.length===0&&<p className="care-empty">This encounter is closed. Reopen to continue review.</p>}<textarea rows={2} placeholder="Reason (recorded in the timeline)" value={reason} onChange={e=>setReason(e.target.value)}/></div>
        <div className="side-panel"><span className="page-eyebrow">PATIENT CONTEXT</span><h2>Shared by the patient</h2><div className="context-list">{encounter.patientContext.map(c=><div className="context-chip" key={c.id}><span>{c.category.replaceAll("_"," ")}</span><strong>{c.label}</strong>{c.detail&&<small>{c.detail}</small>}<small className="context-meta">{c.entered_by_role==="PATIENT"?"Entered by patient":"Clinician recorded"} · {relativeTime(c.recorded_at)}</small></div>)}{encounter.patientContext.length===0&&<p className="care-empty">No background context shared by this patient yet.</p>}</div></div></aside></div>}

    {tab==="Imaging"&&<div className="evidence-layout"><div className="content-panel"><span className="page-eyebrow">CHEST IMAGING · ORIGINAL FIRST</span><h2>Original studies</h2><div className="enc-media-list">{encounter.imaging.map((img:ImagingRow)=><div className="enc-media" key={img.id}>{(img.content_type==="image/jpeg"||img.content_type==="image/png")?<img src={mediaUrl("imaging",img.id)} alt={`Chest imaging study #${img.id}`}/>:<div className="enc-media-fallback"><ScanLine size={26}/><span>{img.content_type} — open the file externally</span><a href={mediaUrl("imaging",img.id)} target="_blank" rel="noreferrer">Open file</a></div>}<div className="enc-media-meta"><strong>{img.original_name??"Imaging study"}</strong><small>{img.modality}{img.view_position?` · ${img.view_position}`:""} · {img.acquired_at?new Date(img.acquired_at).toLocaleDateString("en"):"acquisition date not set"} · attached {relativeTime(img.created_at)}</small>{img.note&&<small>{img.note}</small>}<small>Model focus overlay connects after trained inference — inspect the original.</small></div></div>)}{encounter.imaging.length===0&&<p className="care-empty">No imaging attached. Upload a JPEG, PNG or DICOM study below.</p>}</div>
        <div className="enc-upload"><span className="page-eyebrow">ATTACH A STUDY</span><input type="file" accept="image/jpeg,image/png,application/dicom" aria-label="Imaging file" onChange={e=>{const file=e.target.files?.[0];if(file)run("img",async()=>{const form=new FormData();form.append("file",file);if(imagingForm.viewPosition)form.append("viewPosition",imagingForm.viewPosition);if(imagingForm.note)form.append("note",imagingForm.note);await uploadImaging(encounter.id,form)})}}/><div className="enc-upload-row"><select aria-label="View position" value={imagingForm.viewPosition} onChange={e=>setImagingForm({...imagingForm,viewPosition:e.target.value})}><option value="">View position…</option><option value="PA">PA</option><option value="AP">AP</option><option value="LATERAL">Lateral</option><option value="OTHER">Other</option></select><input placeholder="Note (optional)" value={imagingForm.note} onChange={e=>setImagingForm({...imagingForm,note:e.target.value})}/></div><small>{busy==="img"?"Uploading…":"JPEG, PNG or DICOM · max 25 MB · stored outside the web root"}</small></div></div>
      <aside className="evidence-aside"><ScanLine size={23}/><h2>Imaging context</h2><p>The vision model connects after dataset evaluation. Until then this tab keeps the original study, metadata and provenance only.</p><div className="data-row"><span>Model result</span><strong>Not available</strong></div><div className="inline-note"><Info size={16}/> Missing imaging is an incomplete signal — it is not evidence of normal findings.</div></aside></div>}

    {tab==="Notes"&&<div className="evidence-layout"><div className="content-panel"><span className="page-eyebrow">CLINICAL NOTES · CLINICIAN OWNED</span><h2>Recorded notes</h2><div className="note-list">{encounter.notes.map(n=><div className="note-row" key={n.id}><small>{n.author} · {relativeTime(n.created_at)} · v{n.version}</small><p>{n.body}</p></div>)}{encounter.notes.length===0&&<p className="care-empty">No notes recorded for this encounter yet.</p>}</div><div className="care-panel" style={{marginTop:18}}><span className="page-eyebrow">NLP EXTRACTION · MODEL TAGGED</span><h3>Extracted entities</h3>{(encounter.noteEntities??[]).length===0?<p className="care-empty">No entity extraction has been stored for this encounter yet. The NLP worker posts entities through POST /doctor/me/notes/:noteId/entities.</p>:<div className="citation-row">{(encounter.noteEntities??[]).map(e=><span key={e.id} className="gchip" title={`${e.entity_type}${e.section?` · ${e.section}`:""}${e.temporality?` · ${e.temporality}`:""} · ${e.model_version}`}>{e.text}{e.negation?" · negated":""}{e.uncertainty?" · uncertain":""}</span>)}</div>}</div>
        <div className="enc-upload"><span className="page-eyebrow">ADD A NOTE</span><textarea rows={4} placeholder="Clinical observations, plan discussion, follow-up intent…" value={noteDraft} onChange={e=>setNoteDraft(e.target.value)}/>
<div className="enc-upload-row"><select aria-label="Insert template" value="" onChange={e=>{const tpl=(templates??[]).find(t=>String(t.id)===e.target.value);if(tpl)setNoteDraft(v=>(v?v+"\n\n":"")+tpl.body)}}><option value="">Insert template…</option>{(templates??[]).map(t=><option key={t.id} value={t.id}>{t.title}{t.shared?" · shared":" · mine"}</option>)}</select><button className="portal-secondary" onClick={()=>setShowTemplateSave(v=>!v)}>{showTemplateSave?"Cancel":"Save note as template"}</button></div>
{showTemplateSave&&<div className="enc-upload-row"><input placeholder="Template title" value={templateForm.title} onChange={e=>setTemplateForm({...templateForm,title:e.target.value})}/><select aria-label="Template visit type" value={templateForm.visitType} onChange={e=>setTemplateForm({...templateForm,visitType:e.target.value})}><option value="">All visit types</option><option value="EMERGENCY">Emergency</option><option value="FOLLOW_UP">Follow-up</option><option value="CONSULTATION">Consultation</option></select><button className="portal-primary" disabled={templateForm.title.trim().length<2||noteDraft.trim().length<4||!!busy} onClick={()=>run("tpl",async()=>{await createNoteTemplate({title:templateForm.title.trim(),body:noteDraft.trim(),visitType:templateForm.visitType||undefined});setTemplateForm({title:"",visitType:""});setShowTemplateSave(false);setTemplates(null)})}>{busy==="tpl"?"Saving…":"Save template"}</button></div>}
<button className="portal-primary" disabled={noteDraft.trim().length<5||!!busy} onClick={()=>run("note",async()=>{await addEncounterNote(encounter.id,noteDraft.trim());setNoteDraft("")})}>{busy==="note"?"Saving…":"Save note"}</button></div></div>
      <aside className="evidence-aside"><BookOpen size={23}/><h2>Guideline support</h2><p>No guideline passage is retrieved yet. The live feature will cite the exact title, version, section and passage.</p><div className="inline-note"><Info size={16}/> No citation, no recommendation. We do not invent guideline text.</div></aside></div>}

    {tab==="Audio"&&<div className="evidence-layout"><div className="content-panel"><span className="page-eyebrow">AUSCULTATION & VOICE · ORIGINAL FIRST</span><h2>Recordings</h2><div className="enc-media-list">{encounter.audio.map((a:AudioRow)=><div className="enc-media" key={a.id}><audio controls preload="none" src={mediaUrl("audio",a.id)} aria-label={`${a.kind} recording`}/><div className="enc-media-meta"><strong>{a.kind==="VOICE"?"Voice intake":"Lung sounds"}{a.body_location?` · ${a.body_location}`:""}</strong><small>{a.recorded_at?`recorded ${new Date(a.recorded_at).toLocaleString("en")} · `:""}{a.duration_seconds?`${Math.round(a.duration_seconds)}s · `:""}attached {relativeTime(a.created_at)}</small>{a.note&&<small>{a.note}</small>}<small>No automatic classification or transcript yet — the audio service connects after evaluation.</small></div></div>)}{encounter.audio.length===0&&<p className="care-empty">No recording attached. Upload a WAV, MP3, M4A or WebM clip below.</p>}</div>
        <div className="enc-upload"><span className="page-eyebrow">ATTACH A RECORDING</span><input type="file" accept="audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/webm" aria-label="Audio file" onChange={e=>{const file=e.target.files?.[0];if(file)run("aud",async()=>{const form=new FormData();form.append("file",file);form.append("kind",audioForm.kind);if(audioForm.bodyLocation)form.append("bodyLocation",audioForm.bodyLocation);if(audioForm.note)form.append("note",audioForm.note);await uploadAudio(encounter.id,form)})}}/><div className="enc-upload-row"><select aria-label="Recording kind" value={audioForm.kind} onChange={e=>setAudioForm({...audioForm,kind:e.target.value})}><option value="AUSCULTATION">Auscultation</option><option value="VOICE">Voice intake</option></select><input placeholder="Body location (e.g. left base)" value={audioForm.bodyLocation} onChange={e=>setAudioForm({...audioForm,bodyLocation:e.target.value})}/></div><small>{busy==="aud"?"Uploading…":"WAV, MP3, M4A or WebM · max 15 MB"}</small></div></div>
      <aside className="evidence-aside"><AudioLines size={23}/><h2>Audio evidence</h2><p>The planned audio service will mark sound segments and keep speech transcription separate from lung-sound classification.</p><div className="inline-note"><Info size={16}/> Missing audio is an incomplete signal, not evidence of normal lung sounds.</div></aside></div>}

    {tab==="Vitals"&&<div className="evidence-layout"><div className="content-panel"><span className="page-eyebrow">OBSERVATION TREND · RECORDED OBSERVATIONS</span><h2>Oxygen saturation over time</h2><p className="chart-intro">{spo2.length>=2?`Series of ${spo2.length} observations, from ${spo2[0].numeric_value}% to ${spo2[spo2.length-1].numeric_value}%.`:"At least two observations are needed for a trend."}</p>{chartData.length>=2&&<div className="vitals-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{top:10,right:12,left:-20,bottom:0}}><defs><linearGradient id="spGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#409f96" stopOpacity={.24}/><stop offset="100%" stopColor="#409f96" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#e5eeeb" vertical={false}/><XAxis dataKey="time" tickLine={false} axisLine={false} tick={{fontSize:11,fill:"#8b9c98"}}/><YAxis domain={[85,100]} tickLine={false} axisLine={false} tick={{fontSize:11,fill:"#8b9c98"}}/><Tooltip contentStyle={{borderRadius:12,border:"1px solid #dceae6"}} formatter={v=>[`${v}%`,"SpO₂"]}/><Area type="monotone" dataKey="spo2" stroke="#318a82" strokeWidth={3} fill="url(#spGradient)" dot={{r:4,fill:"#318a82",stroke:"white",strokeWidth:2}}/></AreaChart></ResponsiveContainer></div>}
        <details className="chart-table"><summary>View all observations as a table</summary><table><thead><tr><th>Time</th><th>Type</th><th>Value</th><th>Source</th></tr></thead><tbody>{encounter.vitals.map(v=><tr key={v.id}><td>{new Date(v.observed_at).toLocaleString("en",{hour:"2-digit",minute:"2-digit",month:"short",day:"numeric"})}</td><td>{v.type.replaceAll("_"," ")}</td><td>{v.numeric_value} {v.unit}</td><td>{v.source}</td></tr>)}</tbody></table></details>
        <div className="enc-upload"><span className="page-eyebrow">RECORD AN OBSERVATION</span><div className="enc-upload-row"><select aria-label="Vital type" value={vitalType} onChange={e=>setVitalType(e.target.value)}>{VITAL_TYPES.map(t=><option key={t} value={t}>{t.replaceAll("_"," ")} ({vitalUnit(t)})</option>)}</select><input type="number" step="0.1" inputMode="decimal" placeholder={`Value (${vitalUnit(vitalType)})`} value={vitalValue} onChange={e=>setVitalValue(e.target.value)} aria-label="Value"/><input type="datetime-local" aria-label="Observed at" value={vitalAt} onChange={e=>setVitalAt(e.target.value)}/><input placeholder="Source (optional)" value={vitalSource} onChange={e=>setVitalSource(e.target.value)} aria-label="Source"/></div><button className="portal-primary" disabled={!vitalsFormReady||!!busy} onClick={()=>run("vital",async()=>{await addEncounterVital(encounter.id,{type:vitalType,value:Number(vitalValue),observedAt:new Date(vitalAt).toISOString(),source:vitalSource.trim()||undefined});setVitalValue("");setVitalAt("");setVitalSource("")})}>{busy==="vital"?"Recording…":"Record observation"}</button></div></div>
      <aside className="evidence-aside"><HeartPulse size={23}/><h2>Risk context</h2><p>ICU and readmission risk models are not connected. No probability is shown without a validated model result and provenance.</p><div className="data-row"><span>Model result</span><strong>Unavailable</strong></div><div className="data-row"><span>Source series</span><strong>{encounter.vitals.length} observations</strong></div></aside></div>}

    {tab==="Decisions"&&<div className="evidence-layout"><div className="content-panel"><span className="page-eyebrow">CLINICIAN OWNED · SEPARATE FROM MODEL OUTPUT</span><h2>Diagnoses & prescriptions</h2>
        <div className="care-panel"><span className="page-eyebrow">DIAGNOSES</span><div className="clinical-list">{encounter.diagnoses.map(d=><div key={d.id}><div><span className={`care-status ${d.status==="CONFIRMED"?"confirmed":""}`}>{d.status}</span><strong>{d.description}</strong><small>{d.code?`${d.code_system??""} ${d.code}`:"No code entered"} · {relativeTime(d.created_at)}{d.released_at?` · released ${relativeTime(d.released_at)}`:""}</small></div><div className="clinical-actions"><button className="portal-secondary" disabled={!!busy||!!d.released_at||d.status==="RETRACTED"} onClick={()=>run("dx",()=>setDiagnosisStatus(encounter.id,d.id,d.description,d.code,d.status==="WORKING"?"CONFIRMED":"WORKING"))}>{d.status==="WORKING"?"Confirm":"Back to working"}</button><button className="portal-secondary" disabled={!!busy||d.status!=="CONFIRMED"||!!d.released_at} title={d.status!=="CONFIRMED"?"Confirm the diagnosis before sharing it":undefined} onClick={()=>run("dxr",()=>releaseDiagnosis(d.id))}>{d.released_at?"Shared":"Share"}</button><button className="text-danger" disabled={!!busy||d.status==="RETRACTED"} onClick={()=>run("dxv",()=>retractDiagnosis(d.id))}>Retract</button></div></div>)}{encounter.diagnoses.length===0&&<p className="care-empty">No diagnoses recorded for this encounter.</p>}</div>
          <div className="enc-upload"><span className="page-eyebrow">ADD DIAGNOSIS</span><div className="enc-upload-row"><input placeholder="Description" value={dxDraft.description} onChange={e=>setDxDraft({...dxDraft,description:e.target.value})}/><input placeholder="ICD-10 code (optional)" value={dxDraft.code} onChange={e=>setDxDraft({...dxDraft,code:e.target.value})}/></div><button className="portal-primary" disabled={dxDraft.description.trim().length<3||!!busy} onClick={()=>run("adx",async()=>{await addDiagnosis(encounter.id,dxDraft.description.trim(),dxDraft.code.trim());setDxDraft({description:"",code:""})})}>{busy==="adx"?"Saving…":"Add diagnosis"}</button></div></div>
        <div className="care-panel"><span className="page-eyebrow">PRESCRIPTIONS</span><div className="clinical-list">{encounter.prescriptions.map(r=><div key={r.id}><div><span className={`care-status ${r.status==="SIGNED"?"confirmed":""}`}>{r.status}</span><strong>{r.item_name}</strong><small>{r.dose_text??""}{r.frequency_text?` · ${r.frequency_text}`:""} · {r.signed_at?`signed ${relativeTime(r.signed_at)}`:"draft"}{r.released_at?" · released":""}</small></div><div className="clinical-actions"><button className="portal-secondary" disabled={!!busy||r.status!=="DRAFT"} onClick={()=>run("rxs",()=>signPrescription(r.id))}>Sign</button><button className="portal-secondary" disabled={!!busy||r.status!=="SIGNED"||!!r.released_at} onClick={()=>run("rxr",()=>releasePrescription(r.id))}>{r.released_at?"Shared":"Share"}</button>{r.status==="SIGNED"&&<a className="clinical-pdf" href={documentUrl.doctorPrescription(r.id)} target="_blank" rel="noreferrer" aria-label={`Prescription PDF for ${r.item_name}`}><Download size={12}/> PDF</a>}<button className="text-danger" disabled={!!busy||r.status==="VOID"} onClick={()=>run("rxv",()=>voidPrescription(r.id))}>Void</button></div></div>)}{encounter.prescriptions.length===0&&<p className="care-empty">No prescriptions recorded for this encounter.</p>}</div>
          <div className="enc-upload"><span className="page-eyebrow">DRAFT PRESCRIPTION</span><div className="enc-upload-row"><input placeholder="Medication" value={rxDraft.item} onChange={e=>setRxDraft({...rxDraft,item:e.target.value})}/><input placeholder="Instructions" value={rxDraft.instructions} onChange={e=>setRxDraft({...rxDraft,instructions:e.target.value})}/></div><button className="portal-primary" disabled={rxDraft.item.trim().length<2||!!busy} onClick={()=>run("arx",async()=>{await addPrescription(encounter.id,rxDraft.item.trim(),rxDraft.instructions.trim());setRxDraft({item:"",instructions:""})})}>{busy==="arx"?"Drafting…":"Draft prescription"}</button></div></div></div>
      <aside className="evidence-aside explainer-aside"><ShieldCheck size={23}/><h2>Visit explainer</h2>
        {encounter.release?<div className="explainer-sent">
          <p className="care-callout"><CircleCheck size={14}/> Shared with the patient {relativeTime(encounter.release.released_at)} by {encounter.release.released_by}.</p>
          <dl className="explainer-list"><dt>Summary</dt><dd>{encounter.release.summary_text}</dd>
            {encounter.release.findings_text&&<><dt>What we found</dt><dd>{encounter.release.findings_text}</dd></>}
            {encounter.release.next_steps_text&&<><dt>What happens next</dt><dd>{encounter.release.next_steps_text}</dd></>}
            {encounter.release.warning_signs_text&&<><dt>Seek care urgently if</dt><dd>{encounter.release.warning_signs_text}</dd></>}</dl>
          <a className="portal-secondary explainer-pdf" href={documentUrl.doctorVisit(encounter.id)} target="_blank" rel="noreferrer"><Download size={14}/> Visit fiche PDF</a>
          <small>A shared explainer is permanent. Corrections go through a new diagnosis or a message to the patient.</small></div>
        :<form className="explainer-form" onSubmit={e=>{e.preventDefault();run("rel",()=>releaseSummary(encounter.id,{summary:explainer.summary.trim(),findings:explainer.findings.trim(),nextSteps:explainer.nextSteps.trim(),warningSigns:explainer.warningSigns.trim()}))}}>
          <p>Write it the way you would say it at the bedside. Confirmed diagnoses are shared with it; AI output never publishes automatically.</p>
          <button type="button" className="portal-secondary" disabled={!!busy} onClick={async()=>{setBusy("draft");setActionError("");try{const d=await draftExplainer(encounter.id);setExplainer({summary:d.summary,findings:d.findings,nextSteps:d.nextSteps,warningSigns:d.warningSigns});setExplainerDraft({model:d.model,notice:d.notice})}catch(e){setActionError(errorMessage(e,"The assistant could not draft the explainer."))}finally{setBusy("")}}}><Sparkles size={14}/> {busy==="draft"?"Drafting from the chart…":explainerDraft?"Redraft with assistant":"Draft with assistant"}</button>
          {explainerDraft&&<p className="draft-notice"><Sparkles size={13}/> {explainerDraft.notice} <span>{explainerDraft.model}</span></p>}
          <label className="intake-field">Summary<textarea required minLength={10} maxLength={5000} rows={3} placeholder="Why you came in and what we looked at…" value={explainer.summary} onChange={e=>setExplainer({...explainer,summary:e.target.value})}/></label>
          <label className="intake-field">What we found<textarea maxLength={3000} rows={2} placeholder="In plain words…" value={explainer.findings} onChange={e=>setExplainer({...explainer,findings:e.target.value})}/></label>
          <label className="intake-field">What happens next<textarea maxLength={3000} rows={2} placeholder="Medication, follow-up, tests…" value={explainer.nextSteps} onChange={e=>setExplainer({...explainer,nextSteps:e.target.value})}/></label>
          <label className="intake-field">Seek care urgently if<textarea maxLength={2000} rows={2} placeholder="Warning signs to act on…" value={explainer.warningSigns} onChange={e=>setExplainer({...explainer,warningSigns:e.target.value})}/></label>
          <button className="portal-primary" type="submit" disabled={explainer.summary.trim().length<10||!!busy}>{busy==="rel"?"Sharing…":"Share with patient"}</button></form>}
      </aside></div>}

    {reviewOpen&&<Dialog label="Review and plan" className="intake-modal review-modal" onClose={()=>setReviewOpen(false)}><span className="page-eyebrow">CLINICIAN REVIEW · LIVE</span><h2>Review, decide, plan.</h2><p>Every change is recorded in the encounter timeline with your identity and a timestamp. A stale view is refused, so nobody overwrites a colleague's change.</p><label className="intake-field">Status<select value={nextStatus} onChange={e=>setNextStatus(e.target.value)}><option value="">Keep current status</option>{transitions.map(s=><option key={s} value={s}>{STATUS_LABEL[s]??s}</option>)}</select></label><label className="intake-field">Reason (status change)<input value={reason} onChange={e=>setReason(e.target.value)} placeholder="Why the status changes"/></label><label className="intake-field">Care plan<textarea rows={3} value={planDraft} onChange={e=>setPlanDraft(e.target.value)} placeholder="Observation, oxygen, repeat imaging…"/></label><label className="intake-field">Follow-up (optional)<input type="datetime-local" value={followUp} onChange={e=>setFollowUp(e.target.value)}/></label><label className="intake-field">Transfer care to (optional)<select value={transferTo} onChange={e=>setTransferTo(e.target.value)}><option value="">Keep this encounter</option>{roster.map(r=><option key={r.id} value={r.id}>{r.display_name}</option>)}</select></label>{transferTo&&<label className="intake-field">Transfer reason<input value={transferReason} onChange={e=>setTransferReason(e.target.value)} placeholder="Handoff context for the receiving clinician"/></label>}<div className="review-actions"><button className="portal-secondary" onClick={()=>setReviewOpen(false)}>Cancel</button><button className="portal-primary" disabled={!!busy} onClick={()=>run("review",async()=>{const plan=planDraft.trim();const follow=followUp?new Date(followUp).toISOString():"";const changes={status:nextStatus||undefined,reason:reason.trim()||undefined,planText:plan&&plan!==(encounter.plan_text??"")?plan:undefined,followUpAt:follow&&follow.slice(0,16)!==(encounter.follow_up_at??"").slice(0,16)?follow:undefined};if(changes.status||changes.planText||changes.followUpAt)await updateEncounter(encounter.id,{...changes,version:encounter.version});if(transferTo&&transferReason.trim().length>=8)await reassignEncounter(encounter.id,Number(transferTo),transferReason.trim());setTransferTo("");setTransferReason("");setReviewOpen(false)})}>{busy==="review"?"Saving…":"Save review"}</button></div></Dialog>}

    {docsOpen&&<EncounterDocuments encounter={encounter} onClose={()=>setDocsOpen(false)}/>}

    {chatOpen&&<Dialog label="Aeris Assistant" variant="drawer" className="chat-drawer" onClose={()=>setChatOpen(false)}><div className="drawer-head"><div><span className="page-eyebrow">ASSIGNED ENCOUNTER ONLY · GROUNDED</span><h2><Sparkles size={22}/> Aeris Assistant</h2></div><button onClick={()=>setChatOpen(false)} aria-label="Close assistant"><X size={20}/></button></div><div className="drawer-context"><span className="context-dot"/> Asking about {encounter.patient_name} · #{encounter.id}</div><AssistantChat
      post={message => askDoctor(message, encounter.id)}
      starters={["What changed in the vitals series?","Summarise the signals to inspect","What gaps should I close?","Draft a short review note"]}
      scopeNote="Grounded in this encounter's records · citations persisted for audit"
      composeLabel="Ask about this encounter…"
      firstMessage="I'm your grounded triage assistant (prototype). Everything I say comes from this encounter's record with (S#) citations. I don't diagnose."
      onCitation={label => { setTab(tabForCitation(label)); setChatOpen(false); }}
      compact
    /></Dialog>}
  </PortalShell>;
}
