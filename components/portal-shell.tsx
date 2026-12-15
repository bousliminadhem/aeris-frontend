"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, ArrowLeft, BedDouble, BookOpen, Bell, BrainCircuit, Building2, CalendarDays, ClipboardList, Clock3, DoorOpen, FileHeart, HeartPulse, LayoutDashboard, LogOut, MessageCircle, MessagesSquare, MoreHorizontal, Search, Sparkles, UserRound, Users, X } from "lucide-react";
import { Brand } from "./brand";
import { CommandPalette } from "./command-palette";

type Portal = "doctor" | "patient" | "admin" | "nurse";
const config = {
  doctor: { title: "Clinician workspace", links: [{ href: "/doctor", label: "Triage queue", short: "Queue", icon: LayoutDashboard }, { href: "/doctor/ward", label: "Ward board", short: "Ward", icon: BedDouble }, { href: "/doctor/messages", label: "Messages", icon: MessagesSquare }, { href: "/doctor/appointments", label: "Appointments", short: "Schedule", icon: CalendarDays }, { href: "/doctor/patients", label: "Patient records", short: "Patients", icon: FileHeart }, { href: "/doctor/availability", label: "Availability", icon: Clock3 }, { href: "/doctor/ai", label: "AI models", icon: BrainCircuit }, { href: "/doctor/ai/assistant", label: "Clinical assistant", icon: MessageCircle }] },
  patient: { title: "Patient portal", links: [{ href: "/patient", label: "Overview", short: "Home", icon: HeartPulse }, { href: "/patient/appointments", label: "Appointments", short: "Visits", icon: CalendarDays }, { href: "/patient/messages", label: "Messages", icon: MessagesSquare }, { href: "/patient/records", label: "My records", short: "Records", icon: FileHeart }, { href: "/patient/vitals", label: "Health log", icon: Activity }, { href: "/patient/doctors", label: "Find a doctor", icon: Search }, { href: "/patient/checker", label: "Symptom guide", icon: Sparkles }, { href: "/patient/assistant", label: "My assistant", icon: MessageCircle }, { href: "/patient/ai", label: "AI in my care", icon: BrainCircuit }] },
  nurse: { title: "Nursing workspace", links: [{ href: "/nurse", label: "Encounter queue", short: "Queue", icon: Activity }, { href: "/nurse/ward", label: "My unit · rounds", short: "Rounds", icon: BedDouble }, { href: "/nurse/arrivals", label: "Arrivals", short: "Arrivals", icon: DoorOpen }, { href: "/nurse/handoff", label: "Shift handoff", short: "Handoff", icon: ClipboardList }] },
  admin: { title: "Admin console", links: [{ href: "/admin", label: "Overview", icon: LayoutDashboard }, { href: "/admin#models", label: "Model status", icon: Activity }, { href: "/admin#users", label: "Users & roles", icon: Users }, { href: "/admin#audit", label: "Audit log", icon: ClipboardList }, { href: "/admin/facility", label: "Facility", icon: Building2 }, { href: "/admin/guidelines", label: "Guideline corpus", icon: BookOpen }] },
};

