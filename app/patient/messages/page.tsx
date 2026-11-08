import { Suspense } from "react";
import { PortalShell } from "@/components/portal-shell";
import { CareThreads } from "@/components/care-threads";

export const metadata = { title: "Messages · Aeris" };

export default function MessagesPage() {
  return <PortalShell portal="patient">
    <div className="page-heading"><div><span className="page-eyebrow">Secure messaging</span><h1>Your care team</h1><p>Questions, explanations and anything you choose to share with your doctor, in one place.</p></div></div>
    <Suspense fallback={<div className="threads-layout" aria-busy><span className="skeleton"/></div>}><CareThreads role="patient"/></Suspense>
  </PortalShell>;
}
