"use client";

import { motion, useReducedMotion, type Variants } from "motion/react";
import type { ReactNode } from "react";

const container: Variants = { hidden: {}, shown: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 14, scale: 0.985 },
  shown: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } },
};

/** Children rise in one after another on first view. Static under reduced motion. */
export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  return <motion.div className={className} variants={container} initial={reduced ? false : "hidden"} whileInView="shown" viewport={{ once: true, amount: 0.15 }}>{children}</motion.div>;
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return <motion.div className={className} variants={item}>{children}</motion.div>;
}
