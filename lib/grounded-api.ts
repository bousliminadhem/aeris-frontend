"use client";

import type { Citation } from "@/components/assistant-chat";

/**
 * Grounded assistant client. Each call returns the model's answer, the exact
 * citations used, and model metadata; the backend enforces scope + rates limits.
 */
export type AssistantReply = { sessionId: number; answer: string; citations: Citation[]; model: string; promptVersion: string; persona: string };
export type EncounterBrief = {
  sessionId: number; answer: string; citations: Citation[]; model: string; promptVersion: string;
};

async function ask(path: string, body: object): Promise<AssistantReply> {
  const response = await fetch(`/api/demo/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  if (!response.ok) { const detail = await response.json().catch(() => ({})); throw new Error(detail.error ?? `Assistant unavailable (${response.status})`); }
  return response.json();
}

export const askDoctor = (message: string, encounterId?: number) => ask("doctor/me/assistant", { message, encounterId });
export const askPatient = (message: string) => ask("patient/me/assistant", { message });
export const askAdmin = (message: string) => ask("admin/me/assistant", { message });
export const fetchBrief = (encounterId: number) => ask(`doctor/me/encounters/${encounterId}/brief`, {}) as Promise<AssistantReply>;
