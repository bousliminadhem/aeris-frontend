"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api-client";
import type { AudioAnalysis } from "@/components/audio-analysis";
export { ApiError, errorMessage, parseUtc } from "@/lib/api-client";

/**
 * Typed data access for the clinical core (Phase B1).
 * All calls go through the allowlisted BFF (/api/demo/*) which forwards the
 * caller's bearer token; the API enforces assignment/self scope server-side.
 */

export type EncounterRow = {
  id: number;
  patient_id: number;
  patient_name: string;
  birth_date: string | null;
  occurred_at: string;
  follow_up_at: string | null;
  visit_type: string;
  status: string;
  chief_complaint: string;
  last_event_at: string | null;
  vitals_count: number;
  latest_spo2: number | null;
  nextCursor?: string | null;
  hasMore?: boolean;
};

export type VitalRow = { id: number; observed_at: string; type: string; numeric_value: number; unit: string; source: string };
export type NoteRow = { id: number; author: string; body: string; status: string; version: number; created_at: string };
export type ImagingRow = { id: number; modality: string; view_position: string | null; acquired_at: string | null; original_name: string | null; content_type: string; file_size_bytes: number; note: string | null; status: string; created_at: string; analysis?: ImagingAnalysis | null; analysisSkipped?: "DICOM_NOT_SUPPORTED" | "LATERAL_VIEW" | null };

/**
 * Chest X-ray analysis (CXR worker, called by Spring; the browser never reaches the worker).
 * Field names follow the worker contract; the nursing view only carries status and summaryText.
 */
export type ImagingFinding = { name: string; score: number; probability: number; threshold: number | null; label: "positive" | "negative"; calibrated: boolean; note?: string };
export type ImagingQualityFlag = { code: string; severity: "abstain" | "warning" | "info"; message: string };
export type ImagingOverlay = { finding: string; available: boolean; path?: string };
export type ImagingAnalysis = {
  jobId: number;
  status: "QUEUED" | "PROCESSING" | "COMPLETED" | "ABSTAINED" | "FAILED";
  modelVersion: string | null;
  requestedAt?: string | null;
  completedAt: string | null;
  errorCode: string | null;
  errorMessage?: string | null;
  summaryText: string;
  flagged: string[];
  findings?: ImagingFinding[];
  qualityFlags?: ImagingQualityFlag[];
  overlays?: ImagingOverlay[];
  preprocessingVersion?: string | null;
  inputSha256?: string | null;
  latencyMs?: number | null;
  intendedUse?: string;
  simulated?: boolean;
  simulationNotice?: string;
};
export type AudioRow = { id: number; kind: string; body_location: string | null; device?: string | null; recorded_at: string | null; original_name: string | null; content_type: string; file_size_bytes: number; duration_seconds: number | null; note: string | null; status: string; created_at: string; analysis?: AudioAnalysis | null };
export type ContextRow = { id: number; category: string; label: string; detail: string | null; status: string; entered_by_role: string; version: number; recorded_at: string };
export type EventRow = { id: number; event_type: string; label: string | null; happened_at: string; actor_name: string | null };
export type DiagnosisRow = { id: number; description: string; code_system: string | null; code: string | null; status: string; released_at: string | null; version: number; created_at: string };
export type PrescriptionRow = { id: number; status: string; signed_at: string | null; released_at: string | null; version: number; item_name: string; dose_text: string | null; route_text: string | null; frequency_text: string | null; duration_text: string | null; instructions: string | null };

export type NoteEntityRow = {
  id: number; note_id: number; entity_type: string; text: string; normalized: string | null;
  negation: number | boolean; uncertainty: number | boolean; temporality: string | null; section: string | null;
  start_offset: number | null; end_offset: number | null; confidence: number | null; model_version: string;
};