export function PortalShell({ portal, children }: { portal: Portal; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [person, setPerson] = useState<{ name: string; subtitle: string } | null>(null);
  const [unread, setUnread] = useState(0);
  const [palette, setPalette] = useState(false);
  const [more, setMore] = useState(false);
  useEffect(() => { fetch("/api/auth/me", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(data => { if (data?.role?.toLowerCase() === portal) setPerson({ name: data.display_name, subtitle: portal === "doctor" ? data.specialty ?? "Clinician" : portal === "patient" ? "Patient" : portal === "nurse" ? "Nursing" : "Workspace admin" }); else router.replace("/session/renew"); }).catch(() => router.replace("/session/renew")); }, [portal, router]);
  useEffect(() => { if (portal === "admin") return; fetch(`/api/demo/${portal}/me/notifications`, { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(box => { if (box?.unreadCount != null) setUnread(box.unreadCount); }).catch(() => undefined); }, [portal]);
  // Ctrl/Cmd+K opens the palette from anywhere in the portal.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(p => !p); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { setMore(false); }, [pathname]);
  async function signOut() { await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); router.replace("/login"); router.refresh(); }
  const c = config[portal];
  // The most specific matching link is active, so /doctor/ai/assistant lights "Clinical assistant", not "AI models".
  const activeHref = c.links.map(l => l.href).filter(h => pathname === h || (h !== `/${portal}` && pathname.startsWith(`${h}/`))).sort((a, b) => b.length - a.length)[0];
  const onProfile = pathname.endsWith("/profile");
  const name = person?.name ?? "Your account";
  const initials = name.split(" ").map(x => x[0]).slice(-2).join("");
  const current = onProfile ? "My profile" : /\/encounter\//.test(pathname) ? "Encounter" : /\/patients\/\d/.test(pathname) ? "Patient record" : /\/doctors\/\d/.test(pathname) ? "Doctor profile" : c.links.find(l => l.href === activeHref)?.label ?? c.title;
  const primary = (c.links as { href: string; label: string; short?: string; icon: typeof Search }[]).slice(0, 4);
  const pages = [...c.links.map(l => ({ href: l.href, label: l.label })), { href: `/${portal}/profile`, label: "My profile" }];
  return <div className={`portal portal-${portal}`}>
    <aside className="portal-sidebar">
      <div className="sidebar-top"><Brand /><div className="workspace-label"><span className="workspace-dot" /> {c.title}</div></div>
      <nav className="side-nav" aria-label={`${c.title} navigation`}>
        {c.links.map(({ href, label, icon: Icon }) => <Link key={label} href={href} aria-current={href === activeHref ? "page" : undefined} className={href === activeHref ? "side-link active" : "side-link"}><Icon size={18} strokeWidth={1.65} /><span>{label}</span></Link>)}
        <Link href={`/${portal}/profile`} aria-current={onProfile ? "page" : undefined} className={onProfile ? "side-link active" : "side-link"}><UserRound size={18} strokeWidth={1.65} /><span>My profile</span></Link>
      </nav>
      <div className="sidebar-bottom">
        <p className="sidebar-note">Research prototype · synthetic records only</p>
        <Link className="side-link" href="/"><ArrowLeft size={18} strokeWidth={1.65} /> Back to website</Link>
        <div className="sidebar-person"><div className="person-avatar">{initials}</div><div><strong>{name}</strong><span>{person?.subtitle ?? ""}</span></div><button type="button" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div>
      </div>
    </aside>
    <div className="portal-main-wrap">
      <header className="portal-topbar">
        <div className="mobile-brand"><Brand /></div>
        <span className="topbar-path"><span>{c.title}</span><span className="slash">/</span><b>{current}</b></span>
        <button type="button" className="topbar-search" onClick={() => setPalette(true)} aria-label="Search and jump (Ctrl+K)"><Search size={15} /><span>{portal === "doctor" ? "Search patients, encounters, actions" : "Search or jump to…"}</span><kbd>Ctrl K</kbd></button>
        <div className="topbar-actions">
          <span className="demo-pill" title="Synthetic demo data"><span /> Synthetic data</span>
          <Link href={`/${portal}`} aria-label={`Notifications — ${unread} unread`} className="topbar-bell" title={unread ? `${unread} unread updates` : "You are all caught up"}><Bell size={17} />{unread > 0 && <span className="bell-badge">{unread > 9 ? "9+" : unread}</span>}</Link>
          <Link href={`/${portal}/profile`} className="topbar-avatar" aria-label="My profile">{initials || name[0]}</Link>
        </div>
      </header>
      <div className="portal-sheet">
        <div className="prototype-banner">Prototype · AI-assisted triage, not a diagnostic device. AI suggests, clinicians decide.</div>
        <main id="content" className="portal-content">{children}</main>
      </div>
      <nav className="mobile-portal-nav" aria-label="Workspace navigation">
        {primary.map(({ href, label, short, icon: Icon }) => <Link href={href} key={label} aria-current={href === activeHref ? "page" : undefined} className={href === activeHref ? "on" : undefined}><Icon size={19} strokeWidth={1.7} /><span>{short ?? label}</span></Link>)}
        <button type="button" onClick={() => setMore(true)} aria-expanded={more} aria-haspopup="dialog"><MoreHorizontal size={19} /><span>More</span></button>
      </nav>
      {more && <div className="more-scrim" onClick={() => setMore(false)}>
        <div className="more-sheet" role="dialog" aria-modal="true" aria-label="All pages" onClick={e => e.stopPropagation()}>
          <div className="more-head"><strong>{c.title}</strong><button type="button" onClick={() => setMore(false)} aria-label="Close"><X size={18} /></button></div>
          <button type="button" className="more-search" onClick={() => { setMore(false); setPalette(true); }}><Search size={16} /> Search or jump to…</button>
          <div className="more-grid">
            {[...c.links, { href: `/${portal}/profile`, label: "My profile", icon: UserRound }].map(({ href, label, icon: Icon }) => <Link key={label} href={href} className={href === activeHref || (label === "My profile" && onProfile) ? "on" : undefined}><Icon size={18} strokeWidth={1.7} /><span>{label}</span></Link>)}
          </div>
          <div className="more-foot"><Link href="/"><ArrowLeft size={16} /> Back to website</Link><button type="button" onClick={signOut}><LogOut size={16} /> Sign out</button></div>
        </div>
      </div>}
    </div>
    <CommandPalette portal={portal} pages={pages} open={palette} onClose={() => setPalette(false)} />
  </div>;
}
