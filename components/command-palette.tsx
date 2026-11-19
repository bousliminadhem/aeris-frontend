"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { humanize } from "@/lib/encounters-api";
import { useRouter } from "next/navigation";
import { ArrowRight, CornerDownLeft, FileHeart, Search, Stethoscope, UserRound, Zap } from "lucide-react";
import { api } from "@/lib/api-client";

type Portal = "doctor" | "patient" | "admin" | "nurse";
type Item = { id: string; group: string; label: string; hint?: string; href: string; icon: "page" | "action" | "patient" | "encounter" | "doctor" };
type Page = { href: string; label: string };

/** Quick actions per portal: the jobs people repeat most, one keystroke away. */
const ACTIONS: Record<Portal, { label: string; hint: string; href: string }[]> = {
  doctor: [
    { label: "Start a new encounter", hint: "Opens the intake form", href: "/doctor?new=1" },
    { label: "Open the ward board", hint: "Units, rooms, beds and inpatients", href: "/doctor/ward" },
    { label: "Review appointment requests", hint: "Confirm or propose a time", href: "/doctor/appointments" },
    { label: "Decide refill requests", hint: "Triage queue", href: "/doctor#refills" },
    { label: "Block time off", hint: "Availability", href: "/doctor/availability" },
    { label: "Ask the clinical assistant", hint: "Grounded in your encounters", href: "/doctor/ai/assistant" },
    { label: "Deterioration early-warning model", hint: "Status, figures and limits", href: "/doctor/ai/deterioration" },
  ],
  nurse: [{ label: "Open the encounter queue", hint: "Record vitals, labs and lung sounds", href: "/nurse" },
    { label: "Start my rounds", hint: "Patients due for measurements", href: "/nurse/ward" },
    { label: "Check in a patient", hint: "Today's arrivals", href: "/nurse/arrivals" },
    { label: "Prepare the shift handoff", hint: "What changed per patient", href: "/nurse/handoff" }],
  patient: [
    { label: "Book a visit", hint: "Find a doctor and a time", href: "/patient/doctors" },
    { label: "Message my care team", hint: "Secure messages", href: "/patient/messages" },
    { label: "Log a reading", hint: "Blood pressure, SpO₂, peak flow", href: "/patient/vitals" },
    { label: "Request a refill", hint: "From my prescriptions", href: "/patient/records#refills" },
    { label: "Download my health summary", hint: "PDF", href: "/patient/records" },
  ],
  admin: [
    { label: "Provision an account", hint: "Users & roles", href: "/admin#users" },
    { label: "Set up units, rooms and beds", hint: "Facility", href: "/admin/facility" },
    { label: "Read the audit log", hint: "Accountability", href: "/admin#audit" },
  ],
};

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function CommandPalette({ portal, pages, open, onClose }: { portal: Portal; pages: Page[]; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [remote, setRemote] = useState<Item[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  // Records are fetched once per opening session and filtered locally, so typing never waits on the network.
  useEffect(() => {
    if (!open || loaded.current) return;
    loaded.current = true;
    const take = async () => {
      const out: Item[] = [];
      try {
        if (portal === "doctor") {
          const [enc, roster] = await Promise.all([
            api<{ id: number; patient_name: string; chief_complaint: string; status: string; visit_type: string }[]>("doctor/me/encounters").catch(() => []),
            api<{ id: number; display_name: string; birth_date: string | null }[]>("doctor/me/patients").catch(() => []),
          ]);
          roster.forEach(p => out.push({ id: `p${p.id}`, group: "Patients", label: p.display_name, hint: p.birth_date ? `${Math.floor((Date.now() - Date.parse(p.birth_date)) / 31557600000)} years` : "Patient record", href: `/doctor/patients/${p.id}`, icon: "patient" }));
          enc.filter(e => e.status !== "CLOSED").forEach(e => out.push({ id: `e${e.id}`, group: "Open encounters", label: `${e.patient_name} · ${e.chief_complaint}`, hint: `#${e.id} · ${humanize(e.visit_type).toLowerCase()}`, href: `/doctor/encounter/${e.id}`, icon: "encounter" }));
        } else if (portal === "nurse") {
          const enc = await api<{ id: number; patient_name: string; chief_complaint: string; status: string }[]>("nurse/me/encounters").catch(() => []);
          enc.filter(e => e.status !== "CLOSED").forEach(e => out.push({ id: `e${e.id}`, group: "Encounters", label: `${e.patient_name} · ${e.chief_complaint}`, hint: `#${e.id}`, href: `/nurse/encounter/${e.id}`, icon: "encounter" }));
        } else if (portal === "patient") {
          const docs = await api<{ id: number; name: string; specialty: string }[]>("doctors/me/directory").catch(() => []);
          docs.forEach(d => out.push({ id: `d${d.id}`, group: "Doctors", label: d.name, hint: d.specialty, href: `/patient/doctors/${d.id}`, icon: "doctor" }));
        }
      } catch { /* the palette still works for pages and actions */ }
      setRemote(out);
    };
    void take();
  }, [open, portal]);

  useEffect(() => { if (open) { setQ(""); setSel(0); window.setTimeout(() => input.current?.focus(), 10); } }, [open]);

  const items = useMemo(() => {
    const base: Item[] = [
      ...ACTIONS[portal].map((a, i) => ({ id: `a${i}`, group: "Actions", label: a.label, hint: a.hint, href: a.href, icon: "action" as const })),
      ...pages.map(p => ({ id: `g${p.href}`, group: "Go to", label: p.label, href: p.href, icon: "page" as const })),
    ];
    const t = norm(q.trim());
    if (!t) return [...base, ...remote.filter(r => r.group !== "Patients").slice(0, 6)];
    const words = t.split(/\s+/);
    const score = (it: Item) => { const hay = norm(`${it.label} ${it.hint ?? ""}`); return words.every(w => hay.includes(w)) ? (norm(it.label).startsWith(words[0]) ? 2 : 1) : 0; };
    return [...base, ...remote].map(it => ({ it, s: score(it) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 40).map(x => x.it);
  }, [q, remote, pages, portal]);

  const go = useCallback((it: Item | undefined) => { if (!it) return; onClose(); router.push(it.href); }, [onClose, router]);

  useEffect(() => { setSel(0); }, [q]);
  useEffect(() => { list.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" }); }, [sel]);

  if (!open) return null;
  let last = "";
  return <div className="cmdk-scrim" onMouseDown={onClose}>
    <div className="cmdk" role="dialog" aria-modal="true" aria-label="Search and jump" onMouseDown={e => e.stopPropagation()}>
      <div className="cmdk-input"><Search size={18} />
        <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder={portal === "doctor" ? "Search patients, encounters, pages or actions" : portal === "patient" ? "Search doctors, pages or actions" : "Search pages or actions"}
          onKeyDown={e => {
            if (e.key === "ArrowDown") { e.preventDefault(); setSel(s => Math.min(s + 1, items.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
            else if (e.key === "Enter") { e.preventDefault(); go(items[sel]); }
            else if (e.key === "Escape") onClose();
          }} aria-controls="cmdk-list" aria-activedescendant={items[sel] ? `cmdk-${items[sel].id}` : undefined} />
        <kbd>Esc</kbd></div>
      <div className="cmdk-list" id="cmdk-list" role="listbox" ref={list}>
        {items.length === 0 && <p className="cmdk-empty">Nothing matches “{q}”.</p>}
        {items.map((it, i) => {
          const head = it.group !== last ? <div className="cmdk-group" key={`h${it.group}`}>{it.group}</div> : null;
          last = it.group;
          const Icon = it.icon === "patient" ? UserRound : it.icon === "encounter" ? FileHeart : it.icon === "doctor" ? Stethoscope : it.icon === "action" ? Zap : ArrowRight;
          return [head, <button type="button" role="option" id={`cmdk-${it.id}`} key={it.id} data-i={i} aria-selected={i === sel} className={i === sel ? "cmdk-item on" : "cmdk-item"} onMouseMove={() => setSel(i)} onClick={() => go(it)}>
            <Icon size={16} /><span className="cmdk-label">{it.label}</span>{it.hint && <span className="cmdk-hint">{it.hint}</span>}{i === sel && <CornerDownLeft size={14} className="cmdk-enter" />}
          </button>];
        })}
      </div>
      <div className="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>Ctrl</kbd><kbd>K</kbd> anywhere</span></div>
    </div>
  </div>;
}
