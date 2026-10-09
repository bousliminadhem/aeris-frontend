"use client";

import { useState } from "react";
import { Check, CircleAlert, Info, PenLine, Plus, Trash2, X } from "lucide-react";
import { CareSyncStatus } from "@/components/care-sync-status";
import { CONTEXT_LABEL, relativeTime, usePatientContext } from "@/lib/encounters-api";

const CATEGORY_ORDER = ["ALLERGY", "MEDICATION", "CONDITION", "SURGERY_HISTORY", "FAMILY_HISTORY", "SMOKING", "QUESTION", "CONCERN"] as const;

export function PatientContextManager() {
  const { entries, mode, error, add, edit, retract } = usePatientContext();
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState("ALLERGY");
  const [label, setLabel] = useState("");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editDetail, setEditDetail] = useState("");

  async function submit() {
    setFormError("");
    if (label.trim().length < 2) { setFormError("Give the entry a short name."); return; }
    setBusy(true);
    try {
      await add(category, label.trim(), detail.trim());
      setLabel(""); setDetail(""); setShowForm(false);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not save");
    } finally { setBusy(false); }
  }

  return <section className="care-panel patient-context-panel" id="background">
    <div className="care-panel-header"><div><Info size={19} /><span>My background & questions</span></div>
      <button className="portal-primary" onClick={() => setShowForm(v => !v)}>{showForm ? <><X size={15} /> Close</> : <><Plus size={15} /> Add entry</>}</button>
    </div>
    <p className="care-panel-lede">Allergies, medications, conditions, history, questions and concerns. Your care team sees these with your name and time on every entry — nothing is ever removed silently.</p>
    <CareSyncStatus mode={mode} error={error} />
    {showForm && <div className="patient-context-form">
      {formError && <p className="auth-error" role="alert">{formError}</p>}
      <label>What is this about?<select value={category} onChange={e => setCategory(e.target.value)}>
        {CATEGORY_ORDER.map(c => <option key={c} value={c}>{CONTEXT_LABEL[c]}</option>)}
      </select></label>
      <label>Short name<input value={label} onChange={e => setLabel(e.target.value)} placeholder="e.g. Penicillin, Evening cough, Question about results" /></label>
      <label>Details (optional)<textarea rows={3} value={detail} onChange={e => setDetail(e.target.value)} placeholder="Add helpful context for your care team…" /></label>
      <button className="portal-primary" disabled={busy} onClick={submit}>{busy ? "Saving…" : "Save entry"}</button>
    </div>}
    <div className="patient-context-grid">
      {CATEGORY_ORDER.map(cat => {
        const group = entries.filter(e => e.category === cat);
        if (!group.length) return null;
        return <div className="patient-context-group" key={cat}>
          <span className="page-eyebrow">{CONTEXT_LABEL[cat]}</span>
          {group.map(entry => <div className="context-chip" key={entry.id}>
            <strong>{entry.label}</strong>
            {editing === entry.id ? <>
              <textarea rows={2} value={editDetail} onChange={e => setEditDetail(e.target.value)} />
              <div className="context-actions">
                <button className="portal-primary" onClick={async () => { await edit(entry.id, { detail: editDetail }); setEditing(null); }}><Check size={14} /> Save</button>
                <button className="portal-secondary" onClick={() => setEditing(null)}>Cancel</button>
              </div>
            </> : <>
              {entry.detail && <small>{entry.detail}</small>}
              <small className="context-meta">{entry.entered_by_role === "PATIENT" ? "Entered by you" : "Recorded by your care team"} · {relativeTime(entry.recorded_at)} · v{entry.version}</small>
              {entry.entered_by_role === "PATIENT" && <div className="context-actions">
                <button className="portal-secondary" onClick={() => { setEditing(entry.id); setEditDetail(entry.detail ?? ""); }}><PenLine size={13} /> Edit</button>
                <button className="text-danger" onClick={() => retract(entry.id)}><Trash2 size={13} /> Retract</button>
              </div>}
            </>}
          </div>)}
        </div>;
      })}
    </div>
    {mode === "live" && entries.length === 0 && <div className="care-empty"><CircleAlert size={20} /> Nothing here yet. Add an allergy, a medication, or a question you want your care team to see.</div>}
  </section>;
}
