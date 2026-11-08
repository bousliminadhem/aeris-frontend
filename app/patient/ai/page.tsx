import Link from "next/link";
import { ArrowRight, AudioLines, CircleDashed, HeartPulse, MessageCircle, ScanLine, ShieldCheck, Sparkles, Stethoscope } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { StageHero } from "@/components/stage-hero";

export const metadata = { title: "AI in my care · Aeris" };

const today = [
  { href: "/patient/assistant", icon: MessageCircle, title: "My assistant", detail: "Ask about what your care team shared. Answers come only from your own records, with sources.", tag: "AI" },
  { href: "/patient/records", icon: Sparkles, title: "Explain in simpler words", detail: "On any visit summary, ask the assistant to put it in everyday language.", tag: "AI" },
  { href: "/patient/checker", icon: Stethoscope, title: "Symptom guide", detail: "Fixed, transparent rules, not AI. It tells you how soon to seek care and can be sent to your doctor.", tag: "Rules" },
];

const coming = [
  { icon: ScanLine, title: "Chest imaging", detail: "Helps your doctor read a chest X-ray." },
  { icon: AudioLines, title: "Lung sounds", detail: "Helps your doctor listen to breathing recordings." },
  { icon: HeartPulse, title: "Vitals trends", detail: "Helps your doctor spot when readings change." },
];

/** Plain-language view of where AI is used in the patient's care, and where it is not. */
export default function PatientAi() {
  return <PortalShell portal="patient">
    <StageHero tone="light" signals={false} eyebrow="AI in my care" title="Where AI helps you"
      lede="What you can use today, what your care team uses behind the scenes, and the rules that keep you safe. A clinician reviews everything before it reaches you." />

    <section className="ai-hub-section">
      <div className="ai-hub-head"><span className="ai-hub-badge live"><span/> Available today</span><h2>Tools you can use</h2></div>
      <div className="ai-live-grid">{today.map(({ href, icon: Icon, title, detail, tag }) =>
        <Link key={title} href={href} className="ai-live-card"><Icon size={20}/><strong>{title} <small className={tag === "AI" ? "ai-tag" : "ai-tag rules"}>{tag}</small></strong><span>{detail}</span><em>Open <ArrowRight size={13}/></em></Link>)}</div>
    </section>

    <section className="ai-hub-section">
      <div className="ai-hub-head"><span className="ai-hub-badge"><CircleDashed size={12}/> Coming, for your doctor</span><h2>Tools your care team will use</h2>
        <p>These models are still being tested. When they arrive, your doctor reviews every result first. You only see what your doctor explains and shares with you.</p></div>
      <div className="ai-live-grid">{coming.map(({ icon: Icon, title, detail }) =>
        <div key={title} className="ai-live-card muted"><Icon size={20}/><strong>{title}</strong><span>{detail}</span><em>In testing</em></div>)}</div>
    </section>

    <div className="model-safety"><ShieldCheck size={18}/><p>AI never diagnoses you or changes your medicines. Your clinician makes every decision, and you can always message them.</p></div>
  </PortalShell>;
}
