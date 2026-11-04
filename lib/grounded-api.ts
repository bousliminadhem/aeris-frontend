import type { Citation } from "@/components/assistant-chat";
import { api } from "@/lib/api-client";

/**
 * Grounded assistant client. Each call returns the model's answer, the exact
 * citations used, and model metadata; the backend enforces scope + rates limits.
 */
export type AssistantReply = { sessionId: number; messageId?: number; unverifiedCitationsRemoved?: number; answer: string; citations: Citation[]; model: string; promptVersion: string; persona: string };
export type EncounterBrief = {
  sessionId: number; answer: string; citations: Citation[]; model: string; promptVersion: string;
};

const ask = (path: string, body: object) => api<AssistantReply>(path, "POST", body);

export const askDoctor = (message: string, encounterId?: number) => ask("doctor/me/assistant", { message, encounterId });
export const askPatient = (message: string) => ask("patient/me/assistant", { message });
export const askAdmin = (message: string) => ask("admin/me/assistant", { message });
export const fetchBrief = (encounterId: number) => ask(`doctor/me/encounters/${encounterId}/brief`, {}) as Promise<AssistantReply>;
