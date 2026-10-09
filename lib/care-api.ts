"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Appointment, AppointmentStatus, CareDemo, Slot, doctors } from "./care-demo";

/**
 * Care-scheduling data access (appointments, slots, directory, patient records).
 * Clinician chart data (encounters, notes, vitals, diagnoses, prescriptions)
 * lives in lib/encounters-api.ts and is keyed by real encounter IDs — the
 * former hard-coded encounterId:1 path was retired.
 */
type Row = Record<string, string | number | null>;
const date = (s: string) => s.endsWith("Z") ? s : `${s}Z`;
const status = (s: string): AppointmentStatus => ({ REQUESTED:"Requested", CONFIRMED:"Confirmed", RESCHEDULE_PROPOSED:"Reschedule proposed", DECLINED:"Declined", CANCELED:"Canceled", COMPLETED:"Completed" } as Record<string, AppointmentStatus>)[s] ?? "Requested";
async function request(path:string,method="GET",body?:object) {
  const response=await fetch(`/api/demo/${path}`,{method,headers:{"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,cache:"no-store"});
  if(!response.ok){const detail=await response.json().catch(()=>({}));throw new Error(detail.error??`API request failed (${response.status})`)}
  return response.status===204?null:response.json();
}
async function load(pathname:string):Promise<CareDemo>{
  const accountResponse=await fetch("/api/auth/me",{cache:"no-store"});if(!accountResponse.ok)throw new Error("Sign in to load your records");
  const account=await accountResponse.json() as {display_name:string;role:string};
  const isDoctor=pathname.startsWith("/doctor");
  const directoryRows=await request("doctors") as Row[];
  const directory=directoryRows.map((r:Row)=>{const fixture=doctors.find(d=>d.name===r.name)??doctors[0];return {...fixture,id:doctors.find(d=>d.name===r.name)?.id??String(r.id),name:String(r.name),specialty:String(r.specialty),location:String(r.location_label??""),languages:String(r.languages??""),focus:String(r.public_bio??"")}});
  const slots:Slot[]=[];
  if(isDoctor){const own=await request("doctor/me/slots") as Row[];slots.push(...own.map(r=>({id:String(r.id),doctorId:directory.find(d=>d.name===account.display_name)?.id??directory[0]?.id??"dr-park",startsAt:date(String(r.starts_at_utc)),durationMinutes:30,state:String(r.state??"OPEN")})));}
  else {const slotRows=await Promise.all(directoryRows.map(r=>request(`doctors/${r.id}/slots`) as Promise<Row[]>));slotRows.forEach((rows,i)=>slots.push(...rows.map(r=>({id:String(r.id),doctorId:directory[i].id,startsAt:date(String(r.starts_at_utc)),durationMinutes:30,state:"OPEN"}))));}
  const appointmentRows=await request(isDoctor?"doctor/me/appointments":"patient/me/appointments") as Row[];
  const appointments:Appointment[]=appointmentRows.map(r=>({id:String(r.id),doctorId:directory.find(d=>d.name===r.doctor_name)?.id??directory[directoryRows.findIndex(d=>String(d.id)===String(r.doctor_id))]?.id??"dr-park",patient:String(r.patient_name??account.display_name),startsAt:date(String(r.starts_at_utc)),reason:String(r.reason),status:status(String(r.status)),proposedAt:r.proposed_at_utc?date(String(r.proposed_at_utc)):undefined,note:r.clinician_note?String(r.clinician_note):undefined}));
  let summaries:CareDemo["summaries"]=[];
  if(!isDoctor){const records=await request("patient/me/records");summaries=records.summaries.map((r:Row)=>({text:String(r.summary_text),releasedAt:date(String(r.released_at))}));}
  return {appointments,slots,diagnoses:[],prescriptions:[],vitals:[],directory,summaries};
}

export function useCareWorkspace(){
  const pathname=usePathname();const [live,setLive]=useState<CareDemo|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState("");
  useEffect(()=>{let active=true;load(pathname).then(data=>{if(active)setLive(data)}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Could not load data")}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[pathname]);
  const data=live??{appointments:[],slots:[],diagnoses:[],prescriptions:[],directory:[],summaries:[],vitals:[]};const mode:"loading"|"live"|"error"=loading?"loading":live?"live":"error";
  const mutate=async(path:string,method:string,body?:object)=>{try{setError("");await request(path,method,body);setLive(await load(pathname));return true}catch(e){setError(e instanceof Error?e.message:"Request failed");return false}};
  const book=async(doctorId:string,startsAt:string,reason:string)=>{if(!live)return false;const slot=data.slots.find(s=>s.doctorId===doctorId&&s.startsAt===startsAt);return slot?mutate("patient/me/appointments","POST",{slotId:Number(slot.id),reason}):false};
  const setAppointment=async(id:string,patch:Partial<Appointment>)=>{if(!live)return false;const previous=data.appointments.find(a=>a.id===id);if(!previous)return false;const action=patch.status==="Reschedule proposed"?"PROPOSE":patch.status==="Canceled"?"CANCEL":patch.status==="Declined"?"DECLINE":patch.status==="Completed"?"COMPLETE":patch.status==="Confirmed"&&previous.status==="Reschedule proposed"?"ACCEPT_PROPOSAL":"CONFIRM";const proposed=data.slots.find(s=>s.doctorId===previous.doctorId&&s.startsAt===patch.proposedAt);return mutate(`${pathname.startsWith("/doctor")?"doctor":"patient"}/me/appointments/${id}`,"PATCH",{action,proposedSlotId:proposed?Number(proposed.id):undefined,note:patch.note})};
  const setSlots=async(slots:Slot[])=>{if(!live)return false;const added=slots.find(s=>!data.slots.some(old=>old.id===s.id));const removed=data.slots.find(s=>!slots.some(next=>next.id===s.id));if(added)return mutate("doctor/me/slots","POST",{startsAt:added.startsAt,zoneId:Intl.DateTimeFormat().resolvedOptions().timeZone});if(removed)return mutate(`doctor/me/slots/${removed.id}`,"DELETE");return false};
  return {data,mode,error,book,setAppointment,setSlots};
}
