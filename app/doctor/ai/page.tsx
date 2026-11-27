import Link from "next/link";
import { ArrowRight, CircleDashed, FileSignature, Layers, MessageCircle, ShieldCheck, Sparkles } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { workstreams } from "@/lib/ai-workstreams";
import { StageHero } from "@/components/stage-hero";

export const metadata = { title: "AI workspace · Aeris" };

const live = [
  { href: "/doctor/ai/assistant", icon: MessageCircle, title: "Clinical assistant", detail: "Ask across your assigned encounters. Every answer cites the record it came from." },
  { href: "/doctor#patients", icon: Sparkles, title: "Pre-review brief", detail: "Open an encounter and generate a one-glance summary of signals and gaps, with sources." },
  { href: "/doctor#patients", icon: FileSignature, title: "Drafts you edit", detail: "Visit explainers and referral, handoff or attendance letters. Nothing is shared until you submit it." },
];

/** Entry point to every AI feature: what runs today and the models still being evaluated. */
export default function AiWorkspace() {
  return <PortalShell portal="doctor">
    <StageHero eyebrow="AI workspace · research prototypes" title="AI models"
      lede="Five signals, one accountable decision. Imaging, lung sounds, cardiac risk and deterioration early warning run today; notes are still being evaluated. Every output carries its version and waits for your review."
      legend={[{ label: "Lung sounds · connected", on: true }, { label: "Cardiac risk · connected", on: true }, { label: "Deterioration · connected", on: true }, { label: "Imaging · connected", on: true }, { label: "Notes · in evaluation", on: false }]}>
      <div className="pulse-actions"><Link className="pulse-primary" href="/doctor/ai/audio">Lung-sound model</Link><Link className="pulse-ghost" href="/doctor/ai/vitals">Cardiac risk model</Link><Link className="pulse-ghost" href="/doctor/ai/deterioration">Deterioration model</Link><Link className="pulse-ghost" href="/doctor/ai/fusion"><Layers size={16}/> Fusion view</Link></div>
    </StageHero>

    <section className="ai-hub-section">
      <div className="ai-hub-head"><span className="ai-hub-badge live"><span/> Live now</span><h2>Language assistant</h2><p>Grounded in the records you can already see. It never diagnoses, and its text always passes through you.</p></div>
      <div className="ai-live-grid">{live.map(({ href, icon: Icon, title, detail }) =>
        <Link key={title} href={href} className="ai-live-card"><Icon size={20}/><strong>{title}</strong><span>{detail}</span><em>Open <ArrowRight size={13}/></em></Link>)}</div>
    </section>

    <section className="ai-hub-section">
      <div className="ai-hub-head"><span className="ai-hub-badge"><CircleDashed size={12}/> Four connected, one in evaluation</span><h2>Clinical models</h2><p>Each workspace shows the source evidence, the result and its explanation, and your decision. No result is shown until a model is connected.</p></div>
      <div className="ai-workstream-grid">{Object.entries(workstreams).map(([key, m]) => {
        const Icon = m.icon;
        return <Link className="ai-workstream-card" href={`/doctor/ai/${key}`} key={key}>
          <div><span className="page-eyebrow">Model {m.number}</span><Icon size={24} strokeWidth={1.4} style={{ color: m.accent, display: "block", margin: "16px 0 2px" }}/><h2>{m.title}</h2><p><b>{m.subtitle}.</b> {m.output}.</p></div>
          <span className="ai-card-foot">{key === "language" ? "Not connected yet · open workspace →" : "Connected · research prototype · open →"}</span></Link>;
      })}</div>
    </section>

    <div className="model-safety"><ShieldCheck size={18}/><p>Model output will always carry its version and run time, needs your review, and never reaches a patient on its own.</p></div>
  </PortalShell>;
}
