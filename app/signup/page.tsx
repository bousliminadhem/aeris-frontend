"use client";

import Link from "next/link";
import { ArrowRight, BriefcaseMedical, HeartPulse, Info } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";

/** Step 01 — role selection as its own full-screen page. */
export default function SignupPage() {
  return <AuthShell
    eyebrow="CREATE YOUR ACCOUNT"
    headline={<>Tell us who<br /><em>you are.</em></>}
    sub="The workspace adapts to your role from the very first screen. Clinician and nurse accounts are provisioned securely by an administrator."
    trust="No real patient information in this prototype">
    <div className="role-pick-full">
      <span className="panel-eyebrow panel-eyebrow-light">STEP 01 · ROLE</span>
      <h2>How will you use Aeris?</h2>
      <div className="role-pick">
        <Link href="/signup/patient" className="role-card role-card-patient">
          <span className="role-card-icon"><HeartPulse size={26} strokeWidth={1.6} /></span>
          <span className="role-card-title">I'm a patient</span>
          <span className="role-card-copy">Book visits, track vitals, keep every record and release from one calm workspace.</span>
          <span className="role-card-cta">Create account <ArrowRight size={15} /></span>
        </Link>
        <div className="role-card role-card-clinician role-card-static">
          <span className="role-card-icon"><BriefcaseMedical size={26} strokeWidth={1.6} /></span>
          <span className="role-card-title">I'm a clinician</span>
          <span className="role-card-copy">Doctor and nurse accounts are provisioned by your institution's administrator to keep access audited and safe.</span>
          <Link prefetch={false} className="role-card-cta" href="/login">Already have credentials? Sign in <ArrowRight size={15} /></Link>
        </div>
      </div>
      <p className="auth-hint auth-hint-clear" style={{ color: "#9fc0b6" }}><Info size={14} /> Administrator and nurse access stay out of public sign-up by design.</p>
    </div>
  </AuthShell>;
}
