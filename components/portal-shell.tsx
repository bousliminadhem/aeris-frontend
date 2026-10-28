"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, ArrowLeft, BookOpen, Bell, CalendarDays, ChevronDown, ClipboardList, Clock3, FileHeart, HeartPulse, LayoutDashboard, LogOut, MessageCircle, Search, Shield, Sparkles, UserRound, Users } from "lucide-react";
import { Brand } from "./brand";

type Portal = "doctor" | "patient" | "admin" | "nurse";
const config = {
  doctor: { title: "Clinician workspace", person: "Dr. Elena Park", role: "Emergency medicine", links: [{ href: "/doctor", label: "Triage queue", icon: LayoutDashboard }, { href: "/doctor/appointments", label: "Appointments", icon: CalendarDays }, { href: "/doctor/availability", label: "Availability", icon: Clock3 }, { href: "/doctor/patients", label: "Patient records", icon: FileHeart }, { href: "/doctor/ai/assistant", label: "Clinical assistant", icon: MessageCircle }] },
  patient: { title: "Patient portal", person: "Maya Laurent", role: "Demo patient", links: [{ href: "/patient", label: "Overview", icon: HeartPulse }, { href: "/patient/doctors", label: "Find a doctor", icon: Search }, { href: "/patient/appointments", label: "Appointments", icon: CalendarDays }, { href: "/patient/vitals", label: "Health log", icon: Activity }, { href: "/patient/checker", label: "Symptom guide", icon: Sparkles }, { href: "/patient/records", label: "My records", icon: FileHeart }, { href: "/patient/assistant", label: "My assistant", icon: MessageCircle }] },
  nurse: { title: "Nursing workspace", person: "Nursing team", role: "Assigned patients", links: [{ href: "/nurse", label: "Encounter queue", icon: Activity }] },
  admin: { title: "Admin console", person: "Alex Morgan", role: "Workspace admin", links: [{ href: "/admin", label: "Overview", icon: LayoutDashboard }, { href: "/admin#models", label: "Model status", icon: Activity }, { href: "/admin#users", label: "Users & roles", icon: Users }, { href: "/admin#audit", label: "Audit log", icon: ClipboardList }, { href: "/admin/guidelines", label: "Guideline corpus", icon: BookOpen }] },
};

export function PortalShell({ portal, children }: { portal: Portal; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [person,setPerson]=useState<{name:string;subtitle:string}|null>(null);
  const [unread,setUnread]=useState(0);
  useEffect(()=>{fetch("/api/auth/me",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{if(data?.role?.toLowerCase()===portal)setPerson({name:data.display_name,subtitle:portal==="doctor"?data.specialty??"Clinician":portal==="patient"?"Patient":portal==="nurse"?"Nursing":"Workspace admin"});else router.replace("/session/renew")}).catch(()=>router.replace("/session/renew"))},[portal,router]);
  useEffect(()=>{if(portal==="admin")return;fetch(`/api/demo/${portal}/me/notifications`,{cache:"no-store"}).then(r=>r.ok?r.json():null).then(box=>{if(box?.unreadCount!=null)setUnread(box.unreadCount)}).catch(()=>undefined)},[portal]);
  async function signOut(){await fetch("/api/auth/logout",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});router.replace("/login");router.refresh()}
  const c = config[portal];
  const name=person?.name??"Your account";
  return <div className={`portal portal-${portal}`}>
    <aside className="portal-sidebar"><div className="sidebar-top"><Brand /><div className="workspace-label"><span className="workspace-dot" /> {c.title} <ChevronDown size={13} /></div></div><nav className="side-nav" aria-label={`${c.title} navigation`}>{c.links.map(({ href, label, icon: Icon }) => <Link key={label} href={href} className={pathname === href || (href !== `/${portal}` && pathname.startsWith(`${href}/`)) ? "side-link active" : "side-link"}><Icon size={18} strokeWidth={1.65} /><span>{label}</span></Link>)}<Link href={`/${portal}/profile`} className={pathname.endsWith("/profile")?"side-link active":"side-link"}><UserRound size={18}/><span>My profile</span></Link></nav><div className="sidebar-bottom"><div className="sidebar-help"><Shield size={18} /><strong>Research prototype</strong><span>Synthetic demo records only. Not for clinical use.</span></div><Link className="side-link" href="/"><ArrowLeft size={18} /> Back to website</Link><div className="sidebar-person"><div className="person-avatar">{name.split(" ").map(x=>x[0]).slice(-2).join("")}</div><div><strong>{name}</strong><span>{person?.subtitle??""}</span></div><button type="button" onClick={signOut} aria-label="Sign out"><LogOut size={17} /></button></div></div></aside>
    <div className="portal-main-wrap"><header className="portal-topbar"><div className="mobile-brand"><Brand /></div><span className="topbar-path"><span>Aeris</span><span className="slash">/</span>{c.title}</span><div className="topbar-actions"><span className="demo-pill"><span /> DEMO MODE</span><Link href={`/${portal}`} aria-label={`Notifications — ${unread} unread`} className="topbar-bell" title={unread?`${unread} unread updates`:"You are all caught up"}><Bell size={18} />{unread>0&&<span className="bell-badge">{unread>9?"9+":unread}</span>}</Link><Link href={`/${portal}/profile`} className="topbar-avatar" aria-label="My profile">{name[0]}</Link></div></header><div className="prototype-banner"><span className="banner-symbol">✳</span> Prototype — AI-assisted triage. Not a diagnostic device. AI suggests, clinicians decide.</div><div className="portal-content">{children}</div><nav className="mobile-portal-nav" aria-label="Workspace navigation">{c.links.map(({href,label,icon:Icon})=><Link href={href} key={label}><Icon size={17}/><span>{label}</span></Link>)}<Link href={`/${portal}/profile`}><UserRound size={17}/><span>Profile</span></Link><button type="button" onClick={signOut}><LogOut size={17}/><span>Sign out</span></button></nav></div>
  </div>;
}