/** A guideline passage the NLP worker matched to an affirmed, current condition in one of the notes. */
export type GuidelineSuggestionRow = {
  id: number; note_id: number; chunk_id: number; trigger_entity: string; relevance_score: number | null;
  section: string | null; content: string; document_title: string; publisher: string | null; publication_year: number | null;
};
/** Latest entity-extraction run for one note. */
export type NoteExtractionRow = { note_id: number; status: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED"; model_version: string | null; error_message: string | null; completed_at: string | null };

export type EncounterChart = {
  id: number;
  patient_id: number;
  visit_type: string;
  status: string;
  chief_complaint: string;
  plan_text: string | null;
  follow_up_at: string | null;
  occurred_at: string;
  version: number;
  patient_name: string;
  birth_date: string | null;
  vitals: VitalRow[];
  notes: NoteRow[];
  diagnoses: DiagnosisRow[];
  prescriptions: PrescriptionRow[];
  imaging: ImagingRow[];
  audio: AudioRow[];
  audioDemo?: AudioAnalysis[];
  patientContext: ContextRow[];
  events: EventRow[];
  flags?: FlagRow[];
  noteEntities?: NoteEntityRow[];
  guidelineSuggestions?: GuidelineSuggestionRow[];
  noteExtraction?: NoteExtractionRow[];
  /** Present once the clinician has shared the visit explainer with the patient. */
  release?: ReleaseRow | null;
};
export type FlagRow = { id: number; flag_type: string; severity: string; message: string; rule_version: string; created_at: string };
export type ReleaseRow = {
  id: number; summary_text: string; findings_text: string | null; next_steps_text: string | null;
  warning_signs_text: string | null; released_at: string; released_by: string;
};

export type RosterRow = { id: number; display_name: string; birth_date: string | null; phone: string | null; preferred_language: string | null };
export type Fiche = {
  id: number; display_name: string; email: string; birth_date: string | null; phone: string | null;
  preferred_language: string | null; emergency_contact_name: string | null; emergency_contact_phone: string | null;
  context: ContextRow[];
  encounters: { id: number; visit_type: string; status: string; chief_complaint: string; occurred_at: string }[];
};

export const STATUS_LABEL: Record<string, string> = {
  OPEN: "Review needed",
  REVIEWING: "Review in progress",
  DECIDED: "Reviewed",
  CLOSED: "Closed",
};

export const CONTEXT_LABEL: Record<string, string> = {
  ALLERGY: "Allergy",
  MEDICATION: "Medication",
  CONDITION: "Condition",
  SURGERY_HISTORY: "Surgery history",
  FAMILY_HISTORY: "Family history",
  SMOKING: "Smoking",
  QUESTION: "Question for my care team",
  CONCERN: "Concern",
};

const VITAL_UNITS: Record<string, string> = {
  SPO2: "%", HEART_RATE: "bpm", RESP_RATE: "bpm", TEMPERATURE: "C", BP_SYSTOLIC: "mmHg", BP_DIASTOLIC: "mmHg", WEIGHT: "kg",
};
export const VITAL_TYPES = Object.keys(VITAL_UNITS);
export const vitalUnit = (type: string) => VITAL_UNITS[type] ?? "";
const ENUM_LABEL: Record<string, string> = {
  SPO2: "SpO₂", HEART_RATE: "Heart rate", RESP_RATE: "Respiratory rate", TEMPERATURE: "Temperature", BP_SYSTOLIC: "Systolic BP", BP_DIASTOLIC: "Diastolic BP",
  WEIGHT: "Weight", PEAK_FLOW: "Peak flow", BLOOD_GLUCOSE: "Blood glucose", FOLLOW_UP: "Follow-up",
};
/** Readable label for a stored enum (vital types, visit types, categories): "BP_SYSTOLIC" → "Systolic BP", "FAMILY_HISTORY" → "Family history". */
export const humanize = (code: string) => ENUM_LABEL[code] ?? (code.charAt(0) + code.slice(1).toLowerCase()).replaceAll("_", " ");

/** Transparent demo prioritization hint (documented, rule-based — never an AI score). */
export function ruleLevel(spo2: number | null): "Elevated" | "Moderate" | "Lower" | null {
  if (spo2 == null) return null;
  if (spo2 <= 90) return "Elevated";
  if (spo2 <= 94) return "Moderate";
  return "Lower";
}

export const mediaUrl = (resource: "imaging" | "audio", id: number) => `/api/demo/doctor/me/media/${resource}/${id}`;

export function relativeTime(iso: string | null): string {
  if (!iso) return "—";
  const then = new Date(iso.endsWith("Z") ? iso : `${iso}Z`).getTime();
  if (Number.isNaN(then)) return "—";
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export function ageFrom(birthDate: string | null): string {
  if (!birthDate) return "—";
  const birth = new Date(birthDate);
  if (Number.isNaN(birth.getTime())) return "—";
  const years = Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 3600 * 1000));
  return `${years}`;
}

// ————— Doctor encounters —————

export function useDoctorEncounters() {
  const [rows, setRows] = useState<EncounterRow[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setMode("loading");
    try {
      // The list is paged (newest first), so active work is fetched per status as well and merged:
      // review items never fall off the first page behind a run of recently closed encounters.
      const lists = await Promise.all(["", "?status=OPEN", "?status=REVIEWING", "?status=DECIDED"].map(q => api<EncounterRow[]>(`doctor/me/encounters${q}`)));
      const byId = new Map<number, EncounterRow>(); lists.flat().forEach(r => byId.set(r.id, r));
      setRows([...byId.values()].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at) || b.id - a.id));
      setMode("live");
      setError("");
    } catch (e) {
      setRows([]);
      setMode("error");
      setError(e instanceof Error ? e.message : "Could not load encounters");
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  return { rows, mode, error, reload: load };
}

