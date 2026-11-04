"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage } from "@/lib/api-client";

/**
 * Care-team messaging, the clinician worklist and the patient timeline.
 * Scope is enforced by the API on every call (current assignment / self);
 * these helpers only shape the data for the screens.
 */

export type LoadState = "loading" | "live" | "error";

/** Loads one API resource with abort-on-unmount and an explicit reload. */
export function useResource<T>(path: string | null, fallbackError: string) {
  const [data, setData] = useState<T | null>(null);
  const [mode, setMode] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (!path) return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setMode(previous => (previous === "live" ? "live" : "loading"));
    try {
      const result = await api<T>(path, "GET", undefined, { signal: current.signal });
      if (current.signal.aborted) return;
      setData(result);
      setMode("live");
      setError("");
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setMode("error");
      setError(errorMessage(e, fallbackError));
    }
  }, [path, fallbackError]);

  useEffect(() => {
    // Subscribe to the resource: the request result is external state.
    void load();
    return () => controller.current?.abort();
  }, [load]);

  return { data, mode, error, reload: load };
}

/* ---------- Worklist ---------- */

export type WorklistKind =
  | "PRESCRIPTION_UNSIGNED" | "DIAGNOSIS_WORKING" | "SUMMARY_NOT_SHARED" | "VITALS_STALE"
  | "MESSAGE_UNREAD" | "REFILL_REQUESTED" | "APPOINTMENT_REQUESTED";
export type WorklistItem = { kind: WorklistKind; ref: number; encounter_id: number | null; patient_name: string; label: string; since: string | null };
export type Worklist = { total: number; counts: Partial<Record<WorklistKind, number>>; items: WorklistItem[] };

export const WORKLIST_LABEL: Record<WorklistKind, string> = {
  PRESCRIPTION_UNSIGNED: "Prescription to sign",
  DIAGNOSIS_WORKING: "Working diagnosis",
  SUMMARY_NOT_SHARED: "Visit summary not shared",
  VITALS_STALE: "Vitals older than 6 h",
  MESSAGE_UNREAD: "Unread message",
  REFILL_REQUESTED: "Refill request",
  APPOINTMENT_REQUESTED: "Appointment request",
};

/** Where a worklist item is resolved. */
export function worklistHref(item: WorklistItem): string {
  switch (item.kind) {
    case "MESSAGE_UNREAD": return `/doctor/messages?thread=${item.ref}`;
    case "REFILL_REQUESTED": return "/doctor#refills";
    case "APPOINTMENT_REQUESTED": return "/doctor/appointments";
    default: return item.encounter_id ? `/doctor/encounter/${item.encounter_id}` : "/doctor";
  }
}

export const useWorklist = () => useResource<Worklist>("doctor/me/worklist", "Could not load your worklist");

/* ---------- Timeline ---------- */

export type TimelineKind = "VISIT_SUMMARY" | "DIAGNOSIS" | "PRESCRIPTION" | "APPOINTMENT" | "REFILL" | "SYMPTOM_GUIDE" | "CONVERSATION";
export type TimelineItem = { kind: TimelineKind; ref: number; encounter_id: number | null; label: string; detail: string | null; at: string };

export const TIMELINE_LABEL: Record<TimelineKind, string> = {
  VISIT_SUMMARY: "Visit summary",
  DIAGNOSIS: "Diagnosis shared",
  PRESCRIPTION: "Prescription",
  APPOINTMENT: "Appointment",
  REFILL: "Refill",
  SYMPTOM_GUIDE: "Symptom guide",
  CONVERSATION: "Conversation",
};

export function timelineHref(item: TimelineItem): string {
  switch (item.kind) {
    case "APPOINTMENT": return "/patient/appointments";
    case "SYMPTOM_GUIDE": return "/patient/checker";
    case "CONVERSATION": return `/patient/messages?thread=${item.ref}`;
    default: return "/patient/records";
  }
}

export const useTimeline = () => useResource<TimelineItem[]>("patient/me/timeline", "Could not load your timeline");

/* ---------- Messages ---------- */

export type AttachmentKind = "ASSISTANT_ANSWER" | "SYMPTOM_REPORT" | "VITALS_SNAPSHOT";
export type Attachment = { kind: AttachmentKind; ref?: number | null };

export type ThreadSummary = {
  id: number; subject: string; status: "OPEN" | "CLOSED"; encounter_id: number | null;
  patient_id: number; patient_name: string; doctor_id: number; doctor_name: string;
  created_at: string; last_message_at: string; unread: number; last_message: string | null; last_sender_role: "PATIENT" | "DOCTOR" | null;
};
export type MessageRow = {
  id: number; sender_role: "PATIENT" | "DOCTOR"; sender_name: string; body: string;
  attachment_kind: AttachmentKind | null; attachment: SharedItem | null; created_at: string; read_at: string | null;
};
/** Frozen copy of what the patient shared, with where it came from. */
export type SharedItem = {
  kind: AttachmentKind; provenance: string;
  question?: string | null; answer?: string; model?: string; answeredAt?: string;
  report?: { urgency?: string; headline?: string; [key: string]: unknown }; ruleVersion?: string; createdAt?: string;
  readings?: { type: string; numeric_value: number; unit: string; device_note: string | null; recorded_at: string }[];
};
export type ThreadDetail = Omit<ThreadSummary, "unread"> & { messages: MessageRow[] };

export const ATTACHMENT_LABEL: Record<AttachmentKind, string> = {
  ASSISTANT_ANSWER: "Companion answer",
  SYMPTOM_REPORT: "Symptom guide report",
  VITALS_SNAPSHOT: "Home vitals",
};

/** Conversation list for the signed-in role; the other role's endpoint is never called. */
export const useThreads = (role: "patient" | "doctor") =>
  useResource<ThreadSummary[]>(`${role}/me/threads`, role === "patient" ? "Could not load your messages" : "Could not load your inbox");

export const fetchPatientThread = (id: number) => api<ThreadDetail>(`patient/me/threads/${id}`);
export const fetchDoctorThread = (id: number) => api<ThreadDetail>(`doctor/me/threads/${id}`);

export const startPatientThread = (input: { doctorId: number; subject: string; body: string; attachment?: Attachment }) =>
  api<{ id: number }>("patient/me/threads", "POST", input);
export const startDoctorThread = (input: { patientId: number; subject: string; body: string; encounterId?: number }) =>
  api<{ id: number }>("doctor/me/threads", "POST", input);

export const replyPatientThread = (id: number, body: string, attachment?: Attachment) =>
  api<{ id: number }>(`patient/me/threads/${id}/messages`, "POST", { body, attachment });
export const replyDoctorThread = (id: number, body: string) =>
  api<{ id: number }>(`doctor/me/threads/${id}/messages`, "POST", { body });
export const setThreadStatus = (id: number, status: "OPEN" | "CLOSED") =>
  api<{ id: number; status: string }>(`doctor/me/threads/${id}`, "PATCH", { status });
