"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { Brand } from "@/components/brand";
import { ProfileSetup } from "@/components/profile-setup";

/** Post-signup setup wizard. Skip-and-return philosophy: skippable at any point. */
export default function OnboardingPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [name, setName] = useState("");
  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(me => {
      if (!me) { router.replace("/login"); return; }
      if (me.role === "ADMIN") { router.replace("/admin"); return; }
      setRole(me.role); setName(me.display_name); setReady(true);
    }).catch(() => router.replace("/login"));
  }, [router]);
  return <main className="onboarding-page auth-scene-host">
    <div className="auth-scene" aria-hidden="true"><span className="auth-orb auth-orb-a" /><span className="auth-spark auth-spark-b">✳</span></div>
    <header className="onboarding-header container"><Brand light /><Link href="/" className="onboarding-exit">Back to website <ArrowRight size={15} /></Link></header>
    <div className="container onboarding-body">
      <div className="onboarding-hero">
        <div className="section-kicker"><span className="kicker-line" /> PROFILE SETUP</div>
        <h1>Welcome, {name.split(" ")[0] || "colleague"}.<br /><span>Let's finish your profile.</span></h1>
        <p>Picture, contact details and a few essentials — then you're ready. You can skip anything and come back later; we'll keep a gentle reminder until it's done.</p>
      </div>
      {ready && role && <ProfileSetup standalone />}
      {ready && role && <div className="onboarding-next">
        <span><Check size={15} /> Workspace ready whenever you are</span>
        <Link href={`/${role}`} className="button button-primary">Open my workspace <ArrowRight size={16} /></Link>
      </div>}
    </div>
  </main>;
}
