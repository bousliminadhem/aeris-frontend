import { api, apiBlob } from "@/lib/api-client";

/**
 * Clinical documents. Every PDF is rendered by the API from stored records and
 * scope-checked there; the assistant only drafts text the clinician edits and
 * submits as their own. Drafts are never stored or shown to a patient.
 */

const BASE = "/api/demo";

export const documentUrl = {
  patientVisit: (releaseId: number) => `${BASE}/patient/me/records/${releaseId}/visit.pdf`,
  patientPrescription: (prescriptionId: number) => `${BASE}/patient/me/prescriptions/${prescriptionId}/prescription.pdf`,
  healthSummary: () => `${BASE}/patient/me/health-summary.pdf`,
  doctorVisit: (encounterId: number | string) => `${BASE}/doctor/me/encounters/${encounterId}/visit.pdf`,
  doctorPrescription: (prescriptionId: number) => `${BASE}/doctor/me/prescriptions/${prescriptionId}/prescription.pdf`,
  diagnostic: (encounterId: number | string) => `${BASE}/doctor/me/encounters/${encounterId}/diagnostic.pdf`,
  fiche: (patientId: number | string) => `${BASE}/doctor/me/patients/${patientId}/fiche.pdf`,
};

export type AssistantDraftMeta = { model: string; notice: string };
export type ExplainerDraft = AssistantDraftMeta & { summary: string; findings: string; nextSteps: string; warningSigns: string };
export const draftExplainer = (encounterId: number | string) =>
  api<ExplainerDraft>(`doctor/me/encounters/${encounterId}/release/draft`, "POST", {});

export type LetterKind = "REFERRAL" | "HANDOFF" | "ATTENDANCE";
export const LETTER_LABEL: Record<LetterKind, string> = {
  REFERRAL: "Referral letter",
  HANDOFF: "Care handoff",
  ATTENDANCE: "Attendance certificate",
};
export type LetterDraft = AssistantDraftMeta & { subject: string; body: string };
export const draftLetter = (encounterId: number | string, input: { kind: LetterKind; recipient?: string; purpose?: string }) =>
  api<LetterDraft>(`doctor/me/encounters/${encounterId}/letter/draft`, "POST", input);

export type LetterInput = { kind: LetterKind; recipient?: string; subject: string; body: string; assistantDrafted: boolean };

/** Issues the letter and saves the PDF the API rendered from the clinician's text. */
export async function issueLetter(encounterId: number | string, input: LetterInput) {
  const blob = await apiBlob(`doctor/me/encounters/${encounterId}/letter.pdf`, "POST", input);
  saveBlob(blob, `aeris-${input.kind.toLowerCase()}-${encounterId}.pdf`);
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
