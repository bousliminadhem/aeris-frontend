"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, CircleCheck, ClipboardCheck, FilePen, HeartPulse, MailOpen, Pill, RefreshCw, Send, CalendarClock } from "lucide-react";
import { relativeTime } from "@/lib/encounters-api";
import { WORKLIST_LABEL, worklistHref, useWorklist, type WorklistKind } from "@/lib/care-api";

const ICON: Record<WorklistKind, typeof Pill> = {
  PRESCRIPTION_UNSIGNED: Pill,
  DIAGNOSIS_WORKING: FilePen,
  SUMMARY_NOT_SHARED: Send,
  VITALS_STALE: HeartPulse,
  MESSAGE_UNREAD: MailOpen,
  REFILL_REQUESTED: RefreshCw,
  APPOINTMENT_REQUESTED: CalendarClock,
};
/** Order of the filter chips: decisions first, then inbound requests. */
const ORDER: WorklistKind[] = ["PRESCRIPTION_UNSIGNED", "DIAGNOSIS_WORKING", "SUMMARY_NOT_SHARED", "VITALS_STALE", "MESSAGE_UNREAD", "REFILL_REQUESTED", "APPOINTMENT_REQUESTED"];

/** "Decisions pending": everything that is waiting on this clinician, computed by the API from live records. */
export function WorklistPanel({ limit = 8 }: { limit?: number } = {}) {
  const { data, mode, error, reload } = useWorklist();
  const reduced = useReducedMotion();
  const items = data?.items ?? [];

  return <section className="worklist-panel" aria-labelledby="worklist-title">
    <div className="worklist-head">
      <div><span className="page-eyebrow">Decisions pending</span><h2 id="worklist-title">What is waiting on you</h2></div>
      <button type="button" className="icon-button" onClick={() => void reload()} aria-label="Refresh worklist"><RefreshCw size={15}/></button>
    </div>
    {data && data.total > 0 && <div className="worklist-counts" role="list">
      {ORDER.filter(kind => data.counts[kind]).map(kind => <span role="listitem" key={kind} className={`worklist-count kind-${kind.toLowerCase()}`}>
        <strong>{data.counts[kind]}</strong> {WORKLIST_LABEL[kind]}
      </span>)}
    </div>}
    {mode === "loading" && !data && <div className="worklist-skeleton" aria-hidden><span className="skeleton"/><span className="skeleton"/><span className="skeleton"/></div>}
    {mode === "error" && <p className="care-empty" role="alert">{error}</p>}
    {mode === "live" && items.length === 0 && <div className="worklist-clear"><CircleCheck size={22}/><div><strong>All caught up</strong><small>No unsigned prescriptions, unshared summaries or unread messages.</small></div></div>}
    <ul className="worklist-list">
      <AnimatePresence initial={false}>
        {items.slice(0, limit).map((item, index) => {
          const Icon = ICON[item.kind] ?? ClipboardCheck;
          return <motion.li key={`${item.kind}-${item.ref}`} layout={!reduced}
            initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0, x: -12 }}
            transition={{ duration: 0.35, delay: reduced ? 0 : index * 0.04, ease: [0.22, 1, 0.36, 1] }}>
            <Link href={worklistHref(item)} className="worklist-item">
              <span className={`worklist-icon kind-${item.kind.toLowerCase()}`}><Icon size={16}/></span>
              <span className="worklist-text"><strong>{item.label}</strong><small>{item.patient_name} · {WORKLIST_LABEL[item.kind]}{item.since ? ` · ${relativeTime(item.since)}` : ""}</small></span>
              <ArrowUpRight size={16} className="worklist-go"/>
            </Link>
          </motion.li>;
        })}
      </AnimatePresence>
    </ul>
    {items.length > limit && <p className="worklist-more">+{items.length - limit} more, all reachable from the queue below</p>}
  </section>;
}
