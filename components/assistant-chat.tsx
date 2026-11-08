"use client";
import { SimpleMarkdown } from "@/components/simple-markdown";

import { useState } from "react";
import { AiLoader } from "./ai-loader";
import { CircleDot, MessageSquareShare, Send, Sparkles } from "lucide-react";

export type Citation = { id: string; label: string; detail: string };
export type ChatMessage = { sender: "USER" | "ASSISTANT"; content: string; citations?: Citation[]; model?: string; messageId?: number; removed?: number };

/**
 * Shared grounded chat UI. All personas go through the same backend contract:
 * scoped context packet + persona prompt + citations + persisted provenance.
 */
export function AssistantChat({
  post, starters, scopeNote, composeLabel, firstMessage, onCitation, onShare, shareLabel = "Ask my doctor about this", compact = false,
  thinking = { model: "Grounded assistant", steps: ["Gathers only the records you are allowed to see", "Answers from those records", "Checks every citation against a real source"] },
}: {
  post: (message: string) => Promise<{ answer: string; citations: Citation[]; model: string; messageId?: number; unverifiedCitationsRemoved?: number }>;
  starters: string[];
  scopeNote: string;
  composeLabel: string;
  firstMessage: string;
  onCitation?: (label: string) => void;
  /** Offered under each persisted answer, e.g. to send it to the care team. */
  onShare?: (messageId: number) => void;
  shareLabel?: string;
  compact?: boolean;
  /** What the waiting state says while an answer is being prepared. */
  thinking?: { model: string; steps: string[] };
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true); setError("");
    setMessages(prev => [...prev, { sender: "USER", content: text }]);
    try {
      const reply = await post(text);
      setMessages(prev => [...prev, { sender: "ASSISTANT", content: reply.answer, citations: reply.citations, model: reply.model, messageId: reply.messageId, removed: reply.unverifiedCitationsRemoved }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The assistant could not answer right now.");
    } finally { setBusy(false); }
  }

  return <div className={compact ? "gchat compact" : "gchat"}>
    <div className="gchat-thread" aria-live="polite" aria-relevant="additions">
      <div className="assistant-message"><span className="assistant-avatar">✳</span><p>{firstMessage}</p></div>
      {messages.map((m, i) => m.sender === "USER"
        ? <div className="user-message" key={i}>{m.content}</div>
        : <div className="assistant-message" key={i}><span className="assistant-avatar">✳</span><div>
          <SimpleMarkdown className="assistant-prose" text={m.content}/>
          {m.citations && m.citations.length > 0 && <div className="citation-row">{m.citations.map(c =>
            <button key={c.id} type="button" className="gchip" title={c.detail} onClick={() => onCitation?.(c.label)}>
              <CircleDot size={12} /> {c.label} · {c.id}
            </button>)}</div>}
          {m.removed ? <small className="context-meta">{m.removed} citation{m.removed === 1 ? "" : "s"} that did not match a source {m.removed === 1 ? "was" : "were"} removed.</small> : null}
          {m.model && <small className="context-meta">{m.model} · grounded · clinician review advised</small>}
          {onShare && m.messageId != null && <button type="button" className="share-answer" onClick={() => onShare(m.messageId!)}><MessageSquareShare size={13}/> {shareLabel}</button>}
        </div></div>)}
      {busy && <AiLoader compact kind="mind" model={thinking.model} title="Reading the authorized records" steps={thinking.steps}/>}
      {error && <p className="auth-error" role="alert">{error}</p>}
    </div>
    <div className="assistant-prompt-grid">{starters.map(s => <button type="button" key={s} onClick={() => ask(s)}><Sparkles size={12} /> {s}</button>)}</div>
    <form className="chat-compose" onSubmit={e => { e.preventDefault(); ask(draft); setDraft(""); }}>
      <label className="sr-only" htmlFor={composeLabel}>{composeLabel}</label>
      <div className="chat-compose-row"><input id={composeLabel} value={draft} onChange={e => setDraft(e.target.value)} placeholder={composeLabel} autoComplete="off" />
        <button aria-label="Send" type="submit" disabled={busy}><Send size={16} /></button></div>
      <small><Sparkles size={10} style={{ verticalAlign: "-2px" }} /> {scopeNote}</small>
    </form>
  </div>;
}
