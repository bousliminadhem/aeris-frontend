"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Activity, Archive, ArchiveRestore, FileText, Inbox, Lock, MessageSquarePlus, Paperclip, Send, Sparkles, X } from "lucide-react";
import { errorMessage, parseUtc } from "@/lib/api-client";
import { fetchCareTeam, fetchPatientReports, fetchRoster, relativeTime, type CareTeamMember, type PatientReportRow, type RosterRow, humanize} from "@/lib/encounters-api";
import {
  ATTACHMENT_LABEL, fetchDoctorThread, fetchPatientThread, replyDoctorThread, replyPatientThread, setThreadStatus,
  startDoctorThread, startPatientThread, useThreads,
  type Attachment, type AttachmentKind, type MessageRow, type SharedItem, type ThreadDetail,
} from "@/lib/care-api";

type Role = "patient" | "doctor";
const POLL_MS = 20_000;

function when(iso: string | null) {
  const date = parseUtc(iso);
  return date ? date.toLocaleString("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
}

/** Two-pane care-team conversations. Scope (current assignment) is enforced by the API. */
export function CareThreads({ role }: { role: Role }) {
  const router = useRouter();
  const params = useSearchParams();
  const list = useThreads(role);
  const [filter, setFilter] = useState<"OPEN" | "CLOSED" | "ALL">("OPEN");
  const selected = Number(params.get("thread")) || null;
  const sharing = params.get("share") as AttachmentKind | null;
  const to = Number(params.get("to")) || null;
  const [composing, setComposing] = useState(Boolean(sharing || params.has("to")));

  const threads = useMemo(() => (list.data ?? []).filter(t => filter === "ALL" || t.status === filter), [list.data, filter]);

  const open = useCallback((id: number | null) => {
    setComposing(false);
    router.replace(id ? `?thread=${id}` : "?", { scroll: false });
  }, [router]);

  return <div className="threads-layout">
    <aside className="threads-list" aria-label="Conversations">
      <div className="threads-list-head">
        <div className="segmented" role="tablist" aria-label="Filter conversations">
          {(["OPEN", "CLOSED", "ALL"] as const).map(f => <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? "active" : ""} onClick={() => setFilter(f)}>{f === "OPEN" ? "Open" : f === "CLOSED" ? "Closed" : "All"}</button>)}
        </div>
        <button className="portal-primary compact" onClick={() => { setComposing(true); router.replace("?", { scroll: false }); }}><MessageSquarePlus size={15}/> New</button>
      </div>
      {list.mode === "loading" && !list.data && <div className="worklist-skeleton" aria-hidden><span className="skeleton"/><span className="skeleton"/><span className="skeleton"/></div>}
      {list.mode === "error" && <p className="care-empty" role="alert">{list.error}</p>}
      {list.data && threads.length === 0 && <div className="threads-empty"><Inbox size={22}/><p>{filter === "OPEN" ? "No open conversations." : "Nothing here yet."}</p></div>}
      <ul>{threads.map(t => {
        const counterpart = role === "patient" ? t.doctor_name : t.patient_name;
        return <li key={t.id}><button className={`thread-row ${selected === t.id ? "active" : ""} ${t.unread ? "unread" : ""}`} onClick={() => open(t.id)} aria-current={selected === t.id}>
          <span className="thread-avatar" aria-hidden>{counterpart.split(" ").map(x => x[0]).slice(-2).join("")}</span>
          <span className="thread-text"><span className="thread-top"><strong>{t.subject}</strong><small>{relativeTime(t.last_message_at)}</small></span>
            <small>{counterpart}{t.status === "CLOSED" ? " · closed" : ""}</small>
            {t.last_message && <span className="thread-preview">{t.last_sender_role === role.toUpperCase() ? "You: " : ""}{t.last_message}</span>}</span>
          {t.unread > 0 && <span className="thread-badge" aria-label={`${t.unread} unread`}>{t.unread}</span>}
        </button></li>;
      })}</ul>
    </aside>
    <section className="threads-pane">
      {composing
        ? <NewThread role={role} to={to} share={sharing ? { kind: sharing, ref: Number(params.get("ref")) || null } : null}
            onCancel={() => { setComposing(false); router.replace("?", { scroll: false }); }}
            onCreated={id => { void list.reload(); open(id); }}/>
        : selected
          ? <Conversation key={selected} role={role} id={selected} onChanged={() => void list.reload()}/>
          : <div className="threads-placeholder"><span className="threads-orb" aria-hidden/><h2>{role === "patient" ? "Message your care team" : "Patient conversations"}</h2>
              <p>{role === "patient" ? "Ask a question, or share a companion answer, a symptom guide report or your home readings so your doctor can explain them." : "Messages from your assigned patients, with anything they shared frozen exactly as they saw it."}</p></div>}
    </section>
  </div>;
}

