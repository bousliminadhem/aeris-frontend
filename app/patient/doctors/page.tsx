"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, LocateFixed, MapPin, Search, Stethoscope } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { Stars } from "@/components/stars";
import { Reveal } from "@/components/motion";
import { fetchPatientDirectory, formatNextOpen, haversineKm, type DirectoryDoctor } from "@/lib/encounters-api";

type Fix = { lat: number; lng: number };
const CITY_FALLBACK: Record<string, Fix> = {
  "Tunis": { lat: 36.8065, lng: 10.1815 },
  "Ariana": { lat: 36.8625, lng: 10.1956 },
  "La Marsa": { lat: 36.8783, lng: 10.3247 },
};

export default function FindDoctorPage() {
  const [rows, setRows] = useState<DirectoryDoctor[] | null>(null);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [specialty, setSpecialty] = useState("All specialties");
  const [city, setCity] = useState("All cities");
  const [sort, setSort] = useState<"rating" | "name">("rating");
  const [fix, setFix] = useState<Fix | null>(null);
  const [geoNote, setGeoNote] = useState("");

  useEffect(() => {
    fetchPatientDirectory().then(r => { setRows(r); setMode("live"); }).catch(e => { setError(e instanceof Error ? e.message : "Directory unavailable"); setMode("error"); });
  }, []);

  function locate() {
    if (!navigator.geolocation) { setGeoNote("Your browser does not support location â€” pick your city instead."); return; }
    setGeoNote("Locatingâ€¦");
    navigator.geolocation.getCurrentPosition(
      pos => { setFix({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setGeoNote("Sorted by distance from you."); },
      () => setGeoNote("Location unavailable â€” pick your city instead."),
      { timeout: 8000 });
  }

  const cities = useMemo(() => [...new Set((rows ?? []).map(d => d.city).filter(Boolean))] as string[], [rows]);
  const found = useMemo(() => {
    let list = (rows ?? []).filter(d =>
      (specialty === "All specialties" || d.specialty === specialty) &&
      (city === "All cities" || d.city === city) &&
      `${d.name} ${d.specialty} ${d.location_label ?? ""} ${d.languages ?? ""}`.toLowerCase().includes(query.toLowerCase()));
    if (fix) list = [...list].sort((a, b) => {
      const da = a.latitude == null ? 9e9 : haversineKm(fix, { lat: a.latitude, lng: a.longitude! });
      const db = b.latitude == null ? 9e9 : haversineKm(fix, { lat: b.latitude, lng: b.longitude! });
      return da - db;
    });
    else if (sort === "rating") list = [...list].sort((a, b) => (b.rating_average ?? 0) - (a.rating_average ?? 0));
    else list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list.map(d => ({ ...d, distanceKm: fix && d.latitude != null ? haversineKm(fix, { lat: d.latitude, lng: d.longitude! }) : null }));
  }, [rows, specialty, city, query, fix, sort]);

  return <PortalShell portal="patient"><CareSyncStatus mode={mode} error={error} />
    <div className="page-heading"><div><span className="page-eyebrow">FIND CARE Â· SYNTHETIC DIRECTORY</span><h1>Find your doctor<span className="heading-spark">âœ³</span></h1><p>Full profiles with clinic locations, availability and ratings. Request a specific available time.</p></div></div>
    <Reveal><section className="care-panel directory-tools">
      <div className="care-searchbar"><Search size={18} /><input aria-label="Search doctors" placeholder="Search name, specialty, location or language" value={query} onChange={e => setQuery(e.target.value)} /></div>
      <div className="directory-filters">
        <select aria-label="Specialty" value={specialty} onChange={e => setSpecialty(e.target.value)}><option>All specialties</option>{[...new Set((rows ?? []).map(d => d.specialty))].map(s => <option key={s}>{s}</option>)}</select>
        <select aria-label="City" value={city} onChange={e => { setCity(e.target.value); if (e.target.value !== "All cities" && CITY_FALLBACK[e.target.value]) setFix(CITY_FALLBACK[e.target.value]); }}><option>All cities</option>{cities.map(c => <option key={c}>{c}</option>)}</select>
        <select aria-label="Sort by" value={fix ? "distance" : sort} onChange={e => { const v = e.target.value; if (v === "distance") locate(); else { setFix(null); setSort(v as "rating" | "name"); } }}>
          <option value="rating">Top rated</option><option value="name">Name Aâ€“Z</option>{fix && <option value="distance">Closest to me</option>}
        </select>
        <button type="button" className="portal-secondary" onClick={locate}><LocateFixed size={15} /> Near me</button>
      </div>
      {geoNote && <p className="care-panel-lede">{geoNote}</p>}
    </section></Reveal>
    <div className="doctor-directory wide">{found.map(d => {
      const initials = d.name.replace("Dr. ", "").split(" ").map(x => x[0]).slice(0, 2).join("");
      return <Link href={`/patient/doctors/${d.id}`} key={`${d.id}-${found.length}`} className="directory-card card-link filter-pop">
        <span className="directory-avatar mint">{initials}</span>
        <span className="directory-copy">
          <strong>{d.name}</strong>
          <small><Stethoscope size={13} />{d.specialty}</small>
          <small><MapPin size={13} />{d.clinic_name ?? d.location_label}{d.city ? ` Â· ${d.city}` : ""}{d.distanceKm != null ? ` Â· ${d.distanceKm} km` : ""}</small>
          <span>{d.public_bio}</span>
        </span>
        <span className="directory-side">
          {d.next_available && <span className="next-open-badge"><CalendarClock size={13} /><b>Next {formatNextOpen(d.next_available)}</b><small>{d.open_week} slots open</small></span>}
          <Stars value={d.rating_average} />
          <small className="context-meta">{d.rating_total ?? 0} reviews</small>
          <span className="directory-open">View profile <ArrowRight size={15} /></span>
        </span>
      </Link>;
    })}{mode === "live" && found.length === 0 && <div className="care-empty">No matching doctors. Try a different search.</div>}</div>
  </PortalShell>;
}
