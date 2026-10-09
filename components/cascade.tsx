"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Scroll-triggered stagger container. Child items must be CascadeItem. */
export function Cascade({ children, className, gap = 0.08 }: { children: ReactNode; className?: string; gap?: number }) {
  const reduced = useReducedMotion();
  return <motion.div
    className={className}
    initial={reduced ? false : "hidden"}
    whileInView="show"
    viewport={{ once: true, amount: 0.12 }}
    variants={reduced ? undefined : { hidden: {}, show: { transition: { staggerChildren: gap, delayChildren: 0.05 } } }}
  >{children}</motion.div>;
}

export function CascadeItem({ children, className, rise = 16 }: { children: ReactNode; className?: string; rise?: number }) {
  const reduced = useReducedMotion();
  return <motion.div
    className={className}
    variants={reduced ? undefined : {
      hidden: { opacity: 0, y: rise },
      show: { opacity: 1, y: 0, transition: { duration: 0.65, ease: EASE } },
    }}
  >{children}</motion.div>;
}
