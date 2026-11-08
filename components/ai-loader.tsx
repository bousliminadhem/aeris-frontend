"use client";

import { useEffect, useRef, useState } from "react";
import { anatomyPoints, type P } from "./clinic-scene";

/**
 * The waiting state for a running AI module: a small 3D object you can spin with a finger or the mouse,
 * the module's name, the time since it started, and a plain list of what the model does. It never
 * fakes progress: no percentages and no step that pretends to be "current". The list says what
 * happens, the elapsed time says how long it has taken.
 *
 *  - "lungs" / "heart": the anatomy cloud, with a fast scan plane passing through it
 *  - "spectrum": a spectrogram terrain scrolling past, with the 2.5-second window the lung-sound model reads
 *  - "mind": a sphere of linked nodes with signals travelling between them, for the language features
 */
export type LoaderKind = "lungs" | "heart" | "spectrum" | "mind";

type V = { x: number; y: number; z: number };
function rand(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

function mindGraph() {
  const n = 120, nodes: V[] = [], links: [number, number][] = [], near: number[][] = [];
  for (let i = 0; i < n; i++) { // Fibonacci sphere: evenly spread nodes
    const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5));
    nodes.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r }); near.push([]);
  }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y, nodes[i].z - nodes[j].z);
    if (d < 0.36) { links.push([i, j]); near[i].push(j); near[j].push(i); }
  }
  const r = rand(11), core: V[] = [];
  for (let i = 0; i < 90; i++) { const u = r() * 2 - 1, t = r() * Math.PI * 2, rr = Math.cbrt(r()) * 0.34, s = Math.sqrt(1 - u * u); core.push({ x: Math.cos(t) * s * rr, y: u * rr, z: Math.sin(t) * s * rr }); }
  return { nodes, links, near, core };
}

