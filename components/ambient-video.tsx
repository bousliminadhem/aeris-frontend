"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

/**
 * Ambient background video layer.
 * Loads only when visible (IntersectionObserver), pauses offscreen,
 * and renders the poster as a static image under reduced motion.
 */
export function AmbientVideo({ src, poster, style, className }: { src: string; poster: string; style?: CSSProperties; className?: string; }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(media.matches);
    const update = () => setReduced(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (reduced) return;
    const node = videoRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setActive(true);
        node.play().catch(() => undefined);
      } else {
        setActive(false);
        node.pause();
      }
    }, { threshold: 0.25, rootMargin: "160px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [reduced, active]);

  if (reduced) {
    return <span className={`ambient-media ${className ?? ""}`} style={style} aria-hidden="true">
      <img src={poster} alt="" />
    </span>;
  }

  return <span className={`ambient-media ${className ?? ""}`} style={style} aria-hidden="true">
    <video ref={videoRef} muted loop playsInline preload="none" poster={poster} data-active={active}>
      {active ? <source src={src} type="video/mp4" /> : null}
    </video>
  </span>;
}