export type CreateEncounterInput = { patientId: number; visitType: string; chiefComplaint: string; occurredAt?: string; planText?: string };
export const createEncounter = (input: CreateEncounterInput) =>
  api<{ id: number }>("doctor/me/encounters", "POST", {
    patientId: input.patientId,
    visitType: input.visitType,
    chiefComplaint: input.chiefComplaint,
    occurredAt: input.occurredAt,
    planText: input.planText,
  });

export const fetchEncounterChart = (id: string | number) => api<EncounterChart>(`doctor/me/encounters/${id}`);
export const fetchRoster = (q?: string) => api<RosterRow[]>(`doctor/me/patients${q ? `?q=${encodeURIComponent(q)}` : ""}`);
export const fetchFiche = (id: string | number) => api<Fiche>(`doctor/me/patients/${id}`);

export type EncounterUpdate = { status?: string; reason?: string; planText?: string; followUpAt?: string; version?: number };
/**
 * One PATCH per review so the change is atomic. `version` is the chart version
 * the clinician is looking at; a stale one is refused with 409.
 */
export const updateEncounter = (id: string | number, changes: EncounterUpdate) =>
  api<{ id: number; status: string; version: number }>(`doctor/me/encounters/${id}`, "PATCH", changes);
export const addEncounterNote = (id: string | number, body: string) =>
  api<{ id: number }>(`doctor/me/encounters/${id}/notes`, "POST", { body });
export const addEncounterVital = (id: string | number, input: { type: string; value: number; observedAt: string; source?: string }) =>
  api<{ id: number }>(`doctor/me/encounters/${id}/vitals`, "POST", input);
export const uploadImaging = (id: string | number, form: FormData) =>
  api<{ id: number; status: string }>(`doctor/me/encounters/${id}/imaging`, "POST", form);
export const uploadAudio = (id: string | number, form: FormData) =>
  api<{ id: number; status: string }>(`doctor/me/encounters/${id}/audio`, "POST", form);
/** Re-queues lung-sound analysis for a recording whose last job failed (or was never analysed). */
export const rerunAudioAnalysis = (encounterId: string | number, audioId: number) =>
  api<{ jobId: number; status: string }>(`doctor/me/encounters/${encounterId}/audio/${audioId}/analysis`, "POST");
export const simulateAudioAnalysis = (encounterId: string | number, audioId: number, preset: "WHEEZES" | "CRACKLES" | "CLEAR") =>
  api<{ jobId: number; status: string; simulated: boolean }>(`doctor/me/encounters/${encounterId}/audio/${audioId}/simulation`, "POST", { preset });
export const loadSyntheticAudioResults = (encounterId: string | number, preset: "WHEEZES" | "CRACKLES" | "CLEAR" = "WHEEZES") =>
  api<{ jobId: number; status: string; modelVersion: string; simulated: boolean }>(`doctor/me/encounters/${encounterId}/audio/simulation`, "POST", { preset });
export type AudioModelStatus = { enabled: boolean; state: "READY" | "LOADING" | "UNAVAILABLE" | "MISCONFIGURED"; modelVersion: string | null; checkedAt: string; queued: number };
export const fetchAudioModelStatus = () => api<AudioModelStatus>("doctor/me/audio-analysis/status");
/** Queues chest X-ray analysis for a study whose last job failed (or was never analysed). */
export const rerunImagingAnalysis = (encounterId: string | number, imagingId: number) =>
  api<{ jobId: number; status: string }>(`doctor/me/encounters/${encounterId}/imaging/${imagingId}/analysis`, "POST");
export const simulateImagingAnalysis = (encounterId: string | number, imagingId: number, preset: "PNEUMONIA" | "PNEUMOTHORAX" | "CLEAR") =>
  api<{ jobId: number; status: string; simulated: boolean }>(`doctor/me/encounters/${encounterId}/imaging/${imagingId}/simulation`, "POST", { preset });
export type NotesModelStatus = { enabled: boolean; state: "READY" | "LOADING" | "UNAVAILABLE"; modelVersion: string | null; checkedAt: string;
  approvedDocuments: number; approvedPassages: number; queued: number };
/** NLP worker status, with the caller's organization's approved guideline corpus. */
export const fetchNotesModelStatus = () => api<NotesModelStatus>("doctor/me/notes-analysis/status");
export type ImagingModelStatus = AudioModelStatus;
export const fetchImagingModelStatus = () => api<ImagingModelStatus>("doctor/me/imaging-analysis/status");
/** Same-origin URL of a stored model focus overlay (path comes from the chart, never built from user input). */
export const overlayUrl = (path: string) => `/api/demo/${path}`;

