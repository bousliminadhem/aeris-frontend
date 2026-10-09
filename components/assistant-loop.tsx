"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { ArrowUpRight, CircleDot } from "lucide-react";

const QUESTION = "What changed in Room 03 this morning?";

/**
 * Landing assistant demo: types the question, reveals the grounded answer,
 * pops the citation chips, then restarts. Static under reduced motion.
 */
export function AssistantLoop() {
  const reduced = useReducedMotion();
  const [run, setRun] = useState(0);
  const [typed, setTyped] = useState(reduced ? QUESTION : "");
  const [stage, setStage] = useState<"typing" | "answer" | "chips">(reduced ? "answer" : "typing");

  useEffect(() => {
    if (reduced) return;
    let index = 0;
    setTyped("");
    setStage("typing");
    const timers: number[] = [];
    const typer = window.setInterval(() => {
      index += 1;
      setTyped(QUESTION.slice(0, index));
      if (index >= QUESTION.length) window.clearInterval(typer);
    }, 32);
    timers.push(typer as unknown as number);
    timers.push(window.setTimeout(() => setStage("answer"), 2100));
    timers.push(window.setTimeout(() => setStage("chips"), 3400));
    timers.push(window.setTimeout(() => setRun(current => current + 1), 11500));
    return () => {
      window.clearInterval(typer);
      timers.forEach(timer => window.clearTimeout(timer));
    };
  }, [run, reduced]);

  const chips = [
    { icon: CircleDot, label: "Vitals · 08:00–13:00" },
    { icon: CircleDot, label: "Encounter · Room 03" },
  ];

  return <>
    <div className="chat-question">{typed}<span className="type-caret" style={{ visibility: reduced || stage !== "typing" ? "hidden" : "visible" }} /></div>
    {reduced || stage !== "typing" ? <motion.div className="chat-answer" initial={reduced ? false : { opacity: 0, y: 10 }} animate={reduced ? undefined : { opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
      <span className="answer-avatar">✳</span>
      <p>Oxygen saturation in this demo record moved from <strong>95% to 89%</strong> between 08:00 and 13:00. The latest reading is from 13:00. Review the vitals trend and original observations before acting.</p>
    </motion.div> : null}
    {reduced || stage === "chips" ? <div className="citation-row">{chips.map(({ icon: Icon, label }, position) => <motion.span
      key={label}
      initial={reduced ? false : { opacity: 0, y: 6, scale: 0.94 }}
      animate={reduced ? undefined : { opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.4, delay: reduced ? 0 : position * 0.16, ease: [0.22, 1, 0.36, 1] }}
    ><Icon size={12} /> {label}</motion.span>)}</div> : null}
    <div className="chat-input-fake">Ask a question about this encounter <ArrowUpRight size={16} /></div>
  </>;
}
