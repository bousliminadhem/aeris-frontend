"use client";
import Link from "next/link";
import { AiLoaderCanvas } from "@/components/ai-loader";
import { useRouter } from "next/navigation";
import { ArrowLeft, Heart, LockKeyhole, Phone, Sparkles } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { AssistantChat } from "@/components/assistant-chat";
import { askPatient } from "@/lib/grounded-api";

const starters = [
  "What did my care team share with me?",
  "Explain my visit summary in simpler words",
  "What does my next appointment mean?",
  "What questions could I prepare for my doctor?",
];

export default function PatientAssistant() {
  const router = useRouter();
  return <PortalShell portal="patient">
    <div className="model-back"><Link href="/patient"><ArrowLeft size={15} /> My overview</Link><span>Your assistant · grounded</span></div>
    <div className="page-heading"><div><span className="page-eyebrow">Explaining released information</span><h1>Ask with confidence</h1><p>I answer only from what your care team has shared with you, in simple words, with sources. Not sure about an answer? Send it to your doctor to explain.</p></div><span className="demo-pill"><span /> Grounded</span><div className="model-orb mind-orb" title="Drag to turn"><AiLoaderCanvas kind="mind"/></div></div>
    <div className="assistant-layout">
      <div className="assistant-conversation">
        <div className="assistant-conversation-head"><Sparkles size={20} /><div><strong>Results assistant</strong><span>Grounded · plain language · cites records</span></div></div>
        <AssistantChat
          post={message => askPatient(message)}
          onShare={id => router.push(`/patient/messages?share=ASSISTANT_ANSWER&ref=${id}`)}
          starters={starters}
          scopeNote="Your released records only · no diagnosis or medication advice · urgent symptoms always go to your care team"
          composeLabel="Ask about a shared result…"
          firstMessage="Hi, I'm your results assistant (prototype). I explain your own released results in simple words, define any term, and help you prepare questions. I don't diagnose or advise on medication — your care team does. What would you like to understand?"
        />
      </div>
      <aside className="assistant-context">
        <div className="model-panel"><span className="page-eyebrow">What I may use</span><h2>Released content only</h2>
          <p>Your shared summaries, confirmed shared diagnoses, your own background entries and appointment states. Nothing else exists within my reach — there is no tool that can address another patient or an unreleased record.</p>
          <div className="assistant-source"><Heart size={17} /><span>Shared by your care team with a timestamp</span></div>
        </div>
        <div className="model-panel"><span className="page-eyebrow">Hard limits</span><h2>Where I stop</h2>
          <p>No diagnosis, no medication advice, no doses, no interpretations beyond the released text. When something needs clinical judgement, I say so — and point you to your care team.</p>
          <div className="assistant-source"><Phone size={17} /><span>For anything urgent: call your care team directly — don't wait for chat</span></div>
        </div>
        <div className="model-safety"><LockKeyhole size={17} /><p>Prototype assistant — experimental and educational. Your care team makes every medical decision.</p></div>
      </aside>
    </div>
  </PortalShell>;
}