function Conversation({ role, id, onChanged }: { role: Role; id: number; onChanged: () => void }) {
  const [thread, setThread] = useState<ThreadDetail | null>(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  // The parent passes a fresh callback each render; keep the latest without re-subscribing.
  const changed = useRef(onChanged);
  useEffect(() => { changed.current = onChanged; }, [onChanged]);

  const load = useCallback(async (quiet = false) => {
    try {
      const data = await (role === "patient" ? fetchPatientThread(id) : fetchDoctorThread(id));
      setThread(data); setError("");
      if (!quiet) changed.current();
    } catch (e) { if (!quiet) setError(errorMessage(e, "This conversation is not available.")); }
  }, [role, id]);

  useEffect(() => {
    // Initial fetch, then a light poll while the tab is visible.
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(true); }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const count = thread?.messages.length ?? 0;
  useEffect(() => { end.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "end" }); }, [count, reduced]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setBusy(true); setSendError("");
    try {
      await (role === "patient" ? replyPatientThread(id, body) : replyDoctorThread(id, body));
      setDraft("");
      await load(true); changed.current();
    } catch (e) { setSendError(errorMessage(e, "The message was not sent.")); }
    finally { setBusy(false); }
  }

  async function toggleStatus() {
    if (!thread) return;
    setBusy(true); setSendError("");
    try { await setThreadStatus(id, thread.status === "OPEN" ? "CLOSED" : "OPEN"); await load(true); changed.current(); }
    catch (e) { setSendError(errorMessage(e, "The conversation status was not changed.")); }
    finally { setBusy(false); }
  }

  if (error) return <div className="threads-placeholder"><h2>Conversation unavailable</h2><p role="alert">{error}</p></div>;
  if (!thread) return <div className="conversation-skeleton" aria-busy><span className="skeleton"/><span className="skeleton"/><span className="skeleton"/></div>;
  const closed = thread.status === "CLOSED";
  const counterpart = role === "patient" ? thread.doctor_name : thread.patient_name;

  return <div className="conversation">
    <header className="conversation-head">
      <div><span className="page-eyebrow">{closed ? "Closed" : "Open"} · started {when(thread.created_at)}</span><h2>{thread.subject}</h2><small>With {counterpart}{thread.encounter_id ? ` · encounter #${thread.encounter_id}` : ""}</small></div>
      {role === "doctor" && <button className="portal-secondary" disabled={busy} onClick={toggleStatus}>{closed ? <><ArchiveRestore size={15}/> Reopen</> : <><Archive size={15}/> Close</>}</button>}
    </header>
    <div className="conversation-body" aria-live="polite">
      <AnimatePresence initial={false}>
        {thread.messages.map(m => <motion.div key={m.id} className={`bubble-row ${m.sender_role === role.toUpperCase() ? "mine" : "theirs"}`}
          initial={reduced ? false : { opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}>
          <Bubble message={m} mine={m.sender_role === role.toUpperCase()}/>
        </motion.div>)}
      </AnimatePresence>
      <div ref={end}/>
    </div>
    {closed && role === "patient"
      ? <p className="conversation-closed"><Lock size={14}/> Your care team closed this conversation. Start a new one if you need to.</p>
      : <form className="conversation-compose" onSubmit={send}>
          {sendError && <p className="auth-error" role="alert">{sendError}</p>}
          <label className="sr-only" htmlFor={`reply-${id}`}>Reply</label>
          <textarea id={`reply-${id}`} rows={2} maxLength={4000} value={draft} placeholder={role === "doctor" ? "Explain in plain language…" : "Write to your care team…"}
            onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}/>
          <div className="compose-foot"><small>{role === "patient" ? "Not for emergencies. Call your local emergency number if you feel unsafe." : "Ctrl + Enter to send · every message is part of the record"}</small>
            <button className="portal-primary" type="submit" disabled={busy || !draft.trim()}><Send size={15}/> {busy ? "Sending…" : "Send"}</button></div>
        </form>}
  </div>;
}