/**
 * Cardiac risk (heart-risk worker, called by Spring; the browser never reaches the worker).
 * Field names are the worker's; anything not measured is null, never a default.
 */
export type HeartRiskInputs = {
  age: number | null; sex: "male" | "female" | null;
  chest_pain_type: "typical_angina" | "atypical_angina" | "non_anginal" | "asymptomatic" | null;
  resting_bp_mmhg: number | null; cholesterol_mg_dl: number | null; fasting_blood_sugar_over_120: boolean | null;
  resting_ecg: "normal" | "st_t_abnormality" | "lv_hypertrophy" | null;
  max_heart_rate_bpm: number | null; st_depression_mm: number | null;
  st_slope: "upsloping" | "flat" | "downsloping" | null; exercise_angina: boolean | null;
};
export type HeartRiskContribution = { input: keyof HeartRiskInputs; value: unknown; imputed: boolean; log_odds: number; direction: "raises" | "lowers" };
export type HeartRiskAssessment = {
  jobId: number; status: "PROCESSING" | "COMPLETED" | "ABSTAINED" | "FAILED"; modelVersion: string | null;
  requestedAt: string; completedAt: string | null; requestedBy?: string | null;
  errorCode?: string | null; errorMessage?: string | null; retryable?: boolean;
  probability?: number | null; profile?: "clinic" | "intake" | null; profileReason?: string | null;
  thresholds?: { screening: number; confirmatory: number; status: string } | null;
  aboveScreening?: boolean | null; aboveConfirmatory?: boolean | null;
  abstainReasons?: string[]; imputedInputs?: string[]; ignoredInputs?: string[];
  contributions?: HeartRiskContribution[]; baselineLogOdds?: number | null; caveats?: string[];
  intendedUse?: string | null; createdAt?: string | null; sex?: string | null;
  inputs?: Partial<HeartRiskInputs>; inputSha256?: string | null; latencyMs?: number | null;
  simulated?: boolean; simulationNotice?: string; simulationPreset?: "ELEVATED" | "LOWER";
};
type ManifestProfile = {
  inputs: { numeric: string[]; categorical: string[] };
  development_oof: { auroc: number; auroc_ci: [number, number]; brier: number; calibration_slope: number; loso_auroc: number };
  test_once: { auroc: number; auroc_ci: [number, number]; brier: number; calibration_slope: number;
    operating_points: { threshold: number; sensitivity: number; specificity: number; ppv: number; npv: number }[] };
  fairness_flags_dev: string[];
};
export type HeartRiskModel = {
  enabled: boolean; state: "READY" | "LOADING" | "UNAVAILABLE" | "MISCONFIGURED"; modelVersion: string | null;
  profiles: string[] | null; checkedAt: string; assessments: number;
  manifest: null | { model_version: string; created_utc: string; algorithm: string; training_rows: number; training_prevalence: number;
    training_data: string; intended_use: string; thresholds: { screening: number; confirmatory: number; status: string };
    profiles: Record<"clinic" | "intake", ManifestProfile> };
};
export const assessHeartRisk = (encounterId: string | number, inputs: HeartRiskInputs) =>
  api<HeartRiskAssessment>(`doctor/me/encounters/${encounterId}/heart-risk`, "POST", inputs);
export const simulateHeartRisk = (encounterId: string | number, preset: "ELEVATED" | "LOWER") =>
  api<HeartRiskAssessment>(`doctor/me/encounters/${encounterId}/heart-risk/simulation`, "POST", { preset });
/** Latest assessment, or null when none has been run. */
export const getHeartRisk = (encounterId: string | number) =>
  api<HeartRiskAssessment>(`doctor/me/encounters/${encounterId}/heart-risk`).catch(e => { if (e instanceof ApiError && e.isNotFound) return null; throw e; });
export const getHeartRiskHistory = (encounterId: string | number) =>
  api<HeartRiskAssessment[]>(`doctor/me/encounters/${encounterId}/heart-risk/history`);
export const fetchHeartRiskModel = () => api<HeartRiskModel>("doctor/me/heart-risk/model");
/** Nursing read-only view of the latest assessment, or null. */
export const nurseGetHeartRisk = (encounterId: string | number) =>
  api<HeartRiskAssessment>(`nurse/me/encounters/${encounterId}/heart-risk`).catch(e => { if (e instanceof ApiError && e.isNotFound) return null; throw e; });

export const addDiagnosis = (encounterId: string | number, description: string, code: string) =>
  api<{ id: number }>("doctor/me/diagnoses", "POST", { encounterId: Number(encounterId), description, codeSystem: code ? "ICD-10" : null, code: code || null, status: "WORKING" });
