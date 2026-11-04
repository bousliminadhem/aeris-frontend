import { api } from "@/lib/api-client";

/**
 * Guideline corpus client for the NLP/RAG workstream.
 * The platform owns storage and lifecycle only: the research worker owns
 * chunking experiments, embeddings, retrieval and generation.
 */

export type GuidelineDocument = {
  id: number;
  title: string;
  publisher: string | null;
  publication_year: number | null;
  edition: string | null;
  source_url: string | null;
  licence: string | null;
  status: "DRAFT" | "APPROVED" | "RETIRED";
  notes: string | null;
  created_at: string;
  chunk_count: number;
  total_chunks: number;
};

export type GuidelineChunk = {
  id: number;
  document_id: number;
  section: string | null;
  ordinal: number;
  token_count: number;
  strength: string | null;
  status: string;
  created_at: string;
  preview: string;
};

export const fetchGuidelines = (status?: string) =>
  api<GuidelineDocument[]>(`admin/guidelines${status ? `?status=${status}` : ""}`);

export const createGuideline = (input: {
  title: string; publisher?: string; publicationYear?: number | null; edition?: string;
  sourceUrl?: string; licence?: string; notes?: string; status?: "DRAFT" | "APPROVED";
}) => api<{ id: number; title: string; status: string }>("admin/guidelines", "POST", input);

export const updateGuideline = (id: number, input: Partial<{
  title: string; publisher: string; publicationYear: number | null; edition: string;
  sourceUrl: string; licence: string; notes: string; status: "DRAFT" | "APPROVED" | "RETIRED";
}>) => api<null>(`admin/guidelines/${id}`, "PATCH", input);

export const deleteGuideline = (id: number) => api<null>(`admin/guidelines/${id}`, "DELETE");

export const importGuidelineText = (id: number, text: string, section?: string) =>
  api<{ documentId: number; chunks: number }>(`admin/guidelines/${id}/import`, "POST", { text, section });

export const fetchGuidelineChunks = (id: number) => api<GuidelineChunk[]>(`admin/guidelines/${id}/chunks`);

export const deleteGuidelineChunk = (chunkId: number) => api<null>(`admin/guidelines/chunks/${chunkId}`, "DELETE");
