"use client";

import { useEffect, useRef } from "react";

/**
 * A slowly breathing 3D particle sphere drawn on a 2D canvas (no WebGL, no
 * dependency). Points sit on a Fibonacci sphere, rotate in 3D, and are
 * projected with perspective; the radius follows a calm 6-breaths-per-minute
 * rhythm. Renders one still frame under reduced motion and pauses off-screen.
 */
export function BreathingOrb({ className = "", points = 420 }: { className?: string; points?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const sphere = Array.from({ length: points }, (_, i) => {
      const y = 1 - (i / (points - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      return { x: Math.cos(golden * i) * r, y, z: Math.sin(golden * i) * r };
    });
    let frame = 0;
    let visible = true;
    let width = 0, height = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = el!.clientWidth; height = el!.clientHeight;
      el!.width = width * dpr; el!.height = height * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(time: number) {
      const t = time / 1000;
      const breath = 0.5 - 0.5 * Math.cos((t / 10) * Math.PI * 2); // 10 s per breath
      const radius = Math.min(width, height) * (0.34 + breath * 0.05);
      const [ay, ax] = [t * 0.16, 0.42 + Math.sin(t * 0.11) * 0.12];
      const [cy, sy, cx, sx] = [Math.cos(ay), Math.sin(ay), Math.cos(ax), Math.sin(ax)];
      ctx!.clearRect(0, 0, width, height);
      const glow = ctx!.createRadialGradient(width / 2, height / 2, radius * 0.1, width / 2, height / 2, radius * 1.5);
      glow.addColorStop(0, `rgba(120, 214, 196, ${0.16 + breath * 0.1})`);
      glow.addColorStop(1, "rgba(120, 214, 196, 0)");
      ctx!.fillStyle = glow;
      ctx!.fillRect(0, 0, width, height);
      for (const p of sphere) {
        const x1 = p.x * cy - p.z * sy, z1 = p.x * sy + p.z * cy;
        const y2 = p.y * cx - z1 * sx, z2 = p.y * sx + z1 * cx;
        const depth = (z2 + 1) / 2; // 0 back … 1 front
        const scale = 1.6 / (2.6 - z2);
        ctx!.globalAlpha = 0.18 + depth * 0.72;
        ctx!.fillStyle = depth > 0.55 ? "#2f8f84" : "#7cc7bb";
        ctx!.beginPath();
        ctx!.arc(width / 2 + x1 * radius * scale, height / 2 + y2 * radius * scale, 0.6 + depth * 1.5, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;
      if (!reduced && visible) frame = requestAnimationFrame(draw);
    }

    resize();
    const observer = new ResizeObserver(() => { resize(); if (reduced) draw(0); });
    observer.observe(el);
    const io = new IntersectionObserver(([entry]) => {
      const was = visible;
      visible = entry.isIntersecting;
      if (visible && !was && !reduced) frame = requestAnimationFrame(draw);
    });
    io.observe(el);
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); io.disconnect(); };
  }, [points]);

  return <canvas ref={canvas} className={`breathing-orb ${className}`} aria-hidden="true"/>;
}
