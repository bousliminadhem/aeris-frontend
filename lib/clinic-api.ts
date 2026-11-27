/**
 * Clinic layout and stays: ward board, admissions, nurse rounds and handoff, outpatient
 * check-in, admin facility setup and the patient's own stay (all through the BFF).
 */
import { api, ApiError } from "@/lib/api-client";
import type { RiskBand } from "@/lib/deterioration-api";

export type Rounds = "ON_TIME" | "DUE" | "OVERDUE";
export type StayRisk = { status: string; riskBand: RiskBand | null; completedAt: string | null; calibratedRisk?: number | null };
/** A bed's occupant: full details only for staff caring for the patient (visible=true). */
export type Stay = {
  visible: boolean; admissionId?: number; encounterId?: number; patientId?: number; patientName?: string; age?: number | null; sex?: string | null;
  reason?: string; attendingDoctor?: string; admittedAt?: string; dayOfStay?: number; observationHours?: number; lastVitalsAt?: string | null;
  minutesToDue?: number; rounds?: Rounds; risk?: StayRisk | null;
};
export type Visit = { visible: boolean; checkedInAt: string; encounterId?: number; patientName?: string; doctor?: string; status?: string };
export type Bed = { id: number; label: string; status: "AVAILABLE" | "OCCUPIED" | "CLEANING" | "OUT_OF_SERVICE"; stay: Stay | null };
export type Room = { id: number; code: string; kind: "CONSULTATION" | "TRIAGE" | "WARD" | "ICU"; beds: Bed[]; visit?: Visit | null };
export type UnitSummary = { beds: number; occupied: number; available: number; cleaning: number; roundsOverdue: number; highRisk: number };
export type Unit = { id: number; code: string; name: string; kind: "OUTPATIENT" | "EMERGENCY" | "WARD" | "ICU"; floorLabel: string | null;
  observationHours: number; rooms: Room[]; summary: UnitSummary; nurses?: { id: number; name: string }[] };

export type FreeBeds = { unitId: number; unitName: string; kind: string; observationHours: number; beds: { id: number; label: string }[] }[];
export type Admission = {
  id: number; status: "ADMITTED" | "DISCHARGED"; unitId: number; unit: string; unitKind: string; room: string | null; bed: string | null; bedId: number | null;
  reason: string; attendingDoctor: string; admittedAt: string; dischargedAt: string | null; dayOfStay: number; observationHours: number;
  dischargeNote?: string | null; encounterId?: number; bedHistory?: { bed: string; unit: string; from_at: string; to_at: string | null; reason: string | null }[];
};
export type HandoffPatient = Stay & {
  unit: string; bed: string; measurements: number; bandBefore: RiskBand | null;
  flags: { severity: string; message: string; at: string }[]; events: { type: string; label: string | null; at: string }[];
  latestVitals: { type: string; value: number; unit: string }[];
};
export type Arrival = { id: number; starts_at: string; reason: string; patient_name: string; age: number | null; doctor_name: string;
  encounter_id: number | null; checked_in_at: string | null; room_code: string | null };
export type Arrivals = { covers: boolean; appointments: Arrival[]; rooms: { id: number; code: string; unit_name: string; busy: number | boolean }[] };
export type Facility = { units: Unit[]; inactiveUnits: { id: number; code: string; name: string; kind: string }[]; nurses: { id: number; name: string; email: string }[] };
export type MyStay = { current: Admission | null; past: Admission[]; visit: { room_code: string; unit_name: string; doctor_name: string; checked_in_at: string } | null };

// doctor
export const fetchDoctorWard = () => api<{ units: Unit[] }>("doctor/me/ward");
export const fetchFreeBeds = () => api<FreeBeds>("doctor/me/beds/available");
export const fetchEncounterAdmission = (encounterId: number | string) =>
  api<{ admission: Admission | null }>(`doctor/me/encounters/${encounterId}/admission`).then(r => r.admission);
