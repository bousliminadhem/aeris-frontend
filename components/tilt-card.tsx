"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import type { MouseEvent, ReactNode } from "react";

/** Perspective tilt on pointer move. Disabled under reduced motion. */
export function TiltCard({ children, className, max = 5 }: { children: ReactNode; className?: string; max?: number }) {
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateX = useSpring(useTransform(y, [-0.5, 0.5], [max, -max]), { stiffness: 170, damping: 20 });
  const rotateY = useSpring(useTransform(x, [-0.5, 0.5], [-max, max]), { stiffness: 170, damping: 20 });

  function onMove(event: MouseEvent<HTMLDivElement>) {
    if (reduced) return;
    const rect = event.currentTarget.getBoundingClientRect();
    x.set((event.clientX - rect.left) / rect.width - 0.5);
    y.set((event.clientY - rect.top) / rect.height - 0.5);
  }
  function reset() {
    x.set(0);
    y.set(0);
  }

  return <motion.div
    className={className}
    onMouseMove={onMove}
    onMouseLeave={reset}
    style={{ rotateX, rotateY, transformPerspective: 950 }}
    whileHover={reduced ? undefined : { y: -7 }}
    transition={{ y: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } }}
  >{children}</motion.div>;
}
