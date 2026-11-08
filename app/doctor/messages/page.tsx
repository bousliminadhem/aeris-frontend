import { Suspense } from "react";
import { PortalShell } from "@/components/portal-shell";
import { CareThreads } from "@/components/care-threads";

export const metadata = { title: "Messages · Aeris" };

export default function MessagesPage() {
  return <PortalShell portal="doctor">
    <div className="page-heading"><div><span className="page-eyebrow">Secure messaging</span><h1>Messages</h1><p>Conversations with your assigned patients. Shared items arrive frozen, with their provenance.</p></div></div>
    <Suspense fallback={<div className="threads-layout" aria-busy><span className="skeleton"/></div>}><CareThreads role="doctor"/></Suspense>
  </PortalShell>;
}