export const admitPatient = (encounterId: number | string, body: { unitId: number; bedId: number; reason: string; observationHours?: number }) =>
  api<{ admissionId: number; bed: string }>(`doctor/me/encounters/${encounterId}/admit`, "POST", body);
export const transferPatient = (admissionId: number, bedId: number, reason?: string) =>
  api<{ admissionId: number; bed: string }>(`doctor/me/admissions/${admissionId}/transfer`, "POST", { bedId, reason });
export const dischargePatient = (admissionId: number, note?: string) => api(`doctor/me/admissions/${admissionId}/discharge`, "POST", { note });
export const setRoundInterval = (admissionId: number, observationHours: number) => api(`doctor/me/admissions/${admissionId}/rounds`, "PATCH", { observationHours });

// nurse
export const fetchNurseWard = () => api<{ units: Unit[] }>("nurse/me/ward");
export const markBedReady = (bedId: number) => api(`nurse/me/beds/${bedId}/ready`, "POST", {});
export const fetchHandoff = (hours: number) => api<{ hours: number; patients: HandoffPatient[] }>(`nurse/me/handoff?hours=${hours}`);
export const fetchArrivals = () => api<Arrivals>("nurse/me/arrivals");
export const checkIn = (appointmentId: number, roomId: number) =>
  api<{ encounterId: number; room: string }>(`nurse/me/appointments/${appointmentId}/check-in`, "POST", { roomId });

// admin
export const fetchFacility = () => api<Facility>("admin/facility");
export const createUnit = (body: { code: string; name: string; kind: string; floorLabel?: string; observationHours?: number }) => api<{ id: number }>("admin/facility/units", "POST", body);
export const updateUnit = (id: number, body: { name?: string; floorLabel?: string; observationHours?: number; active?: boolean }) => api(`admin/facility/units/${id}`, "PATCH", body);
export const createRoom = (unitId: number, body: { code: string; kind: string; beds: number }) => api(`admin/facility/units/${unitId}/rooms`, "POST", body);
export const createBed = (roomId: number, label: string) => api(`admin/facility/rooms/${roomId}/beds`, "POST", { label });
export const setBedStatus = (bedId: number, status: string) => api(`admin/facility/beds/${bedId}`, "PATCH", { status });
export const assignNurse = (unitId: number, nurseId: number) => api(`admin/facility/units/${unitId}/nurses`, "POST", { nurseId });
export const removeNurse = (unitId: number, nurseId: number) => api(`admin/facility/units/${unitId}/nurses/${nurseId}`, "DELETE");

// patient
export const fetchMyStay = () => api<MyStay>("patient/me/stay").catch(e => { if (e instanceof ApiError && e.isNotFound) return null; throw e; });

export const UNIT_KIND_LABEL: Record<string, string> = { OUTPATIENT: "Outpatient clinic", EMERGENCY: "Emergency", WARD: "Ward", ICU: "Intensive care" };
export const BED_STATUS_LABEL: Record<string, string> = { AVAILABLE: "Free", OCCUPIED: "Occupied", CLEANING: "Cleaning", OUT_OF_SERVICE: "Out of service" };
export const ROUNDS_LABEL: Record<Rounds, string> = { ON_TIME: "On time", DUE: "Due now", OVERDUE: "Overdue" };

/** "in 2 h 10", "35 min late". */
export function dueText(minutes: number | undefined) {
  if (minutes === undefined) return "";
  const m = Math.abs(minutes), text = m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}` : `${m} min`;
  return minutes < 0 ? `${text} late` : `in ${text}`;
}

/** Every bed of the units that has a visible patient, most urgent round first. */
export function roundList(units: Unit[]) {
  return units.flatMap(u => u.rooms.flatMap(r => r.beds.filter(b => b.stay?.visible).map(b => ({ unit: u, room: r, bed: b, stay: b.stay as Stay }))))
    .sort((a, b) => (a.stay.minutesToDue ?? 0) - (b.stay.minutesToDue ?? 0));
}
