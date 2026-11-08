"use client";

import { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Brand } from "@/components/brand";
import { ClinicScene } from "@/components/clinic-scene";

/** Full-viewport dedicated auth page: deep-teal scene, drifting orbs and the live 3D clinic behind the glass form. */
export function AuthShell({ eyebrow, headline, sub, trust, backHref = "/", backLabel = "Back to website", children }:
  { eyebrow: string; headline: ReactNode; sub: string; trust: string; backHref?: string; backLabel?: string; children: ReactNode }) {
  return <main className="auth-page">
    <div className="auth-scene" aria-hidden="true">
      <span className="auth-orb auth-orb-a" />
      <span className="auth-orb auth-orb-b" />
      <span className="auth-ring auth-ring-a" />
      <span className="auth-ring auth-ring-b" />
    </div>
    <header className="auth-header">
      <Brand light />
      <Link href={backHref} className="auth-back-link">{backLabel} <ArrowUpRight size={15} /></Link>
    </header>
    <div className="auth-stage">
      <div className="auth-stage-copy">
        <div className="auth-visual" aria-hidden="true"><ClinicScene className="auth-3d" focus="all" signals tone="dark" /></div>
        <div className="section-kicker auth-kicker"><span className="kicker-line" /> {eyebrow}</div>
        <h1>{headline}</h1>
        <p>{sub}</p>
        <div className="role-trust">{trust}</div>
      </div>
      <div className="auth-stage-panel">{children}</div>
    </div>
  </main>;
}