const COL = { ink: [24, 98, 90], soft: [36, 122, 112], glow: [16, 150, 128], warm: [196, 116, 58] };
const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`;

export function AiLoaderCanvas({ kind, className = "" }: { kind: LoaderKind; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current, ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const anatomy: P[] = kind === "lungs" || kind === "heart" ? anatomyPoints(kind) : [];
    const mind = kind === "mind" ? mindGraph() : null;
    const pulses = mind ? Array.from({ length: 16 }, (_, i) => ({ a: (i * 7) % mind.nodes.length, b: mind.near[(i * 7) % mind.nodes.length][0] ?? 0, p: (i / 16) })) : [];
    let w = 0, h = 0, raf = 0, visible = true;
    // Drag to spin, with a little inertia; otherwise it turns slowly on its own.
    const rest = kind === "spectrum" ? 0.62 : -0.18; // look down onto the terrain, level at the others
    let yaw = kind === "spectrum" ? 0.3 : 0, pitch = rest, vy = 0, vp = 0, dragging = false, lx = 0, ly = 0;
    const t0 = performance.now(); let last = t0;
    const resize = () => { const dpr = Math.min(window.devicePixelRatio || 1, 2), b = el.getBoundingClientRect(); w = b.width; h = b.height; el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !reduced) loop(); }); io.observe(el);
    const down = (e: PointerEvent) => { dragging = true; lx = e.clientX; ly = e.clientY; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (!dragging) return; vy = (e.clientX - lx) * 0.012; vp = (e.clientY - ly) * 0.008; yaw += vy; pitch = Math.max(-1, Math.min(1, pitch + vp)); lx = e.clientX; ly = e.clientY; if (reduced) draw(performance.now()); };
    const up = () => { dragging = false; };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);

    const draw = (now: number) => {
      const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!dragging) { if (kind === "mind") yaw += vy + dt * 0.45; else { yaw += vy; const home = (kind === "spectrum" ? 0.3 : 0) + Math.sin(t * 0.4) * 0.55; yaw += (home - yaw) * 0.025; } vy *= 0.94; pitch += (rest - pitch) * 0.02; }
      ctx.clearRect(0, 0, w, h);
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const size = Math.min(w, h) * (kind === "spectrum" ? 0.37 : 0.4), ox = w / 2, oy = h / 2;
      const proj = (x: number, y: number, z: number) => { const rx = x * cy + z * sy, rz = -x * sy + z * cy, ry = y * cp - rz * sp, rz2 = y * sp + rz * cp, pe = 2.8 / (2.8 + rz2); return { x: ox + rx * size * pe, y: oy - ry * size * pe, d: Math.max(0, Math.min(1, (1 - rz2) / 2)), pe }; };

      if (anatomy.length) {
        const scan = 1 - ((t / 2.2) % 1) * 2.1;
        for (const p of anatomy) {
          const q = proj(p.x, p.y, p.z), near = Math.exp(-((p.y - scan) ** 2) / 0.003);
          const c = near > 0.25 ? COL.glow : p.k === 2 ? COL.warm : p.k === 1 ? COL.ink : COL.soft;
          const r = (1.1 + near * 1.2) * q.pe;
          ctx.fillStyle = rgba(c, 0.18 + q.d * 0.5 + near * 0.55); ctx.fillRect(q.x - r / 2, q.y - r / 2, r, r);
        }
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, q = proj(Math.cos(a) * 0.85, scan, Math.sin(a) * 0.42); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }
        ctx.strokeStyle = rgba(COL.glow, scan > -0.75 && scan < 0.98 ? 0.35 : 0); ctx.lineWidth = 1; ctx.stroke();
      }

      if (kind === "spectrum") {
        // Time runs along x (scrolling), frequency along z, energy is height. Two bands of steady
        // energy and drifting bursts read as a spectrogram, not as a claim about this recording.
        const T = 34, F = 18, shift = t * 0.9;
        for (let i = 0; i < T; i++) for (let j = 0; j < F; j++) {
          const tt = i / (T - 1), ff = j / (F - 1), time = tt * 6 + shift;
          const e = 0.25 * Math.exp(-((ff - 0.25) ** 2) / 0.01) * (0.6 + 0.4 * Math.sin(time * 1.7))
            + 0.32 * Math.exp(-((ff - 0.62) ** 2) / 0.004) * Math.max(0, Math.sin(time * 0.9))
            + 0.08 * Math.sin(time * 3.1 + ff * 9) * Math.sin(ff * 4);
          const q = proj(-0.95 + tt * 1.9, -0.18 + e * 1.0, -0.6 + ff * 1.2);
          const r = 1.9 * q.pe;
          ctx.fillStyle = rgba(e > 0.18 ? COL.glow : COL.soft, 0.2 + q.d * 0.45 + e * 1.2); ctx.fillRect(q.x - r / 2, q.y - r / 2, r, r);
        }
        // The window the model reads, sliding across: 2.5 s of a 6 s view.
        const win = ((t / 3) % 1) * (1.9 - 0.79) - 0.95, corners = [[0, 0], [0.79, 0], [0.79, 1.2], [0, 1.2]];
        ctx.beginPath();
        corners.forEach(([dx, dz], i) => { const q = proj(win + dx, -0.18, -0.6 + dz); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
        ctx.closePath(); ctx.fillStyle = rgba(COL.glow, 0.07); ctx.fill(); ctx.strokeStyle = rgba(COL.glow, 0.5); ctx.lineWidth = 1; ctx.stroke();
      }

      if (mind) {
        const np = mind.nodes.map(n => proj(n.x, n.y, n.z));
        ctx.lineWidth = 0.7;
        for (const [a, b] of mind.links) { ctx.strokeStyle = rgba(COL.soft, 0.05 + (np[a].d + np[b].d) * 0.07); ctx.beginPath(); ctx.moveTo(np[a].x, np[a].y); ctx.lineTo(np[b].x, np[b].y); ctx.stroke(); }
        for (const c of mind.core) { const breathe = 1 + 0.12 * Math.sin(t * 2.2); const q = proj(c.x * breathe, c.y * breathe, c.z * breathe); ctx.fillStyle = rgba(COL.glow, 0.25 + q.d * 0.45); ctx.fillRect(q.x - 0.9, q.y - 0.9, 1.8, 1.8); }
        np.forEach(q => { ctx.fillStyle = rgba(COL.ink, 0.25 + q.d * 0.6); ctx.beginPath(); ctx.arc(q.x, q.y, 1.3 * q.pe, 0, Math.PI * 2); ctx.fill(); });
        // Signals hop from node to node along the links.
        for (const s of pulses) {
          s.p += dt * 1.6;
          if (s.p >= 1) { s.a = s.b; const opts = mind.near[s.a]; s.b = opts[Math.floor(Math.random() * opts.length)] ?? s.a; s.p = 0; }
          const A = mind.nodes[s.a], B = mind.nodes[s.b];
          const q = proj(A.x + (B.x - A.x) * s.p, A.y + (B.y - A.y) * s.p, A.z + (B.z - A.z) * s.p);
          ctx.fillStyle = rgba(COL.glow, 0.55 + q.d * 0.45); ctx.beginPath(); ctx.arc(q.x, q.y, 2.1 * q.pe, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = rgba(COL.glow, 0.18); ctx.beginPath(); ctx.arc(q.x, q.y, 5 * q.pe, 0, Math.PI * 2); ctx.stroke();
        }
      }
    };
    const loop = () => { cancelAnimationFrame(raf); const tick = (now: number) => { if (!visible) return; draw(now); raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); };
    if (reduced) draw(t0 + 1800); else loop();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  }, [kind]);
  return <canvas ref={ref} className={`ai-loader-canvas ${className}`} aria-hidden="true" title="Drag to turn" />;
}

function useElapsed(since?: string | null) {
  const [mounted] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  const start = since ? Date.parse(since.endsWith("Z") || /[+-]\d\d:?\d\d$/.test(since) ? since : `${since}Z`) : mounted;
  const s = Math.max(0, Math.round((now - (Number.isFinite(start) ? start : mounted)) / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

export function AiLoader({ kind, model, title, detail, steps, since, compact = false }: {
  kind: LoaderKind; model: string; title: string; detail?: React.ReactNode; steps?: string[]; since?: string | null; compact?: boolean;
}) {
  const elapsed = useElapsed(since);
  return <div className={`ai-loader${compact ? " is-compact" : ""}`} role="status" aria-live="polite">
    <div className="ai-loader-stage"><AiLoaderCanvas kind={kind} /></div>
    <div className="ai-loader-copy">
      <span className="ai-loader-model"><span className="ai-loader-dot" />{model}<em>{elapsed}</em></span>
      <strong>{title}</strong>
      {detail && <p>{detail}</p>}
      {steps && steps.length > 0 && <ol className="ai-loader-steps" aria-label="What the model does">{steps.map(s => <li key={s}>{s}</li>)}</ol>}
      <span className="ai-loader-bar" aria-hidden="true" />
    </div>
  </div>;
}
