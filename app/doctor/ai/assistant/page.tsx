"use client";

import Link from "next/link";
import { AiLoaderCanvas } from "@/components/ai-loader";
import { ArrowLeft, BookOpen, CircleAlert, LockKeyhole, Sparkles } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { AssistantChat } from "@/components/assistant-chat";
import { askDoctor } from "@/lib/grounded-api";

const starters = [
  "Which of my encounters needs review most and why?",
  "Summarise the latest vitals activity across my encounters",
  "What rule-based signals fired recently?",
  "What data gaps should I close before deciding?",
];

export default function DoctorAssistant() {
  return <PortalShell portal="doctor">
    <div className="model-back"><Link href="/doctor"><ArrowLeft size={15} /> Triage dashboard</Link><span>Clinical assistant · live</span></div>
    <div className="page-heading"><div><span className="page-eyebrow">Evidence grounded assistance</span><h1>Ask across your encounters</h1><p>The assistant reads only your assigned encounters and cites every source it uses.</p></div><span className="demo-pill"><span /> Grounded</span><div className="model-orb mind-orb" title="Drag to turn"><AiLoaderCanvas kind="mind"/></div></div>
    <div className="assistant-layout">
      <div className="assistant-conversation">
        <div className="assistant-conversation-head"><Sparkles size={20} /><div><strong>Clinical assistant</strong><span>Grounded · cites records · decision support</span></div></div>
        <AssistantChat
          post={message => askDoctor(message)}
          starters={starters}
          scopeNote="Assigned encounters only · context assembled server-side · every answer persists with its citations for audit"
          composeLabel="Ask about your assigned encounters…"
          firstMessage="I'm your grounded triage assistant (prototype). I read only your assigned encounters, cite the exact record I used, and I don't diagnose. Try a starter below."
        />
      </div>
      <aside className="assistant-context">
        <div className="model-panel"><span className="page-eyebrow">Scope</span><h2>Assigned encounters only</h2>
          <p>The context packet is assembled by the API from records assigned to you. Unassigned or cross-organization prompts are impossible — no tool exists to reach them.</p>
          <div className="assistant-source"><LockKeyhole size={17} /><span>Authorization enforced server-side, not by prompt</span></div>
        </div>
        <div className="model-panel"><span className="page-eyebrow">How to ask</span><h2>Grounded patterns</h2>
          <p>Ask about trends ("SpO2 activity this morning"), states ("what still needs review"), or gaps ("what's missing for #4"). Every factual claim carries an (S#) citation chip — click it to see the source label.</p>
          <div className="assistant-source"><BookOpen size={17} /><span>Study guideline lookup lands with the licensed corpus</span></div>
        </div>
        <div className="model-safety"><CircleAlert size={18} /><p>Prototype assistant: outputs are decision support, experimental, and never a diagnosis. Your clinical judgment is the final authority.</p></div>
      </aside>
    </div>
  </PortalShell>;
}
