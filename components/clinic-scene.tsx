"use client";

import { useEffect, useRef } from "react";

/**
 * A holographic 3D anatomy scene drawn on a 2D canvas, with no WebGL and no dependency.
 * Point clouds for the lungs (with a bronchial tree) and the heart are built once,
 * rotated in 3D and projected with perspective. The lungs breathe at a calm 12 breaths
 * a minute, the heart beats, a scan plane sweeps top to bottom, and the AI signals orbit
 * on a tilted ring. It follows the pointer a little, pauses off-screen, and draws a single
 * still frame when the visitor prefers reduced motion.
 */
export type P = { x: number; y: number; z: number; k: 0 | 1 | 2 };
export type SceneFocus = "all" | "lungs" | "heart";

function rand(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

/** The anatomy point cloud (lungs with a bronchial tree, the heart, or both), in model space around the origin. */
export function anatomyPoints(focus: SceneFocus): P[] {
  const r = rand(7);
  const pts: P[] = [];
  if (focus !== "heart") {
    // Two lungs: tapered shells, flattened on the side that faces the heart.
    for (const s of [-1, 1]) {
      const cx = s * 0.37, n = 700;
      for (let i = 0; i < n; i++) {
        // Height u from the diaphragm (0) to the apex (1): widest low down, rounded to a narrow apex.
        const u = Math.pow(r(), 0.85), t = r() * Math.PI * 2;
        const f = u < 0.3 ? 0.86 + 0.14 * Math.sin(u / 0.3 * Math.PI / 2) : Math.pow(Math.cos((u - 0.3) / 0.7 * Math.PI / 2), 0.55);
        let x = Math.cos(t) * 0.3 * f;
        if (x * s < 0) x *= s < 0 ? 0.42 : 0.6; // medial side, deeper notch on the left for the heart
        // The base is a dome over the diaphragm, higher in the middle than at the edges.
        const dome = u < 0.06 ? 0.1 * (1 - Math.abs(Math.cos(t))) : 0;
        pts.push({ x: cx + x + s * 0.02 * (1 - u), y: -0.6 + 1.18 * u + dome, z: Math.sin(t) * 0.24 * f, k: 0 });
      }
    }
    // Bronchial tree: trachea, two main bronchi, then three generations of branches.
    const branch = (x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, depth: number) => {
      const steps = Math.max(4, Math.round(len * 46));
      for (let i = 0; i < steps; i++) { const a = i / steps; pts.push({ x: x + dx * len * a, y: y + dy * len * a, z: z + dz * len * a, k: 1 }); }
      if (depth === 0) return;
      const ex = x + dx * len, ey = y + dy * len, ez = z + dz * len;
      for (const side of [-1, 1]) {
        const ang = 0.5 * side + (r() - 0.5) * 0.3;
        const ndx = dx * Math.cos(ang) - dy * Math.sin(ang), ndy = dx * Math.sin(ang) + dy * Math.cos(ang);
        branch(ex, ey, ez, ndx, ndy, dz + (r() - 0.5) * 0.4, len * 0.62, depth - 1);
      }
    };
    branch(0, 0.92, 0, 0, -1, 0, 0.42, 0);
    branch(0, 0.5, 0, -0.62, -0.78, 0, 0.26, 3);
    branch(0, 0.5, 0, 0.62, -0.78, 0, 0.26, 3);
  }
  if (focus !== "lungs") {
    // Heart: rejection-sampled near the surface of (x²+9/4y²+z²−1)³ − x²z³ − 9/80·y²z³ = 0.
    const scale = focus === "heart" ? 0.62 : 0.2, ox = focus === "heart" ? 0 : -0.1, oy = focus === "heart" ? 0 : -0.12;
    let got = 0, guard = 0;
    const want = focus === "heart" ? 1300 : 380;
    while (got < want && guard++ < 400000) {
      const x = (r() - 0.5) * 3, y = (r() - 0.5) * 2.2, z = (r() - 0.5) * 3;
      const a = x * x + 2.25 * y * y + z * z - 1;
      const v = a * a * a - x * x * z * z * z - 0.1125 * y * y * z * z * z;
      if (Math.abs(v) < 0.02) { pts.push({ x: ox + x * scale, y: oy + z * scale, z: y * scale, k: 2 }); got++; }
    }
  }
  return pts;
}

const SIGNALS = ["Imaging", "Notes", "Lung sounds", "Vitals"];

export function ClinicScene({ className = "", focus = "all", signals = true, tone = "dark" }: { className?: string; focus?: SceneFocus; signals?: boolean; tone?: "dark" | "light" }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current, ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const pts = anatomyPoints(focus);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dark = tone === "dark";
    const col = dark ? { lung: [143, 227, 210], tree: [196, 244, 233], heart: [236, 178, 128], scan: [190, 255, 240], ring: "rgba(160,232,218,", text: "rgba(214,244,236,.82)" }
      : { lung: [36, 122, 112], tree: [20, 86, 80], heart: [196, 116, 58], scan: [16, 120, 104], ring: "rgba(36,122,112,", text: "rgba(27,73,70,.8)" };
    let w = 0, h = 0, dpr = 1, raf = 0, visible = true, tx = 0, ty = 0, px = 0, py = 0;
    const t0 = performance.now();
    const resize = () => { dpr = Math.min(window.devicePixelRatio || 1, 2); const b = el.getBoundingClientRect(); w = b.width; h = b.height; el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !reduced) loop(); }, { threshold: 0 }); io.observe(el);
    const onMove = (e: PointerEvent) => { const b = el.getBoundingClientRect(); tx = ((e.clientX - b.left) / b.width - 0.5) * 2; ty = ((e.clientY - b.top) / b.height - 0.5) * 2; };
    window.addEventListener("pointermove", onMove, { passive: true });

    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      px += (tx - px) * 0.04; py += (ty - py) * 0.04;
      ctx.clearRect(0, 0, w, h);
      const size = Math.min(w * 0.62, h) * (focus === "all" ? 0.46 : 0.5);
      const cx = w * 0.5, cy = h * 0.5;
      const yaw = Math.sin(t * 0.22) * 0.55 + px * 0.35, pitch = -0.12 + py * 0.18;
      const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const breath = Math.sin(t * Math.PI * 2 / 5) * 0.5 + 0.5; // 12 / min
      const beatPhase = (t * 1.15) % 1, beat = beatPhase < 0.12 ? Math.sin(beatPhase / 0.12 * Math.PI) : beatPhase < 0.3 ? 0.45 * Math.sin((beatPhase - 0.12) / 0.18 * Math.PI) : 0;
      const scanY = 1 - ((t / 6) % 1) * 2.1; // sweeps from the apex to below the base
      ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
      for (const p of pts) {
        let x = p.x, y = p.y, z = p.z;
        if (p.k === 0) { const s = 1 + breath * 0.05; x = (x - Math.sign(x) * 0.36) * s + Math.sign(x) * 0.36 * (1 + breath * 0.015); z *= s; y = y * (1 + breath * 0.02); }
        if (p.k === 2) { const s = 1 + beat * 0.07; const ox = focus === "heart" ? 0 : -0.1, oy = focus === "heart" ? 0 : -0.12; x = ox + (x - ox) * s; y = oy + (y - oy) * s; z *= s; }
        const rx = x * cyw + z * syw, rz = -x * syw + z * cyw;
        const ry = y * cp - rz * sp, rz2 = y * sp + rz * cp;
        const persp = 2.6 / (2.6 + rz2);
        const sx = cx + rx * size * persp, sy = cy - ry * size * persp;
        const depth = Math.max(0, Math.min(1, (1 - rz2) / 2));
        const near = Math.exp(-((y - scanY) ** 2) / 0.004);
        const c = near > 0.2 ? col.scan : p.k === 0 ? col.lung : p.k === 1 ? col.tree : col.heart;
        const a = (dark ? 0.16 + depth * 0.5 : 0.22 + depth * 0.55) + near * 0.5 + (p.k === 2 ? beat * 0.25 : 0);
        const rad = (p.k === 1 ? 1.1 : 1.25) * persp + near * 0.9;
        ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${Math.min(1, a)})`;
        ctx.fillRect(sx - rad / 2, sy - rad / 2, rad, rad);
      }
      ctx.globalCompositeOperation = "source-over";
      // The scan plane, drawn as a projected ellipse.
      if (scanY > -0.75 && scanY < 0.98) {
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const a = i / 48 * Math.PI * 2, x = Math.cos(a) * 0.82, z = Math.sin(a) * 0.4;
          const rx = x * cyw + z * syw, rz = -x * syw + z * cyw, ry = scanY * cp - rz * sp, rz2 = scanY * sp + rz * cp, pe = 2.6 / (2.6 + rz2);
          const sx = cx + rx * size * pe, sy = cy - ry * size * pe;
          if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy);
        }
        ctx.strokeStyle = col.ring + (dark ? ".28)" : ".3)"); ctx.lineWidth = 1; ctx.stroke();
      }
      // AI signals on a tilted orbit.
      if (signals) {
        const tilt = 0.42, R = 1.12;
        ctx.beginPath();
        for (let i = 0; i <= 72; i++) {
          const a = i / 72 * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R, y = Math.sin(a) * tilt * 0.35;
          const rx = x * cyw + z * syw, rz = -x * syw + z * cyw, ry = y * cp - rz * sp, rz2 = y * sp + rz * cp, pe = 2.6 / (2.6 + rz2);
          const sx = cx + rx * size * pe, sy = cy - ry * size * pe;
          if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy);
        }
        ctx.strokeStyle = col.ring + (dark ? ".14)" : ".18)"); ctx.lineWidth = 1; ctx.stroke();
        ctx.font = "500 12px var(--font-urbanist), system-ui, sans-serif";
        SIGNALS.forEach((label, i) => {
          const a = t * 0.18 + i * Math.PI / 2, x = Math.cos(a) * R, z = Math.sin(a) * R, y = Math.sin(a) * tilt * 0.35;
          const rx = x * cyw + z * syw, rz = -x * syw + z * cyw, ry = y * cp - rz * sp, rz2 = y * sp + rz * cp, pe = 2.6 / (2.6 + rz2);
          const sx = cx + rx * size * pe, sy = cy - ry * size * pe, front = rz2 < 0;
          const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + i);
          ctx.beginPath(); ctx.arc(sx, sy, (front ? 4 : 3) * pe, 0, Math.PI * 2);
          ctx.fillStyle = col.ring + (front ? 0.95 : 0.4) + ")"; ctx.fill();
          ctx.beginPath(); ctx.arc(sx, sy, (8 + pulse * 6) * pe, 0, Math.PI * 2);
          ctx.strokeStyle = col.ring + (front ? 0.3 * (1 - pulse) : 0.1) + ")"; ctx.stroke();
          if (front) { ctx.fillStyle = col.text; ctx.fillText(label, sx + 12, sy + 4); }
        });
      }
    };
    const loop = () => { cancelAnimationFrame(raf); const tick = (now: number) => { if (!visible) return; draw(now); raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); };
    if (reduced) draw(t0 + 2600); else loop();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); window.removeEventListener("pointermove", onMove); };
  }, [focus, signals, tone]);
  return <canvas ref={ref} className={`clinic-scene ${className}`} aria-hidden="true" />;
}
