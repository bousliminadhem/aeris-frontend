"use client";

import { useState } from "react";
import { Check, CheckCheck, Bell } from "lucide-react";
import { CareSyncStatus } from "@/components/care-sync-status";
import { relativeTime, useNotifications } from "@/lib/encounters-api";

/** Backend-owned notification panel — rendered inside the doctor, nurse and patient dashboards. */
export function NotificationCenter({ role }: { role: "patient" | "doctor" | "nurse" }) {
  const { items, unreadCount, mode, markRead, markAll } = useNotifications(role);
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, 4);
  return <section className="care-panel" id="notifications">
    <div className="care-panel-header"><div><Bell size={19} /><span>Notifications</span></div>
      <div className="clinical-actions">
        {unreadCount > 0 && <button className="portal-secondary" onClick={markAll}><CheckCheck size={14} /> Mark all read</button>}
        {items.length > 4 && <button className="portal-secondary" onClick={() => setExpanded(v => !v)}>{expanded ? "Show less" : `Show all (${items.length})`}</button>}
      </div>
    </div>
    <CareSyncStatus mode={mode} error={mode === "error" ? "Notifications unavailable" : undefined} />
    <div className="notif-list">{visible.map(n => <div className={`notif-row ${n.unread ? "unread" : ""}`} key={n.id}>
      <span className="notif-dot" aria-hidden="true" />
      <div><strong>{n.title}</strong>{n.body && <small>{n.body}</small>}<small className="context-meta">{relativeTime(n.created_at)} · {n.kind.replaceAll("_", " ").toLowerCase()}</small></div>
      {!!n.unread && <button className="portal-secondary" aria-label="Mark as read" onClick={() => markRead(n.id)}><Check size={14} /></button>}
    </div>)}
      {mode === "live" && items.length === 0 && <div className="care-empty">Nothing new. Updates about appointments, results and refills will appear here.</div>}
    </div>
    {unreadCount > 0 && <p className="care-panel-lede">{unreadCount} unread update{unreadCount === 1 ? "" : "s"}.</p>}
  </section>;
}
