"use client";

import { useEffect, useState } from "react";
import { BedDouble, DoorOpen } from "lucide-react";
import { relativeTime } from "@/lib/encounters-api";
import { fetchMyStay, type MyStay } from "@/lib/clinic-api";

/** Patient overview: where I am right now (admitted to a bed, or checked in for a visit). No risk figures, ever. */
export function MyStayCard() {
  const [stay, setStay] = useState<MyStay | null>(null);
  useEffect(() => { fetchMyStay().then(setStay).catch(() => setStay(null)); }, []);
  if (!stay || (!stay.current && !stay.visit)) return null;
  const c = stay.current, v = stay.visit;
  return <section className="cl-mystay" aria-label="My stay">
    {c ? <>
      <span className="page-eyebrow"><BedDouble size={14} /> You are admitted · day {c.dayOfStay}</span>
      <h2>{c.unit}{c.room ? ` · room ${c.room}, bed ${c.bed}` : ""}</h2>
      <p className="cl-muted">Since {new Date(c.admittedAt).toLocaleString("en", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} · doctor in charge: {c.attendingDoctor}</p>
      <p className="cl-muted">A nurse checks your vital signs about every {c.observationHours} hour{c.observationHours === 1 ? "" : "s"}. Ask them if anything worries you.</p>
    </> : v && <>
      <span className="page-eyebrow"><DoorOpen size={14} /> You are checked in</span>
      <h2>{v.unit_name} · room {v.room_code}</h2>
      <p className="cl-muted">With {v.doctor_name} · checked in {relativeTime(v.checked_in_at)}.</p>
    </>}
  </section>;
}