export const setDiagnosisStatus = (encounterId: string | number, diagnosisId: number, description: string, code: string | null, status: "WORKING" | "CONFIRMED") =>
  api<{ id: number }>(`doctor/me/diagnoses/${diagnosisId}`, "PATCH", { encounterId: Number(encounterId), description, codeSystem: code ? "ICD-10" : null, code, status });
export const retractDiagnosis = (diagnosisId: number) =>
  api<null>(`doctor/me/diagnoses/${diagnosisId}`, "DELETE");
export const releaseDiagnosis = (diagnosisId: number) =>
  api<{ released: boolean }>(`doctor/me/diagnoses/${diagnosisId}/release`, "POST");
export const addPrescription = (encounterId: string | number, itemName: string, instructions: string) =>
  api<{ id: number }>("doctor/me/prescriptions", "POST", { encounterId: Number(encounterId), itemName, instructions });
export const signPrescription = (prescriptionId: number) =>
  api<{ status: string }>(`doctor/me/prescriptions/${prescriptionId}/sign`, "POST");
export const voidPrescription = (prescriptionId: number) =>
  api<null>(`doctor/me/prescriptions/${prescriptionId}`, "DELETE");
export const releasePrescription = (prescriptionId: number) =>
  api<{ released: boolean }>(`doctor/me/prescriptions/${prescriptionId}/release`, "POST");
export type VisitExplainerInput = { summary: string; findings?: string; nextSteps?: string; warningSigns?: string };
export const releaseSummary = (encounterId: string | number, input: VisitExplainerInput) =>
  api<{ id: number }>(`doctor/me/encounters/${encounterId}/release`, "POST", input);
export const reassignEncounter = (encounterId: string | number, newDoctorId: number, reason: string) =>
  api<{ id: number; doctorId: number }>(`doctor/me/encounters/${encounterId}/reassign`, "POST", { newDoctorId, reason });

// ————— Patient fiche context —————

