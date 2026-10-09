import Link from "next/link";
import { ArrowRight, ArrowUpRight, AudioLines, Check, ChevronDown, CircleDot, FileText, HeartPulse, LockKeyhole, ScanLine, ShieldCheck, Sparkles, Stethoscope, UserRound } from "lucide-react";
import { LandingNav } from "@/components/landing-nav";
import { Brand } from "@/components/brand";
import { Reveal } from "@/components/reveal";
import { HeroPlane } from "@/components/hero-plane";
import { AmbientVideo } from "@/components/ambient-video";
import { TiltCard } from "@/components/tilt-card";
import { Cascade, CascadeItem } from "@/components/cascade";
import { AssistantLoop } from "@/components/assistant-loop";

const signals = [
  { index: "01", icon: ScanLine, title: "Imaging", text: "A closer look at chest imaging, with findings connected to their source." },
  { index: "02", icon: FileText, title: "Clinical notes", text: "Language understanding that keeps the original note and cited guidance in view." },
  { index: "03", icon: AudioLines, title: "Lung sounds", text: "Respiratory audio patterns and transcripts, ready for human review." },
  { index: "04", icon: HeartPulse, title: "Vital signs", text: "Changes over time brought into focus, rather than reduced to a snapshot." },
];

export default function HomePage() {
  return <main className="landing-page">
    <LandingNav />
    <section className="hero" aria-labelledby="hero-title">
      <video className="hero-video" autoPlay muted loop playsInline preload="metadata" poster="/hero-poster.jpg" aria-hidden="true"><source src="/aeris-abstract-teal-halo-loop.mp4" type="video/mp4" /></video>
      <div className="hero-scrim" />
      <div className="hero-orb hero-orb-one" aria-hidden="true" /><div className="hero-orb hero-orb-two" aria-hidden="true" />
      <HeroPlane>
        <div className="container hero-content">
          <Reveal className="eyebrow hero-eyebrow"><span className="live-pulse" /> THE FUTURE OF RESPIRATORY CLARITY</Reveal>
          <Reveal delay={.1}><h1 id="hero-title">A clearer view of<br /><em>every breath.</em></h1></Reveal>
          <Reveal delay={.18}><p className="hero-lede">Four streams of clinical evidence. One beautifully connected view. More context for clinicians, more understanding for patients.</p></Reveal>
          <Reveal className="hero-actions" delay={.28}><Link className="button button-primary" href="/login">Enter the demo <ArrowUpRight size={19} /></Link><a className="button button-ghost" href="#platform">Explore the platform <ArrowRight size={18} /></a></Reveal>
          <Reveal className="hero-proof" delay={.35}><span className="proof-line" /><span>Designed around evidence. Guided by people.</span></Reveal>
        </div>
      </HeroPlane>
      <div className="hero-index" aria-hidden="true">01 / 05</div>
      <a href="#platform" className="scroll-cue" aria-label="Scroll to explore"><span>SCROLL TO EXPLORE</span><ChevronDown size={16} /></a>
      <div className="hero-edge" />
    </section>

    <section className="intro-section section-pad" id="platform">
      <AmbientVideo src="/videos/intro-clinician-film.mp4" poster="/videos/posters/intro-clinician-film.jpg" className="intro-ambient" />
      <div className="intro-media-scrim" aria-hidden="true" />
      <div className="container intro-grid">
        <Reveal><div className="section-kicker"><span className="kicker-line" /> THE PLATFORM</div><h2>One encounter.<br /><span>Every dimension.</span></h2></Reveal>
        <Reveal delay={.12}><div className="intro-copy"><p>Respiratory decisions draw on images, notes, sounds, and changing vital signs. Aeris brings these signals into a considered, evidence-linked workspace—so the story is easier to see, review, and explain.</p><div className="intro-rule"><span>01</span><span>Connected context</span><ArrowUpRight size={18} /></div><div className="intro-rule"><span>02</span><span>Explainable AI signals</span><ArrowUpRight size={18} /></div><div className="intro-rule"><span>03</span><span>Human decisions first</span><ArrowUpRight size={18} /></div></div></Reveal>
      </div>
    </section>

    <section className="signal-section section-pad" id="intelligence">
      <div className="container">
        <Reveal className="section-heading"><div className="section-kicker"><span className="kicker-line" /> FOUR SIGNALS, ONE PICTURE</div><h2>Intelligence that<br /><span>connects the dots.</span></h2><p>Distinct models, distinct evidence, one coherent view. Every result has a path back to its source.</p></Reveal>
        <Cascade className="signal-grid">
          {signals.map((s, i) => <CascadeItem key={s.title} rise={20}><TiltCard className="signal-card"><div className="signal-card-top"><span>{s.index} / 04</span><s.icon size={25} strokeWidth={1.4} /></div><div className="signal-visual" aria-hidden="true"><span className={`signal-art signal-art-${i}`} /></div><h3>{s.title}</h3><p>{s.text}</p><span className="signal-corner"><ArrowUpRight size={18} /></span></TiltCard></CascadeItem>)}
        </Cascade>
      </div>
    </section>

    <section className="convergence-section section-pad">
      <div className="container convergence-grid">
        <Reveal className="convergence-copy"><div className="section-kicker"><span className="kicker-line" /> THE AERIS VIEW</div><h2>From separate signals<br />to <em>shared understanding.</em></h2><p>An experimental triage view brings the four streams together. Clinicians can trace each signal, see what is missing, and make the final call with context close at hand.</p><Link href="/doctor" className="text-link">Explore the clinician workspace <ArrowUpRight size={18} /></Link></Reveal>
        <Reveal delay={.12} className="convergence-stage"><div className="stage-glow" /><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit orbit-three" /><div className="orbit orbit-four" /><span className="orbit-spin" aria-hidden="true" /><div className="stage-center"><div className="stage-center-inner"><span className="stage-symbol">✳</span><span>AERIS VIEW</span><strong>One connected<br />clinical picture</strong></div></div><span className="stage-label stage-label-one"><ScanLine size={17} /> Imaging</span><span className="stage-label stage-label-two"><FileText size={17} /> Notes</span><span className="stage-label stage-label-three"><AudioLines size={17} /> Audio</span><span className="stage-label stage-label-four"><HeartPulse size={17} /> Vitals</span></Reveal>
      </div>
    </section>

    <section className="people-section section-pad" id="people">
      <div className="container"><Reveal className="section-heading light-heading"><div className="section-kicker"><span className="kicker-line" /> DESIGNED FOR PEOPLE</div><h2>Two perspectives.<br /><span>One standard of care.</span></h2></Reveal>
        <div className="people-grid">
          <Reveal className="people-card doctor-card">
            <AmbientVideo src="/videos/people-doctor-portrait.mp4" poster="/videos/posters/people-doctor-portrait.jpg" className="people-ambient" />
            <div className="people-video-scrim people-scrim-dark" aria-hidden="true" />
            <div className="people-card-top"><span className="people-icon"><Stethoscope size={22} /></span><span>01 / CLINICIANS</span></div>
            <Cascade className="people-card-copy" gap={.1}>
              <CascadeItem rise={10}><h3>Clarity under<br />pressure.</h3></CascadeItem>
              <CascadeItem rise={12}><p>A focused triage queue. Evidence one click away. An assistant that points back to the record and the source—not its own memory.</p></CascadeItem>
              <CascadeItem rise={12}><Link href="/doctor">Enter doctor demo <ArrowUpRight size={18} /></Link></CascadeItem>
            </Cascade>
            <div className="mini-queue" aria-hidden="true"><div><span className="mini-dot" /> Room 03 <small>Review needed</small></div><div><span className="mini-dot dim" /> Room 08 <small>Audio pending</small></div><div><span className="mini-dot dim" /> Room 12 <small>In review</small></div></div>
          </Reveal>
          <Reveal delay={.1} className="people-card patient-card">
            <AmbientVideo src="/videos/people-consultation.mp4" poster="/videos/posters/people-consultation.jpg" className="people-ambient" />
            <div className="people-video-scrim people-scrim-light" aria-hidden="true" />
            <div className="people-card-top"><span className="people-icon"><UserRound size={22} /></span><span>02 / PATIENTS</span></div>
            <Cascade className="people-card-copy" gap={.1}>
              <CascadeItem rise={10}><h3>Understanding<br />with ease.</h3></CascadeItem>
              <CascadeItem rise={12}><p>A calmer place to see what the care team has shared, what happens next, and what questions to ask—without unexplained scores or jargon.</p></CascadeItem>
              <CascadeItem rise={12}><Link href="/patient">Enter patient demo <ArrowUpRight size={18} /></Link></CascadeItem>
            </Cascade>
            <div className="mini-patient" aria-hidden="true"><div className="mini-patient-badge"><Check size={14} /> Shared by your care team</div><strong>Your results, explained clearly.</strong><span>What we looked at · What happens next</span></div>
          </Reveal>
        </div>
      </div>
    </section>

    <section className="assistant-section section-pad">
      <AmbientVideo src="/videos/assistant-notes-scan.mp4" poster="/videos/posters/assistant-notes-scan.jpg" className="assistant-ambient" />
      <div className="assistant-media-scrim" aria-hidden="true" />
      <div className="container assistant-grid">
        <Reveal className="assistant-demo">
          <div className="assistant-window">
            <div className="assistant-window-head"><span className="assistant-glyph"><Sparkles size={16} /></span><div><strong>Aeris Assistant</strong><small>Grounded in the encounter</small></div><span className="assistant-window-dot" /></div>
            <AssistantLoop />
          </div>
        </Reveal>
        <Reveal className="assistant-copy" delay={.12}><div className="section-kicker"><span className="kicker-line" /> GROUNDED ASSISTANCE</div><h2>Answers with<br /><em>an origin.</em></h2><p>Ask naturally. Follow the evidence. Aeris is designed to connect questions to authorized records and curated guidance, then show where each answer came from.</p><div className="assistant-features"><span><Check size={16} /> Role-aware context</span><span><Check size={16} /> Linked citations</span><span><Check size={16} /> Clear limits and handoff</span></div></Reveal>
      </div>
    </section>

    <section className="principles-section section-pad" id="principles"><div className="container"><Reveal className="section-heading"><div className="section-kicker"><span className="kicker-line" /> BUILT ON TRUST</div><h2>Beautifully considered.<br /><span>Deliberately accountable.</span></h2></Reveal>
      <Cascade className="principle-grid">
        <CascadeItem><div className="principle-card"><ShieldCheck size={26} strokeWidth={1.5} /><h3>Clinician in control</h3><p>AI presents evidence and uncertainty. A qualified clinician reviews and decides.</p></div></CascadeItem>
        <CascadeItem><div className="principle-card"><CircleDot size={26} strokeWidth={1.5} /><h3>Evidence in reach</h3><p>Results connect to source records, timestamps, model versions, and limitations.</p></div></CascadeItem>
        <CascadeItem><div className="principle-card"><LockKeyhole size={26} strokeWidth={1.5} /><h3>Thoughtful access</h3><p>Doctor and patient views are designed around distinct permissions and language.</p></div></CascadeItem>
      </Cascade>
      <Reveal className="transparency-note"><span className="note-mark">i</span><p><strong>Transparent by design.</strong> Aeris is a research prototype using synthetic demonstration records. It is not clinically validated, not a diagnostic device, and not for real patient care.</p></Reveal></div>
    </section>

    <section className="final-cta"><div className="final-cta-glow" /><div className="container final-cta-inner"><Reveal><div className="section-kicker"><span className="kicker-line" /> A NEW PERSPECTIVE</div><h2>See the whole story<br /><em>behind every breath.</em></h2><p>Explore the research prototype and the two experiences at its heart.</p><Link className="button button-primary" href="/login">Explore Aeris <ArrowUpRight size={18} /></Link></Reveal></div></section>

    <footer className="landing-footer"><div className="container footer-top"><div><Brand light /><p>More context for care.<br />More clarity for people.</p></div><div className="footer-links"><div><strong>Platform</strong><a href="#platform">Overview</a><a href="#intelligence">AI signals</a><a href="#people">Experiences</a></div><div><strong>Demo</strong><Link href="/doctor">Clinician workspace</Link><Link href="/patient">Patient portal</Link><Link href="/admin">Admin console</Link></div><div><strong>Principles</strong><a href="#principles">Trust & safety</a><Link href="/login">Prototype notice</Link></div></div></div><div className="container footer-bottom"><span>© {new Date().getFullYear()} Aeris. Research prototype.</span><span>Designed for clarity. Built for scrutiny.</span><a href="#hero-title">Back to top ↑</a></div></footer>
  </main>;
}
