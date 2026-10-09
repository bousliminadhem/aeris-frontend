"use client";

import { useEffect, useState } from "react";

export type AppointmentStatus = "Requested" | "Confirmed" | "Reschedule proposed" | "Declined" | "Canceled" | "Completed";
export type Appointment = { id: string; doctorId: string; patient: string; startsAt: string; reason: string; status: AppointmentStatus; proposedAt?: string; note?: string };
export type Diagnosis = { id: string; patient: string; description: string; code: string; status: "Working" | "Confirmed"; recordedAt: string; released?: boolean };
export type Prescription = { id: string; patient: string; medication: string; instructions: string; status: "Draft" | "Signed"; recordedAt: string; released?: boolean };
export type Slot = { id: string; doctorId: string; startsAt: string; durationMinutes: number; state?: string };
export type CareDemo = { appointments: Appointment[]; diagnoses: Diagnosis[]; prescriptions: Prescription[]; slots: Slot[]; vitals?: { time: string; spo2: number; hr: number | null }[]; directory?: typeof doctors; summaries?: { text: string; releasedAt: string }[] };

const at = (day: number, hour: number) => { const d = new Date(); d.setDate(d.getDate() + day); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
export const doctors = [
  { id: "dr-park", name: "Dr. Elena Park", specialty: "Emergency medicine", location: "Central Clinic · remote", languages: "English, French", initials: "EP", focus: "Respiratory assessment and urgent follow-up", color: "mint" },
  { id: "dr-moreau", name: "Dr. Camille Moreau", specialty: "Pulmonology", location: "North Health Centre · remote", languages: "French, English", initials: "CM", focus: "Breathing concerns and long-term lung care", color: "blue" },
  { id: "dr-haddad", name: "Dr. Sami Haddad", specialty: "Primary care", location: "Riverside Practice · remote", languages: "Arabic, French, English", initials: "SH", focus: "Ongoing care and referral coordination", color: "sand" },
];
export const initialCareDemo: CareDemo = {
  appointments: [{ id: "apt-1001", doctorId: "dr-park", patient: "Maya Laurent", startsAt: at(2, 10), reason: "Respiratory follow-up", status: "Confirmed" }, { id: "apt-1002", doctorId: "dr-moreau", patient: "Daniel Okafor", startsAt: at(3, 14), reason: "Persistent cough", status: "Requested" }],
  diagnoses: [{ id: "dx-1", patient: "Maya Laurent", description: "Dyspnea under evaluation", code: "R06.0", status: "Working", recordedAt: new Date().toISOString() }],
  prescriptions: [{ id: "rx-1", patient: "Maya Laurent", medication: "Example medication — synthetic", instructions: "Illustrative draft only. No treatment instructions.", status: "Draft", recordedAt: new Date().toISOString() }],
  slots: doctors.flatMap((doctor, i) => [1, 2, 3, 4, 5, 6].flatMap(day => [9, 10, 11, 14, 15].map(hour => ({ id: `${doctor.id}-${day}-${hour}`, doctorId: doctor.id, startsAt: at(day, hour + (i % 2)), durationMinutes: 30 })))),
};
const key = "aeris-care-demo-v1";
export function useCareDemo() {
  const [data, setData] = useState<CareDemo>(initialCareDemo);
  useEffect(() => {
    try { const saved = localStorage.getItem(key); if (saved) setData(JSON.parse(saved) as CareDemo); } catch { /* Keep synthetic fixtures if local storage is unavailable. */ }
  }, []);
  const update = (change: (previous: CareDemo) => CareDemo) => setData(previous => { const next = change(previous); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Preview remains usable without storage. */ } return next; });
  const book = (doctorId: string, startsAt: string, reason: string) => update(previous => ({ ...previous, appointments: [{ id: crypto.randomUUID(), doctorId, patient: "Maya Laurent", startsAt, reason, status: "Requested" }, ...previous.appointments] }));
  const setAppointment = (id: string, patch: Partial<Appointment>) => update(previous => ({ ...previous, appointments: previous.appointments.map(a => a.id === id ? { ...a, ...patch } : a) }));
  const addDiagnosis = (patient: string, description: string, code: string) => update(previous => ({ ...previous, diagnoses: [{ id: crypto.randomUUID(), patient, description, code, status: "Working", recordedAt: new Date().toISOString() }, ...previous.diagnoses] }));
  const setDiagnosis = (id: string, patch: Partial<Diagnosis>) => update(previous => ({ ...previous, diagnoses: previous.diagnoses.map(d => d.id === id ? { ...d, ...patch, released: false } : d) }));
  const removeDiagnosis = (id: string) => update(previous => ({ ...previous, diagnoses: previous.diagnoses.filter(d => d.id !== id) }));
  const releaseDiagnosis = (id: string) => update(previous => ({ ...previous, diagnoses: previous.diagnoses.map(d => d.id === id && d.status === "Confirmed" ? { ...d, released: true } : d) }));
  const addPrescription = (patient: string, medication: string, instructions: string) => update(previous => ({ ...previous, prescriptions: [{ id: crypto.randomUUID(), patient, medication, instructions, status: "Draft", recordedAt: new Date().toISOString() }, ...previous.prescriptions] }));
  const setPrescription = (id: string, patch: Partial<Prescription>) => update(previous => ({ ...previous, prescriptions: previous.prescriptions.map(p => p.id === id ? { ...p, ...patch, released: false } : p) }));
  const removePrescription = (id: string) => update(previous => ({ ...previous, prescriptions: previous.prescriptions.filter(p => p.id !== id) }));
  const releasePrescription = (id: string) => update(previous => ({ ...previous, prescriptions: previous.prescriptions.map(p => p.id === id && p.status === "Signed" ? { ...p, released: true } : p) }));
  const releaseSummary = (value: string) => update(previous => ({ ...previous, summaries: [{ text: value, releasedAt: new Date().toISOString() }] }));
  const setSlots = (slots: Slot[]) => update(previous => ({ ...previous, slots }));
  return { data, book, setAppointment, addDiagnosis, setDiagnosis, removeDiagnosis, releaseDiagnosis, addPrescription, setPrescription, removePrescription, releasePrescription, releaseSummary, setSlots };
}
export const formatSlot = (date: string) => new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(date));