export function usePatientContext() {
  const [entries, setEntries] = useState<ContextRow[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setMode("loading");
    try {
      setEntries(await api<ContextRow[]>("patient/me/context"));
      setMode("live");
      setError("");
    } catch (e) {
      setEntries([]);
      setMode("error");
      setError(e instanceof Error ? e.message : "Could not load your background");
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  const add = async (category: string, label: string, detail: string) => {
    await api("patient/me/context", "POST", { category, label, detail });
    await load();
  };
  const edit = async (id: number, patch: { label?: string; detail?: string; status?: string }) => {
    await api(`patient/me/context/${id}`, "PATCH", { status: "ACTIVE", ...patch });
    await load();
  };
  const retract = async (id: number) => {
    await api(`patient/me/context/${id}`, "DELETE");
    await load();
  };
  return { entries, mode, error, reload: load, add, edit, retract };
}

// ————— Doctor digest (needs-attention counters) —————

export type DigestEvent = { id: number; encounter_id: number; event_type: string; label: string | null; happened_at: string; actor_name: string | null };
export type DoctorDigest = {
  appointmentsRequested: number;
  encountersOpen: number;
  encountersReviewing: number;
  encountersDecided: number;
  patientsAssigned: number;
  patientContextRecent: number;
  events: DigestEvent[];
};
export const fetchDigest = () => api<DoctorDigest>("doctor/me/digest");

// ————— Note templates —————

export type NoteTemplate = { id: number; title: string; body: string; visit_type: string | null; shared: number; created_at: string };
export const fetchNoteTemplates = (visitType?: string) =>
  api<NoteTemplate[]>(`doctor/me/note-templates${visitType ? `?visitType=${encodeURIComponent(visitType)}` : ""}`);
export const createNoteTemplate = (input: { title: string; body: string; visitType?: string }) =>
  api<{ id: number }>("doctor/me/note-templates", "POST", input);

// ————— Nursing workspace (limited role) —————

export function useNurseEncounters() {
  const [rows, setRows] = useState<EncounterRow[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setMode("loading");
    try {
      // The list endpoint returns the latest 50 only, so active work is fetched per status as well and merged:
      // open encounters never drop out of view behind a run of recently closed ones.
      const lists = await Promise.all(["", "?status=OPEN", "?status=REVIEWING", "?status=DECIDED"].map(q => api<EncounterRow[]>(`nurse/me/encounters${q}`)));
      const byId = new Map<number, EncounterRow>(); lists.flat().forEach(r => byId.set(r.id, r));
      setRows([...byId.values()].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at) || b.id - a.id));
      setMode("live");
      setError("");
    } catch (e) {
      setRows([]);
      setMode("error");
      setError(e instanceof Error ? e.message : "Could not load encounters");
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  return { rows, mode, error, reload: load };
}
export const fetchNurseChart = (id: string | number) => api<EncounterChart>(`nurse/me/encounters/${id}`);
export const nurseAddVital = (id: string | number, input: { type: string; value: number; observedAt: string; source?: string }) =>
  api<{ id: number }>(`nurse/me/encounters/${id}/vitals`, "POST", input);
export const nurseUploadAudio = (id: string | number, form: FormData) =>
  api<{ id: number; status: string }>(`nurse/me/encounters/${id}/audio`, "POST", form);
export const nurseMediaUrl = (resource: "imaging" | "audio", id: number) => `/api/demo/nurse/me/media/${resource}/${id}`;

// ————— Availability engine (weekly rules + unavailability + slot board) —————

export type AvailabilityRule = { id: number; weekday: number; start_minute: number; end_minute: number; slot_minutes: number; zone_id: string; effective_from: string | null; effective_to: string | null; state: string; version: number };
export type Unavailability = { id: number; starts_at_utc: string; ends_at_utc: string; reason: string | null; created_at: string };
export type BoardSlot = { id: number; starts_at_utc: string; ends_at_utc: string; state: string; booked_status: string | null };
export type AvailabilityBoard = { horizonDays: number; rules: AvailabilityRule[]; unavailability: Unavailability[]; slots: BoardSlot[] };

export const fetchAvailability = () => api<AvailabilityBoard>("doctor/me/availability");
export type DaySlot = { id: number; starts_at_utc: string; ends_at_utc: string; state: string; booked_status: string | null; booked_patient: string | null };
export type DaySlots = { date: string; slots: DaySlot[] };
export const fetchAvailabilityDay = (date: string) => api<DaySlots>(`doctor/me/availability/day?date=${encodeURIComponent(date)}`);
export const toggleSlotState = (id: number, state: "OPEN" | "BLOCKED") =>
  api<{ id: number; state: string }>(`doctor/me/slots/${id}/state`, "PATCH", { state });
export const batchSlotState = (ids: number[], state: "OPEN" | "BLOCKED") =>
  api<{ updated: number[]; skipped: { id: string; reason: string }[] }>("doctor/me/slots/batch-state", "POST", { ids, state });
export const addAvailabilityRule = (input: { weekday: number; startMinute: number; endMinute: number; slotMinutes: number; zoneId: string; effectiveFrom?: string; effectiveTo?: string }) =>
  api<{ id: number; generated: number }>("doctor/me/availability/rules", "POST", input);
export const setAvailabilityRuleState = (id: number, state: "ACTIVE" | "PAUSED") =>
  api<{ id: number; generated: number }>(`doctor/me/availability/rules/${id}`, "PATCH", { state });
export const deleteAvailabilityRule = (id: number) => api<null>(`doctor/me/availability/rules/${id}`, "DELETE");
export const addUnavailability = (input: { startsAt: string; endsAt: string; reason?: string }) =>
  api<{ id: number; blockedSlots: number }>("doctor/me/availability/unavailability", "POST", input);
export const deleteUnavailability = (id: number) => api<{ id: number; reopenedSlots: number }>(`doctor/me/availability/unavailability/${id}`, "DELETE");

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const minuteToTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

// ————— Refill requests, notifications, printable records —————

export type RefillRow = { id: number; medication_name: string; note: string | null; status: string; decision_note: string | null; decided_at: string | null; created_at: string; doctor_name?: string; patient_name?: string };
export const refillLabel: Record<string, string> = { REQUESTED: "Requested", APPROVED: "Approved", DENIED: "Declined", FULFILLED: "Fulfilled" };

export function usePatientRefills() {
  const [rows, setRows] = useState<RefillRow[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const load = useCallback(async () => {
    setMode("loading");
    try { setRows(await api<RefillRow[]>("patient/me/refills")); setMode("live"); }
    catch { setRows([]); setMode("error"); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const request = async (doctorId: number, medicationName: string, note?: string) => {
    await api("patient/me/refills", "POST", { doctorId, medicationName, note });
    await load();
  };
  return { rows, mode, reload: load, request };
}

export function useDoctorRefillInbox() {
  const [rows, setRows] = useState<RefillRow[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const load = useCallback(async () => {
    setMode("loading");
    try { setRows(await api<RefillRow[]>("doctor/me/refills")); setMode("live"); }
    catch { setRows([]); setMode("error"); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const decide = async (id: number, action: "APPROVE" | "DENY" | "FULFILL", note?: string) => {
    await api(`doctor/me/refills/${id}`, "PATCH", { action, note });
    await load();
  };
  return { rows, mode, reload: load, decide };
}

export type NotificationItem = { id: number; kind: string; title: string; body: string | null; unread: number; created_at: string };
export function useNotifications(role: "patient" | "doctor" | "nurse") {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const load = useCallback(async () => {
    setMode("loading");
    try {
      const box = await api<{ unreadCount: number; items: NotificationItem[] }>(`${role}/me/notifications`);
      setItems(box.items); setUnreadCount(box.unreadCount); setMode("live");
    } catch { setItems([]); setUnreadCount(0); setMode("error"); }
  }, [role]);
  useEffect(() => { load(); }, [load]);
  const markRead = async (id: number) => { await api(`${role}/me/notifications/${id}/read`, "PATCH", {}); await load(); };
  const markAll = async () => { await api(`${role}/me/notifications/read-all`, "POST", {}); await load(); };
  return { items, unreadCount, mode, reload: load, markRead, markAll };
}

export type PatientRecords = {
  summaries: {
    release_id: number; encounter_id: number; summary_text: string; findings_text: string | null; next_steps_text: string | null;
    warning_signs_text: string | null; released_at: string; visit_at: string; visit_type: string; follow_up_at: string | null; clinician: string;
  }[];
  diagnoses: { description: string; code_system: string | null; code: string | null; encounter_id: number; released_at: string | null; created_at: string }[];
  prescriptions: { id: number; encounter_id: number; item_name: string; dose_text: string | null; route_text: string | null; frequency_text: string | null; duration_text: string | null; instructions: string | null; signed_at: string }[];
};
export const fetchPatientRecords = () => api<PatientRecords>("patient/me/records");
export const printRecordUrl = (releaseId: number) => `/api/demo/patient/me/records/${releaseId}/print`;

// ————— Patient care discovery, health log & symptom guide —————

export type DirectoryDoctor = {
  id: number; name: string; specialty: string; public_bio: string | null; languages: string | null;
  location_label: string | null; clinic_name: string | null; city: string | null;
  latitude: number | null; longitude: number | null; accepting_requests: boolean;
  rating_average: number | null; rating_total: number | null;
  next_available?: string | null; open_week?: number; has_avatar?: boolean;
};
export type DoctorReview = { stars: number; author_label: string; comment: string; created_at: string };
export type DetailSlot = { id: number; starts_at_utc: string; ends_at_utc: string };
export type DoctorDetails = DirectoryDoctor & { reviews: DoctorReview[]; slots: DetailSlot[] };
export const formatNextOpen = (iso: string) => {
  const d = new Date(iso.endsWith("Z") ? iso : `${iso}Z`);
  const today = new Date(); const isToday = d.toDateString() === today.toDateString();
  const isTomorrow = d.toDateString() === new Date(today.getTime() + 86400000).toDateString();
  const time = d.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });
  if (isToday) return `today ${time}`;
  if (isTomorrow) return `tom ${time}`;
  return `${d.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" })} ${time}`;
};
export const fetchPatientDirectory = () => api<DirectoryDoctor[]>("doctors/me/directory");
export const fetchDoctorDetails = (id: string | number) => api<DoctorDetails>(`doctors/${id}/details`);
export const bookSlot = (slotId: number, reason: string) =>
  api<{ id: number }>("patient/me/appointments", "POST", { slotId, reason });

// ----- Appointments (live, both roles) -------------------------------------
export type DoctorAppointmentRow = {
  id: number; patient_id: number; patient_name: string; slot_id: number;
  starts_at_utc: string; ends_at_utc: string; status: string; reason: string | null;
  clinician_note: string | null; proposed_at_utc: string | null; updated_at: string;
};
export type PatientAppointmentRow = {
  id: number; doctor_id: number; doctor_name: string; slot_id: number;
  starts_at_utc: string; ends_at_utc: string; status: string; reason: string | null;
  clinician_note: string | null; proposed_at_utc: string | null; updated_at: string;
};
export type DoctorSlotRow = { id: number; starts_at_utc: string; ends_at_utc: string; zone_id: string | null; state: string; version: number };
export type CareTeamMember = { id: number; display_name: string; specialty: string | null; location_label: string | null };

export const fetchDoctorAppointments = () => api<DoctorAppointmentRow[]>("doctor/me/appointments");
export const fetchPatientAppointments = () => api<PatientAppointmentRow[]>("patient/me/appointments");
export const fetchDoctorSlots = () => api<DoctorSlotRow[]>("doctor/me/slots");
export const fetchCareTeam = () => api<CareTeamMember[]>("patient/me/care-team");

export const doctorAppointmentDecision = (
  id: number,
  action: "CONFIRM" | "DECLINE" | "COMPLETE" | "PROPOSE",
  options?: { proposedSlotId?: number; note?: string },
) => api<{ id: number; status: string }>(`doctor/me/appointments/${id}`, "PATCH", { action, ...options });

export const patientAppointmentDecision = (
  id: number,
  action: "CANCEL" | "ACCEPT_PROPOSAL" | "REJECT_PROPOSAL" | "PROPOSE",
  options?: { proposedSlotId?: number; note?: string },
) => api<{ id: number; status: string }>(`patient/me/appointments/${id}`, "PATCH", { action, ...options });

/** "30 min · CET" — the length of a slot and the zone its time is shown in (the viewer's own). */
export function slotMeta(startIso: string, endIso: string): string {
  const start = new Date(startIso.endsWith("Z") ? startIso : `${startIso}Z`).getTime();
  const end = new Date(endIso.endsWith("Z") ? endIso : `${endIso}Z`).getTime();
  const minutes = Math.round((end - start) / 60000);
  const zone = new Intl.DateTimeFormat("en", { timeZoneName: "short" }).formatToParts(new Date(start)).find(p => p.type === "timeZoneName")?.value ?? "local time";
  return `${Number.isFinite(minutes) && minutes > 0 ? `${minutes} min` : "Visit"} · ${zone}`;
}

export const formatSlotDate = (iso: string) =>
  new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    .format(new Date(iso.endsWith("Z") ? iso : `${iso}Z`));

export const APPOINTMENT_STATUS_LABEL: Record<string, string> = {
  REQUESTED: "Requested",
  CONFIRMED: "Confirmed",
  RESCHEDULE_PROPOSED: "New time proposed",
  DECLINED: "Declined",
  CANCELED: "Canceled",
  COMPLETED: "Completed",
};

export const appointmentStatusClass = (status: string) =>
  `care-status ${status.toLowerCase().replaceAll("_", "-")}`;

export const haversineKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
};

export type PatientVitalRow = { id: number; type: string; numeric_value: number; unit: string; device_note: string | null; shared: number; recorded_at: string };
export const PATIENT_VITAL_TYPES = ["SPO2", "HEART_RATE", "RESP_RATE", "TEMPERATURE", "WEIGHT"] as const;
export const patientVitalUnit = (type: string) => ({ SPO2: "%", HEART_RATE: "bpm", RESP_RATE: "bpm", TEMPERATURE: "C", WEIGHT: "kg" }[type] ?? "");
export function usePatientVitals() {
  const [rows, setRows] = useState<PatientVitalRow[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const load = useCallback(async () => {
    setMode("loading");
    try { setRows(await api<PatientVitalRow[]>("patient/me/vitals")); setMode("live"); }
    catch { setRows([]); setMode("error"); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const add = async (input: { type: string; value: number; recordedAt: string; deviceNote?: string }) => {
    await api("patient/me/vitals", "POST", input);
    await load();
  };
  const remove = async (id: number) => { await api(`patient/me/vitals/${id}`, "DELETE"); await load(); };
  return { rows, mode, reload: load, add, remove };
}

export type GuidanceReport = {
  urgency: "urgent" | "soon" | "routine"; headline: string; guidance: string[]; education: string[];
  symptomsReported: string[]; durationDays: number; vitalsSnapshot: Record<string, number> | null;
  ruleVersion: string; disclaimer: string;
};
export type PatientReportRow = { id: number; kind: string; report_json: GuidanceReport; rule_version: string; status: string; created_at: string; shared_at: string | null; shared_with: string | null };
export const runSymptomCheck = (input: { symptoms: string[]; durationDays: number; note?: string }) =>
  api<{ id: number; report: GuidanceReport }>("patient/me/reports/symptom-check", "POST", input);
export const fetchPatientReports = () => api<PatientReportRow[]>("patient/me/reports");
export const shareReport = (id: number, doctorId?: number) =>
  api<{ id: number; status: string; sharedWith: number }>(`patient/me/reports/${id}/share`, "POST", { doctorId });

export const SYMPTOM_LABEL: Record<string, string> = {
  BREATHLESSNESS_REST: "Breathless at rest",
  BREATHLESSNESS_EXERTION: "Breathless on effort",
  COUGH_DRY: "Dry cough",
  COUGH_PRODUCTIVE: "Cough with mucus",
  FEVER: "Fever",
  CHEST_PAIN: "Chest pain",
  WHEEZING: "Wheezing",
  FATIGUE: "Unusual fatigue",
  NIGHT_SWEATS: "Night sweats",
  SPUTUM: "Bringing up mucus",
};

export type SharedReportRow = { id: number; kind: string; status: string; urgency: string; headline: string; created_at: string; patient_name: string };
export type SharedReportDetail = { id: number; kind: string; input_json: { symptoms: string[]; durationDays: number; note: string | null }; report_json: GuidanceReport; rule_version: string; status: string; created_at: string; patient_name: string };
export const fetchDoctorSharedReports = () => api<SharedReportRow[]>("doctor/me/patient-reports");
export const fetchSharedReport = (id: number) => api<SharedReportDetail>(`doctor/me/patient-reports/${id}`);
