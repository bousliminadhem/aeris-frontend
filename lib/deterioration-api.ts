/**
 * Deterioration early-warning module (deterioration worker, called by Spring; the browser never
 * reaches the worker). Doctors read the full estimate; nurses read the band only.
 */
import { api, ApiError } from "@/lib/api-client";

export type Role = "doctor" | "nurse";

export type InputField = { type: string; label: string; unit: string; min: number; max: number; group: string; required: boolean };
export type InputCatalog = { vitals: InputField[]; labs: InputField[]; requiredWindowHours: number; labWindowHours: number };

export type RiskFactor = { feature: string; label: string; value: number | null; direction: "raises risk" | "lowers risk"; contribution: number };
export type RiskBand = "low" | "elevated" | "high";

export type DeteriorationEstimate = {
  jobId: number;
  status: "COMPLETED" | "ABSTAINED" | "FAILED" | "PROCESSING";
  completedAt: string | null;
  predictionTime?: string | null;
  riskBand?: RiskBand | null;
  completeness?: "FULL" | "PARTIAL" | null;
  missingInputs?: string[];
  qualityFlags?: string[];
  news2Lite?: number | null;
  errorCode?: string;
  errorMessage?: string;
  retryable?: boolean;
  /* doctor view only */
  calibratedRisk?: number | null;
  threshold?: number;
  /** Always "pending clinical sign-off": the alarm threshold is a research reference, not a validated cut-off. */
  thresholdStatus?: string;
  topFactors?: RiskFactor[];
  hoursOfData?: number;
  observationCount?: number;
  modelVersion?: string;
  requestedBy?: string;
  reviewStatus?: "PENDING" | "ACCEPTED" | "REJECTED";
  reviewComment?: string | null;
  disclaimer?: string;
};

export type RiskPoint = Pick<DeteriorationEstimate, "jobId" | "status" | "completedAt" | "predictionTime" | "calibratedRisk" | "riskBand" | "completeness" | "reviewStatus">;

export type LabRow = { id: number; type: string; value: number; unit: string; measuredAt: string; source: string; enteredBy: string };

export type MeasurementBatch = {
  vitals: { type: string; value: number }[]; vitalsAt?: string;
  labs: { type: string; value: number }[]; labsAt?: string;
  updateRisk: boolean;
};

const notFoundAsNull = <T,>(p: Promise<T>) => p.catch(e => { if (e instanceof ApiError && e.isNotFound) return null; throw e; });

export const fetchInputCatalog = (role: Role) => api<InputCatalog>(`${role}/me/deterioration/inputs`);
export const saveMeasurements = (role: Role, encounterId: number | string, batch: MeasurementBatch) =>
  api<{ vitalIds: number[]; labIds: number[]; risk?: DeteriorationEstimate }>(`${role}/me/encounters/${encounterId}/measurements`, "POST", batch);
export const fetchLabs = (role: Role, encounterId: number | string) => api<LabRow[]>(`${role}/me/encounters/${encounterId}/labs`);
export const setPatientSex = (role: Role, patientId: number, sex: "FEMALE" | "MALE" | null) =>
  api<{ patientId: number; sex: string | null }>(`${role}/me/patients/${patientId}/sex`, "PATCH", { sex });

export const getDeteriorationRisk = (role: Role, encounterId: number | string) =>
  notFoundAsNull(api<DeteriorationEstimate>(`${role}/me/encounters/${encounterId}/deterioration-risk`));
export const runDeteriorationRisk = (encounterId: number | string) =>
  api<DeteriorationEstimate>(`doctor/me/encounters/${encounterId}/deterioration-risk`, "POST");
export const fetchDeteriorationHistory = (encounterId: number | string) =>
  api<RiskPoint[]>(`doctor/me/encounters/${encounterId}/deterioration-risk/history`);
export const reviewDeteriorationRisk = (encounterId: number | string, jobId: number, decision: "ACCEPTED" | "REJECTED", comment?: string) =>
  api<DeteriorationEstimate>(`doctor/me/encounters/${encounterId}/deterioration-risk/${jobId}/review`, "POST", { decision, comment });

/** Labels for missing-input codes returned by the worker or the API. */
export const INPUT_LABEL: Record<string, string> = {
  HEART_RATE: "Heart rate", SPO2: "SpO2", RESP_RATE: "Respiratory rate", TEMPERATURE: "Temperature", BP_SYSTOLIC: "Systolic BP",
  BP_DIASTOLIC: "Diastolic BP", MAP: "Mean arterial pressure", PH: "Blood pH", PACO2: "PaCO2", HCO3: "Bicarbonate", FIO2: "FiO2",
  LACTATE: "Lactate", BUN: "Urea (BUN)", CREATININE: "Creatinine", GLUCOSE: "Glucose", POTASSIUM: "Potassium",
  BILIRUBIN_TOTAL: "Total bilirubin", WBC: "White blood cells", HEMOGLOBIN: "Haemoglobin", PLATELETS: "Platelets", AGE: "Age", SEX: "Sex",
};

export const LAB_TYPES = ["PH", "PACO2", "HCO3", "FIO2", "LACTATE", "BUN", "CREATININE", "GLUCOSE", "POTASSIUM", "BILIRUBIN_TOTAL", "WBC", "HEMOGLOBIN", "PLATELETS"];

/** Normal adult ranges shown as hints next to the form fields (not used for validation). */
export const NORMAL: Record<string, string> = {
  HEART_RATE: "60–100", SPO2: "95–100", RESP_RATE: "12–20", TEMPERATURE: "36.5–37.5", BP_SYSTOLIC: "90–140", BP_DIASTOLIC: "60–90",
  MAP: "70–100", PH: "7.35–7.45", PACO2: "35–45", HCO3: "22–28", FIO2: "room air = 0.21", LACTATE: "< 2", BUN: "7–20",
  CREATININE: "0.6–1.2", GLUCOSE: "70–140", POTASSIUM: "3.5–5.0", BILIRUBIN_TOTAL: "0.1–1.2", WBC: "4–11", HEMOGLOBIN: "12–17",
  PLATELETS: "150–400",
};

export const BAND_LABEL: Record<RiskBand, string> = { low: "Low", elevated: "Elevated", high: "High" };

export type EvalFigures = { auroc: number | null; auroc_ci: [number, number]; auprc: number | null; cal_slope: number | null;
  warned_in_24h_pct: number | null; median_lead_time_h: number | null; non_septic_false_alarm_pct: number | null;
  flags_per_patient_day: number | null; precision_of_flags_pct: number | null };
export type DeteriorationModel = { enabled: boolean; state: "READY" | "LOADING" | "UNAVAILABLE" | "MISCONFIGURED";
  modelVersion: string | null; threshold: number | null; thresholdStatus?: string; checkedAt: string; estimates: number;
  evaluation: { test_set: string; prevalence: number; development_auroc: number | null; model: EvalFigures; news2_lite: EvalFigures | null } | null };
/** Live worker status and the locked set B figures, as read by Spring from the worker. */
export const fetchDeteriorationModel = () => api<DeteriorationModel>("doctor/me/deterioration/model");