function Bubble({ message, mine }: { message: MessageRow; mine: boolean }) {
  return <div className="bubble">
    <div className="bubble-meta"><strong>{mine ? "You" : message.sender_name}</strong><small>{when(message.created_at)}{mine && message.read_at ? " · read" : ""}</small></div>
    {message.attachment && <SharedCard item={message.attachment}/>}
    <p>{message.body}</p>
  </div>;
}

/** Frozen copy of what the patient shared, labelled with where it came from. */
function SharedCard({ item }: { item: SharedItem }) {
  const Icon = item.kind === "ASSISTANT_ANSWER" ? Sparkles : item.kind === "SYMPTOM_REPORT" ? FileText : Activity;
  return <div className={`shared-card kind-${item.kind.toLowerCase()}`}>
    <div className="shared-card-head"><Icon size={15}/><strong>{ATTACHMENT_LABEL[item.kind]}</strong></div>
    {item.kind === "ASSISTANT_ANSWER" && <>{item.question && <p className="shared-q">“{item.question}”</p>}<p className="shared-a">{item.answer}</p></>}
    {item.kind === "SYMPTOM_REPORT" && item.report && <><p className="shared-a"><strong>{item.report.headline}</strong></p><span className={`care-status ${item.report.urgency === "routine" ? "confirmed" : ""}`}>{item.report.urgency}</span></>}
    {item.kind === "VITALS_SNAPSHOT" && <ul className="shared-vitals">{(item.readings ?? []).slice(0, 8).map((r, i) => <li key={i}><span>{humanize(r.type)}</span><strong>{r.numeric_value} {r.unit}</strong><small>{when(r.recorded_at)}</small></li>)}
      {(item.readings ?? []).length === 0 && <li><span>No readings at the time of sharing</span></li>}</ul>}
    <small className="shared-provenance">{item.provenance}</small>
  </div>;
}

