"use client";

import { useState } from "react";
import { CircleDot, Loader2, Send, Sparkles } from "lucide-react";

export type Citation = { id: string; label: string; detail: string };
export type ChatMessage = { sender: "USER" | "ASSISTANT"; content: string; citations?: Citation[]; model?: string };

/**
 * Shared grounded chat UI. All personas go through the same backend contract:
 * scoped context packet + persona prompt + citations + persisted provenance.
 */
export function AssistantChat({
  post, starters, scopeNote, composeLabel, firstMessage, onCitation, compact = false,
}: {
  post: (message: string) => Promise<{ answer: string; citations: Citation[]; model: string }>;
  starters: string[];
  scopeNote: string;
  composeLabel: string;
  firstMessage: string;
  onCitation?: (label: string) => void;
  compact?: boolean;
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
      setMessages(prev => [...prev, { sender: "ASSISTANT", content: reply.answer, citations: reply.citations, model: reply.model }]);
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
          <p className="assistant-prose">{m.content}</p>
          {m.citations && m.citations.length > 0 && <div className="citation-row">{m.citations.map(c =>
            <button key={c.id} type="button" className="gchip" title={c.detail} onClick={() => onCitation?.(c.label)}>
              <CircleDot size={12} /> {c.label} · {c.id}
            </button>)}</div>}
          {m.model && <small className="context-meta">{m.model} · grounded · clinician review advised</small>}
        </div></div>)}
      {busy && <div className="assistant-message"><span className="assistant-avatar">✳</span><p><Loader2 size={13} className="spin" style={{ display: "inline-block", verticalAlign: "-2px" }} /> Reading the authorized records…</p></div>}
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
