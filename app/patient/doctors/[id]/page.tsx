"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock, CalendarDays, Check, Languages, Loader2, MapPin, Send, ShieldCheck, Stethoscope } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { Stars } from "@/components/stars";
import { bookSlot, fetchDoctorDetails, formatNextOpen, type DoctorDetails, type DetailSlot } from "@/lib/encounters-api";

const osmMap = (lat: number, lng: number) => {
  const d = 0.008;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d}%2C${lat - d}%2C${lng + d}%2C${lat + d}&layer=mapnik&marker=${lat}%2C${lng}`;
};

export default function DoctorDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [doctor, setDoctor] = useState<DoctorDetails | null>(null);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [slot, setSlot] = useState<DetailSlot | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(false);
  const [bookError, setBookError] = useState("");

  const load = useCallback(async () => {
    setMode("loading");
    try { setDoctor(await fetchDoctorDetails(id)); setMode("live"); setError(""); }
    catch (e) { setDoctor(null); setMode("error"); setError(e instanceof Error ? e.message : "Profile unavailable"); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const days = useMemo(() => {
    if (!doctor) return [] as { day: string; label: string; slots: DetailSlot[] }[];
    const groups = new Map<string, DetailSlot[]>();
    doctor.slots.forEach(s => {
      const iso = s.starts_at_utc.endsWith("Z") ? s.starts_at_utc : `${s.starts_at_utc}Z`;
      const day = iso.slice(0, 10);
      groups.set(day, [...(groups.get(day) ?? []), s]);
    });
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(0, 7).map(([day, slots]) => ({
      day,
      label: new Date(`${day}T12:00:00Z`).toLocaleDateString("en", { weekday: "long", month: "short", day: "numeric" }),
      slots,
    }));
  }, [doctor]);

  async function requestVisit() {
    if (!slot || reason.trim().length < 5) return;
    setBusy(true); setBookError("");
    try {
      await bookSlot(slot.id, reason.trim());
      setBooked(true);
    } catch (e) {
      setBookError(e instanceof Error ? e.message : "Could not send the request");
    } finally { setBusy(false); }
  }

  if (mode !== "live" || !doctor) return <PortalShell portal="patient"><CareSyncStatus mode={mode} error={error} />
    <div className="care-empty">{mode === "loading" ? "Loading the profile…" : `${error} `}<Link href="/patient/doctors">Back to the directory</Link></div></PortalShell>;

  const initials = doctor.name.replace("Dr. ", "").split(" ").map(x => x[0]).slice(0, 2).join("");
  return <PortalShell portal="patient"><CareSyncStatus mode={mode} error={error} />
    <Link className="care-back" href="/patient/doctors"><ArrowLeft size={16} /> All doctors</Link>
    <section className="care-panel doctor-hero">
      <span className="directory-avatar big">{initials}</span>
      <div className="doctor-hero-copy">
        <span className="page-eyebrow">{doctor.specialty.toUpperCase()} · SYNTHETIC PROFILE</span>
        <h1>{doctor.name}</h1>
        <p>{doctor.public_bio}</p>
        <div className="doctor-hero-meta">
          <Stars value={doctor.rating_average} /><small className="context-meta">{doctor.rating_total ?? 0} synthetic reviews</small>
          <span><MapPin size={14} /> {doctor.clinic_name}{doctor.city ? ` · ${doctor.city}` : ""}</span>
          <span><Languages size={14} /> {doctor.languages ?? "Languages not set"}</span>
          <span className={`care-status ${doctor.accepting_requests ? "confirmed" : ""}`}>{doctor.accepting_requests ? "Accepting requests" : "Not accepting"}</span>
        </div>
        {doctor.next_available && <div className="next-open-badge doctor-hero-next"><CalendarClock size={14} /><span>Next available <b>{formatNextOpen(doctor.next_available)}</b></span><small>{doctor.open_week} slots open this week</small></div>}
      </div>
    </section>
    <div className="care-two-column">
      <div>
        <section className="care-panel"><span className="page-eyebrow">CLINIC LOCATION</span><h2>Where to find the clinic</h2>
          {doctor.latitude != null && doctor.longitude != null
            ? <div className="map-frame"><iframe title={`Map to ${doctor.clinic_name ?? doctor.name}`} src={osmMap(doctor.latitude, doctor.longitude)} loading="lazy" /></div>
            : <p className="care-empty">No clinic coordinates on file for this doctor yet.</p>}
          <div className="record-summary"><MapPin size={16} /><span>{doctor.clinic_name} · {doctor.city}</span><span>{doctor.location_label}</span></div>
          <p className="care-panel-lede">For anything urgent, call your care team or local emergency services directly — do not wait for an online request.</p>
        </section>
        <section className="care-panel"><span className="page-eyebrow">PATIENT FEEDBACK · SYNTHETIC</span><h2>Reviews</h2>
          <div className="review-list">{doctor.reviews.map((r, i) => <div className="review-row" key={i}>
            <Stars value={r.stars} />
            <div><p>“{r.comment}”</p><small className="context-meta">{r.author_label} · {new Date(r.created_at).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}</small></div>
          </div>)}
            {doctor.reviews.length === 0 && <p className="care-empty">No reviews yet.</p>}</div>
        </section>
      </div>
      <aside>
        <section className="care-panel booking-panel"><span className="page-eyebrow">REQUEST A VISIT</span><h2>Choose a time</h2>
          <p>Availability for the next days. Requests need the doctor's confirmation.</p>
          {booked && <p className="profile-success" role="status"><Check size={15} /> Request sent — track it under Appointments.</p>}
          {bookError && <p className="auth-error" role="alert">{bookError}</p>}
          <div className="day-groups">{days.map(d => <div className="day-group" key={d.day}>
            <span className="page-eyebrow">{d.label}</span>
            <div className="slot-row">{d.slots.map(s => {
              const time = new Date(s.starts_at_utc.endsWith("Z") ? s.starts_at_utc : `${s.starts_at_utc}Z`);
              const label = `${String(time.getHours()).padStart(2, "0")}:${String(time.getMinutes()).padStart(2, "0")}`;
              return <button key={s.id} type="button" className={`slot-chip slot-open ${slot?.id === s.id ? "selected" : ""}`} onClick={() => { setSlot(s); setBooked(false); }}><strong>{label}</strong><small>30 min</small></button>;
            })}</div>
          </div>)}
            {days.length === 0 && <div className="care-empty">{busy ? <Loader2 className="spin" size={16} /> : null} No open slots right now — check back soon.</div>}
          </div>
          <label className="intake-field">Reason for the visit<textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Follow-up on breathing difficulty" /></label>
          <button className="portal-primary" disabled={!slot || reason.trim().length < 5 || busy} onClick={requestVisit}>{busy ? "Sending…" : <><Send size={15} /> Send request</>}</button>
          <small>30-minute slots · shown in your device time zone</small>
        </section>
        <section className="care-panel"><span className="page-eyebrow">GOOD TO KNOW</span><h2>Before your visit</h2>
          <p className="care-panel-lede"><ShieldCheck size={14} /> Only confirmed appointments appear in your calendar. Your care team sees the reason you write here.</p>
          <p className="care-panel-lede"><CalendarDays size={14} /> Need to change a request? Open Appointments — rescheduling goes back to the doctor for approval.</p>
          <p className="care-panel-lede"><Stethoscope size={14} /> Share home measurements and questions from your Health log before the visit.</p>
        </section>
      </aside>
    </div>
  </PortalShell>;
}