function NewThread({ role, to, share, onCancel, onCreated }: {
  role: Role;
  to?: number | null;
  share: Attachment | null;
  onCancel: () => void;
  onCreated: (id: number) => void;
}) {
  const [team, setTeam] = useState<CareTeamMember[] | null>(null);
  const [roster, setRoster] = useState<RosterRow[] | null>(null);
  const [reports, setReports] = useState<PatientReportRow[]>([]);
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState(share?.kind === "ASSISTANT_ANSWER" ? "Can you explain this answer?" : share?.kind === "VITALS_SNAPSHOT" ? "My home readings" : "");
  const [body, setBody] = useState("");
  const [attachment, setAttachment] = useState<Attachment | null>(share);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (role === "patient") {
      fetchCareTeam().then(t => { setTeam(t); const pick = t.find(m => m.id === to) ?? (t.length === 1 ? t[0] : null); if (pick) setRecipient(String(pick.id)); }).catch(e => { setTeam([]); setError(errorMessage(e, "Your care team could not be loaded.")); });
      fetchPatientReports().then(setReports).catch(() => setReports([]));
    } else {
      fetchRoster().then(setRoster).catch(e => { setRoster([]); setError(errorMessage(e, "Your roster could not be loaded.")); });
    }
  }, [role, to]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const created = role === "patient"
        ? await startPatientThread({ doctorId: Number(recipient), subject: subject.trim(), body: body.trim(), attachment: attachment ?? undefined })
        : await startDoctorThread({ patientId: Number(recipient), subject: subject.trim(), body: body.trim() });
      onCreated(created.id);
    } catch (e) { setError(errorMessage(e, "The conversation could not be started.")); }
    finally { setBusy(false); }
  }

  const people = role === "patient" ? (team ?? []).map(d => ({ id: d.id, name: d.display_name, hint: d.specialty })) : (roster ?? []).map(p => ({ id: p.id, name: p.display_name, hint: null }));
  const ready = recipient && subject.trim().length >= 3 && body.trim().length >= 1;

  return <form className="new-thread" onSubmit={submit}>
    <div className="conversation-head"><div><span className="page-eyebrow">New conversation</span><h2>{role === "patient" ? "Write to your doctor" : "Write to a patient"}</h2></div><button type="button" className="icon-button" onClick={onCancel} aria-label="Cancel"><X size={16}/></button></div>
    {error && <p className="auth-error" role="alert">{error}</p>}
    <label className="intake-field">{role === "patient" ? "Doctor" : "Patient"}
      <select required value={recipient} onChange={e => setRecipient(e.target.value)}><option value="">{(team ?? roster) === null ? "Loading…" : "Choose…"}</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}{p.hint ? ` · ${p.hint}` : ""}</option>)}</select>
    </label>
    {role === "patient" && team?.length === 0 && <p className="care-empty">You have no assigned doctor yet. Book an appointment first, then you can message them here.</p>}
    <label className="intake-field">Subject<input required minLength={3} maxLength={160} value={subject} onChange={e => setSubject(e.target.value)} placeholder="What is this about?"/></label>
    <label className="intake-field">Message<textarea required rows={5} maxLength={4000} value={body} onChange={e => setBody(e.target.value)} placeholder={role === "patient" ? "Describe your question in your own words…" : "Plain-language explanation for the patient…"}/></label>
    {role === "patient" && <fieldset className="attach-picker"><legend><Paperclip size={14}/> Share with your doctor (optional)</legend>
      <div className="attach-options">
        <button type="button" className={!attachment ? "active" : ""} onClick={() => setAttachment(null)}>Nothing</button>
        {share?.kind === "ASSISTANT_ANSWER" && <button type="button" className={attachment?.kind === "ASSISTANT_ANSWER" ? "active" : ""} onClick={() => setAttachment(share)}><Sparkles size={14}/> The companion answer</button>}
        <button type="button" className={attachment?.kind === "VITALS_SNAPSHOT" ? "active" : ""} onClick={() => setAttachment({ kind: "VITALS_SNAPSHOT" })}><Activity size={14}/> My recent home readings</button>
        {reports.slice(0, 4).map(r => <button type="button" key={r.id} className={attachment?.kind === "SYMPTOM_REPORT" && attachment.ref === r.id ? "active" : ""} onClick={() => setAttachment({ kind: "SYMPTOM_REPORT", ref: r.id })}><FileText size={14}/> {r.report_json?.headline ?? "Symptom guide"} · {relativeTime(r.created_at)}</button>)}
      </div>
      <small>A frozen copy is attached exactly as you see it now, labelled with where it came from.</small>
    </fieldset>}
    <div className="review-actions"><button type="button" className="portal-secondary" onClick={onCancel}>Cancel</button><button className="portal-primary" type="submit" disabled={!ready || busy}><Send size={15}/> {busy ? "Sending…" : "Send"}</button></div>
  </form>;
}
