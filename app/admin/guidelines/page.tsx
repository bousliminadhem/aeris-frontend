"use client";
import { useCallback, useEffect, useState } from "react";
import { BookOpen, Check, FileText, Loader2, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import {
  createGuideline,
  deleteGuideline,
  deleteGuidelineChunk,
  fetchGuidelineChunks,
  fetchGuidelines,
  importGuidelineText,
  updateGuideline,
  type GuidelineChunk,
  type GuidelineDocument,
} from "@/lib/guidelines-api";

const STATUS_STYLE: Record<string, string> = {
  DRAFT: "care-status",
  APPROVED: "care-status confirmed",
  RETIRED: "care-status canceled",
};

export default function GuidelineCorpusPage() {
  const [docs, setDocs] = useState<GuidelineDocument[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({ title: "", publisher: "", year: "", edition: "", url: "", licence: "", status: "DRAFT" as "DRAFT" | "APPROVED" });
  const [selected, setSelected] = useState<number | null>(null);
  const [loadingChunksId, setLoadingChunksId] = useState<number | null>(null);
  const [importText, setImportText] = useState("");
  const [chunks, setChunks] = useState<GuidelineChunk[]>([]);

  const load = useCallback(async () => {
    try {
      setDocs(await fetchGuidelines());
      setMode("live"); setError("");
    } catch (e) {
      setMode("error");
      setError(e instanceof Error ? e.message : "Corpus unavailable");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const loadChunks = useCallback(async (id: number) => {
    try {
      setChunks(await fetchGuidelineChunks(id));
    } catch (e) {
      setChunks([]);
      setError(e instanceof Error ? e.message : "Failed to load chunks");
    }
  }, []);

  const openChunks = async (id: number) => {
    setSelected(id);
    setLoadingChunksId(id);
    setError("");
    try {
      const data = await fetchGuidelineChunks(id);
      setChunks(data);
      setTimeout(() => {
        document.getElementById("chunks-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } catch (e) {
      setChunks([]);
      setError(e instanceof Error ? e.message : "Failed to load chunks");
    } finally {
      setLoadingChunksId(null);
    }
  };

  async function submitDocument() {
    if (form.title.trim().length < 3) { setError("A title of at least 3 characters is required"); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const created = await createGuideline({
        title: form.title.trim(),
        publisher: form.publisher || undefined,
        publicationYear: form.year ? Number(form.year) : null,
        edition: form.edition || undefined,
        sourceUrl: form.url || undefined,
        licence: form.licence || undefined,
        status: form.status,
      });
      setForm({ title: "", publisher: "", year: "", edition: "", url: "", licence: "", status: "DRAFT" });
      setNotice(`Document #${created.id} registered as ${created.status}.`);
      await load();
      setSelected(created.id);
      setChunks([]);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not register the document"); }
    finally { setBusy(false); }
  }

  async function doImport() {
    if (!selected || importText.trim().length < 40) { setError("Paste at least 40 characters of guideline text"); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await importGuidelineText(selected, importText.trim());
      setNotice(`${result.chunks} chunk(s) created with the v1 section-aware chunker.`);
      setImportText("");
      await loadChunks(selected);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Import failed"); }
    finally { setBusy(false); }
  }

  async function setStatus(id: number, status: "APPROVED" | "RETIRED" | "DRAFT") {
    setBusy(true); setError(""); setNotice("");
    try { await updateGuideline(id, { status }); setNotice(`Document #${id} is now ${status}.`); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Status change failed"); }
    finally { setBusy(false); }
  }

  async function removeDocument(id: number) {
    if (!window.confirm("Delete this document and all of its chunks?")) return;
    setBusy(true); setError(""); setNotice("");
    try { await deleteGuideline(id); if (selected === id) { setSelected(null); setChunks([]); } setNotice(`Document #${id} deleted.`); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Delete failed"); }
    finally { setBusy(false); }
  }

  async function removeChunk(chunkId: number) {
    setBusy(true); setError("");
    try { await deleteGuidelineChunk(chunkId); if (selected) await loadChunks(selected); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Chunk delete failed"); }
    finally { setBusy(false); }
  }

  const current = docs.find(doc => doc.id === selected);

  return <PortalShell portal="admin">
    <CareSyncStatus mode={mode} error={error} />
    <div className="page-heading">
      <div>
        <span className="page-eyebrow">NLP / RAG · corpus registry</span>
        <h1>Guideline corpus</h1>
        <p>Register approved guidelines, store their text and chunks, and control what the research retrieval pipeline may see. The RAG model itself is owned by the AI workstream.</p>
      </div>
      <button className="portal-secondary" onClick={() => { load(); if (selected) loadChunks(selected); }} disabled={busy}>
        <RefreshCw size={15} /> Refresh
      </button>
    </div>

    {notice && <p className="profile-success" role="status"><Check size={15} /> {notice}</p>}
    {error && <p className="auth-error" role="alert">{error}</p>}

    <div className="care-two-column">
      <section className="care-panel">
        <span className="page-eyebrow">Documents</span>
        <h2>Registered sources</h2>
        <div className="care-list">
          {docs.map(doc => <article key={doc.id} className={`appointment-card ${selected === doc.id ? "selected" : ""}`}>
            <div className="appointment-main">
              <span className={STATUS_STYLE[doc.status]}>{doc.status}</span>
              <h3>{doc.title}</h3>
              <p>{doc.publisher ?? "Publisher not set"}{doc.publication_year ? ` · ${doc.publication_year}` : ""} · {doc.chunk_count} active chunks</p>
              {doc.source_url && <p className="care-callout">{doc.source_url}</p>}
              <div className="appointment-actions">
                <button className="portal-secondary" disabled={busy || loadingChunksId === doc.id} onClick={() => openChunks(doc.id)}>
                  {loadingChunksId === doc.id ? <Loader2 size={14} className="spin" /> : <FileText size={14} />} Open chunks
                </button>
                {doc.status !== "APPROVED" && <button className="portal-primary" disabled={busy} onClick={() => setStatus(doc.id, "APPROVED")}><Check size={14} /> Approve</button>}
                {doc.status === "APPROVED" && <button className="portal-secondary" disabled={busy} onClick={() => setStatus(doc.id, "RETIRED")}>Retire</button>}
                <button className="text-danger" disabled={busy} onClick={() => removeDocument(doc.id)}><Trash2 size={14} /> Delete</button>
              </div>
            </div>
          </article>)}
          {mode === "loading" && <div className="care-empty"><Loader2 size={18} className="spin" /> Loading corpus…</div>}
          {mode === "live" && docs.length === 0 && <div className="care-empty"><BookOpen size={24} /> No guideline documents yet. Register the first approved source below.</div>}
        </div>
      </section>

      <aside>
        <section className="care-panel">
          <span className="page-eyebrow">New document</span>
          <h2>Register a source</h2>
          <div className="auth-form">
            <label>Title<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. GOLD 2026 Report" /></label>
            <label>Publisher<input value={form.publisher} onChange={e => setForm({ ...form, publisher: e.target.value })} placeholder="GOLD / ATS / BTS" /></label>
            <label>Year<input value={form.year} onChange={e => setForm({ ...form, year: e.target.value })} inputMode="numeric" placeholder="2026" /></label>
            <label>Edition<input value={form.edition} onChange={e => setForm({ ...form, edition: e.target.value })} placeholder="Optional" /></label>
            <label>Source URL<input value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://…" /></label>
            <label>Licence<input value={form.licence} onChange={e => setForm({ ...form, licence: e.target.value })} placeholder="Licence / permission note" /></label>
            <label>Initial status
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value as "DRAFT" | "APPROVED" })}>
                <option value="DRAFT">DRAFT</option>
                <option value="APPROVED">Approved</option>
              </select>
            </label>
            <button className="portal-primary" type="button" disabled={busy} onClick={submitDocument}>
              {busy ? <Loader2 size={15} className="spin" /> : <Plus size={15} />} Register document
            </button>
          </div>
        </section>

        <section className="care-panel">
          <span className="page-eyebrow">Import text</span>
          <h2>{current ? current.title : "Select a document"}</h2>
          {current
            ? <>
              <label className="profile-field">Paste guideline text
                <textarea value={importText} onChange={e => setImportText(e.target.value)} rows={10} placeholder="Paste approved guideline text. Headings are preserved; chunks are 400–800 estimated tokens with overlap." />
              </label>
              <button className="portal-primary" type="button" disabled={busy} onClick={doImport}>
                {busy ? <Loader2 size={15} className="spin" /> : <Upload size={15} />} Import &amp; chunk
              </button>
              <p className="care-footnote">The v1 chunker is a platform convenience. The research worker can post its own chunks with section, ordinal and strength.</p>
            </>
            : <p className="care-empty">Pick a document on the left to import text or review its chunks.</p>}
        </section>
      </aside>
    </div>

    {current && <section id="chunks-section" className="care-panel">
      <span className="page-eyebrow">Chunks · {current.title}</span>
      <div className="care-panel-header">
        <div>
          <h2>Stored chunks ({chunks.length})</h2>
          <p className="care-footnote">Showing active chunks for {current.title}.</p>
        </div>
        {loadingChunksId === current.id && <Loader2 size={18} className="spin" />}
      </div>
      <div className="care-list">
        {chunks.map(chunk => <article key={chunk.id} className="result-card">
          <div className="result-date"><span>#{chunk.ordinal}</span><strong>{chunk.token_count}</strong><span>tokens</span></div>
          <div className="result-body">
            <span className="result-status"><BookOpen size={13} />{chunk.section ?? "General"}{chunk.strength ? ` · ${chunk.strength}` : ""}</span>
            <p>{chunk.preview}…</p>
          </div>
          <button className="portal-secondary" disabled={busy} onClick={() => removeChunk(chunk.id)} aria-label={`Delete chunk ${chunk.ordinal}`}><Trash2 size={15} /></button>
        </article>)}
        {chunks.length === 0 && !loadingChunksId && <p className="care-empty">No chunks yet for this document.</p>}
      </div>
    </section>}
  </PortalShell>;
}
