"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import type { ReactNode } from "react";

/** Scroll parallax plane for the landing hero content. */
export function HeroPlane({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 760], [0, reduced ? 0 : -64]);
  const opacity = useTransform(scrollY, [0, 620], [1, reduced ? 1 : 0.28]);
  return <motion.div className="hero-parallax" style={{ y, opacity }}>{children}</motion.div>;
}
