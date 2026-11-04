"use client";

import { useState } from "react";
import { Download, FileHeart, FileSignature, FileText, Pill, Sparkles } from "lucide-react";
import { Dialog } from "@/components/dialog";
import { errorMessage } from "@/lib/api-client";
import type { EncounterChart } from "@/lib/encounters-api";
import { LETTER_LABEL, documentUrl, draftLetter, issueLetter, type LetterKind } from "@/lib/documents-api";

const LETTER_HINT: Record<LetterKind, string> = {
  REFERRAL: "To a colleague: reason, relevant history, current treatment, your question.",
  HANDOFF: "To the next treating clinician: situation, background, assessment, open actions.",
  ATTENDANCE: "States that the patient attended on the visit date. No clinical details.",
};

/**
 * Every document for one encounter in one place. PDFs come straight from the
 * API; a letter is the clinician's own text, optionally started from an
 * assistant draft that must be reviewed before it is issued.
 */
export function EncounterDocuments({ encounter, onClose }: { encounter: EncounterChart; onClose: () => void }) {
  const signed = encounter.prescriptions.filter(p => p.status === "SIGNED");
  const [kind, setKind] = useState<LetterKind>("REFERRAL");
  const [recipient, setRecipient] = useState("");
  const [purpose, setPurpose] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [drafted, setDrafted] = useState<{ model: string; notice: string } | null>(null);
  const [busy, setBusy] = useState<"" | "draft" | "issue">("");
  const [error, setError] = useState("");
  const [issued, setIssued] = useState(false);

  const draft = async () => {
    setBusy("draft"); setError(""); setIssued(false);
    try {
      const result = await draftLetter(encounter.id, { kind, recipient: recipient.trim() || undefined, purpose: purpose.trim() || undefined });
      setSubject(result.subject); setBody(result.body); setDrafted({ model: result.model, notice: result.notice });
    } catch (e) {
      setError(errorMessage(e, "The assistant could not draft this letter."));
    } finally { setBusy(""); }
  };

  const issue = async () => {
    setBusy("issue"); setError(""); setIssued(false);
    try {
      await issueLetter(encounter.id, { kind, recipient: recipient.trim() || undefined, subject: subject.trim(), body: body.trim(), assistantDrafted: drafted !== null });
      setIssued(true);
    } catch (e) {
      setError(errorMessage(e, "The letter could not be issued."));
    } finally { setBusy(""); }
  };

  const pdfLink = (href: string, label: string, detail: string, Icon: typeof FileText) =>
    <a className="doc-row" href={href} target="_blank" rel="noreferrer"><Icon size={18}/><span><strong>{label}</strong><small>{detail}</small></span><Download size={15}/></a>;

  return <Dialog label="Encounter documents" className="intake-modal documents-modal" onClose={onClose}>
    <span className="page-eyebrow">DOCUMENTS · #{encounter.id}</span>
    <h2>Documents for {encounter.patient_name}</h2>
    <div className="doc-list">
      {pdfLink(documentUrl.diagnostic(encounter.id), "Diagnostic report", "Vitals, signals, notes, decisions and timeline. For clinicians.", FileText)}
      {pdfLink(documentUrl.fiche(encounter.patient_id), "Patient fiche", "Identification, background, measurements and visit history.", FileHeart)}
      {encounter.release
        ? pdfLink(documentUrl.doctorVisit(encounter.id), "Visit fiche", "Exactly what the patient received for this visit.", FileSignature)
        : <div className="doc-row disabled" aria-disabled="true"><FileSignature size={18}/><span><strong>Visit fiche</strong><small>Available once you share the visit explainer.</small></span></div>}
      {signed.map(p => <a key={p.id} className="doc-row" href={documentUrl.doctorPrescription(p.id)} target="_blank" rel="noreferrer"><Pill size={18}/><span><strong>Prescription · {p.item_name}</strong><small>Signed{p.released_at ? " · shared with the patient" : " · not shared yet"}</small></span><Download size={15}/></a>)}
      {signed.length === 0 && <div className="doc-row disabled" aria-disabled="true"><Pill size={18}/><span><strong>Prescription</strong><small>Sign a prescription to print it.</small></span></div>}
    </div>

    <div className="letter-composer">
      <span className="page-eyebrow">WRITE A LETTER</span>
      <div className="letter-kinds" role="radiogroup" aria-label="Letter type">
        {(Object.keys(LETTER_LABEL) as LetterKind[]).map(k =>
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "selected" : ""} onClick={() => { setKind(k); setIssued(false); }}>{LETTER_LABEL[k]}</button>)}
      </div>
      <p className="care-panel-lede">{LETTER_HINT[kind]}</p>
      <div className="enc-upload-row">
        <label className="intake-field">To<input value={recipient} maxLength={160} onChange={e => setRecipient(e.target.value)} placeholder={kind === "ATTENDANCE" ? "To whom it may concern" : "Dr. … , Pulmonology"}/></label>
        <label className="intake-field">Purpose (for the draft)<input value={purpose} maxLength={400} onChange={e => setPurpose(e.target.value)} placeholder="e.g. persistent hypoxaemia, please assess"/></label>
      </div>
      <button type="button" className="portal-secondary" disabled={!!busy} onClick={draft}><Sparkles size={14}/> {busy === "draft" ? "Drafting from the chart…" : body ? "Redraft with assistant" : "Draft with assistant"}</button>
      {drafted && <p className="draft-notice"><Sparkles size={13}/> {drafted.notice} <span>{drafted.model}</span></p>}
      <label className="intake-field">Subject<input value={subject} maxLength={160} onChange={e => setSubject(e.target.value)} placeholder="Referral for …"/></label>
      <label className="intake-field">Letter<textarea rows={9} maxLength={6000} value={body} onChange={e => setBody(e.target.value)} placeholder="Write the letter, or start from an assistant draft and edit it."/></label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      {issued && <p className="care-success" role="status">Letter issued and saved as a PDF. The export is recorded in the audit log.</p>}
      <div className="review-actions">
        <button type="button" className="portal-secondary" onClick={onClose}>Close</button>
        <button type="button" className="portal-primary" disabled={!!busy || subject.trim().length < 3 || body.trim().length < 20} onClick={issue}><FileSignature size={14}/> {busy === "issue" ? "Issuing…" : "Sign and download PDF"}</button>
      </div>
    </div>
  </Dialog>;
}
