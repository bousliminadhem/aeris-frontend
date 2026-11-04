"use client";

import Link from "next/link";
import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CalendarDays, FileHeart, MessagesSquare, Pill, RefreshCw, Sparkles, Stethoscope } from "lucide-react";
import { parseUtc } from "@/lib/api-client";
import { TIMELINE_LABEL, timelineHref, useTimeline, type TimelineKind } from "@/lib/care-api";

const ICON: Record<TimelineKind, typeof Pill> = {
  VISIT_SUMMARY: Stethoscope, DIAGNOSIS: FileHeart, PRESCRIPTION: Pill, APPOINTMENT: CalendarDays,
  REFILL: RefreshCw, SYMPTOM_GUIDE: Sparkles, CONVERSATION: MessagesSquare,
};
const PAGE = 6;

/** Everything shared with or done by the patient, newest first, from released records only. */
export function PatientTimeline() {
  const { data, mode, error } = useTimeline();
  const [shown, setShown] = useState(PAGE);
  const reduced = useReducedMotion();
  const items = data ?? [];

  return <div className="timeline">
    {mode === "loading" && !data && <div className="worklist-skeleton" aria-hidden><span className="skeleton"/><span className="skeleton"/><span className="skeleton"/></div>}
    {mode === "error" && <p className="care-empty" role="alert">{error}</p>}
    {data && items.length === 0 && <p className="care-empty">Your journey starts with your first appointment. Shared summaries, prescriptions and conversations appear here.</p>}
    <ol className="timeline-list">
      {items.slice(0, shown).map((item, index) => {
        const Icon = ICON[item.kind] ?? Sparkles;
        const at = parseUtc(item.at);
        return <motion.li key={`${item.kind}-${item.ref}`} className={`timeline-item kind-${item.kind.toLowerCase()}`}
          initial={reduced ? false : { opacity: 0, x: -10 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}
          transition={{ duration: 0.45, delay: reduced ? 0 : (index % PAGE) * 0.05, ease: [0.22, 1, 0.36, 1] }}>
          <span className="timeline-node" aria-hidden><Icon size={14}/></span>
          <Link href={timelineHref(item)} className="timeline-card">
            <span className="timeline-kind">{TIMELINE_LABEL[item.kind]}</span>
            <strong>{item.label}</strong>
            <small>{item.detail ? `${item.detail} · ` : ""}{at ? at.toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" }) : ""}</small>
          </Link>
        </motion.li>;
      })}
    </ol>
    {items.length > shown && <button type="button" className="portal-secondary timeline-more" onClick={() => setShown(shown + PAGE)}>Show earlier</button>}
  </div>;
}
