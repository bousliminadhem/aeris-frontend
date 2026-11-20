"use client";
/**
 * Bedside live view: an illustrated ICU room whose monitor, floor light and side panel follow
 * the encounter's recorded vitals and deterioration estimates (refreshed every 20 s). The ECG
 * trace is illustrative, paced by the last recorded heart rate: AERIS stores no waveform.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Pause, Play } from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { CareSyncStatus } from "@/components/care-sync-status";
import { BandChip } from "@/components/deterioration-risk";
import { errorMessage, parseUtc } from "@/lib/api-client";
import { ageFrom, fetchEncounterChart, humanize, type EncounterChart } from "@/lib/encounters-api";
import { fetchDeteriorationHistory, getDeteriorationRisk, type DeteriorationEstimate, type RiskPoint } from "@/lib/deterioration-api";

const REFRESH_MS = 20_000;
const BAND_COLOR: Record<string, string> = { low: "#3fae9e", elevated: "#d98e2b", high: "#d1543f" };

export default function BedsidePage() {
  const params = useParams();
  const encounterId = String(params.id ?? "");
  const valid = /^\d+$/.test(encounterId);
  const [chart, setChart] = useState<EncounterChart | null>(null);
  const [est, setEst] = useState<DeteriorationEstimate | null>(null);
  const [history, setHistory] = useState<RiskPoint[]>([]);
  const [mode, setMode] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const load = useCallback(async () => {
    if (!valid) { setMode("error"); setError("Encounter address is not valid."); return; }
    try {
      const [c, e, h] = await Promise.all([fetchEncounterChart(encounterId), getDeteriorationRisk("doctor", encounterId), fetchDeteriorationHistory(encounterId)]);
      setChart(c); setEst(e); setHistory(h); setMode("live"); setError(""); setUpdatedAt(new Date());
    } catch (err) { setMode("error"); setError(errorMessage(err, "Encounter unavailable")); }
  }, [encounterId, valid]);
  useEffect(() => { load(); const t = window.setInterval(load, REFRESH_MS); return () => window.clearInterval(t); }, [load]);
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setTick(x => x + 1), 90);
    return () => window.clearInterval(t);
  }, [playing]);

  const latest = useCallback((type: string) => (chart?.vitals ?? []).filter(v => v.type === type)
    .sort((a, b) => b.observed_at.localeCompare(a.observed_at))[0], [chart]);
  const trend = useCallback((type: string, badUp: boolean) => {
    const rows = (chart?.vitals ?? []).filter(v => v.type === type).sort((a, b) => a.observed_at.localeCompare(b.observed_at));
    if (rows.length < 2) return { text: rows.length ? "one value" : "", bad: false };
    const now = rows[rows.length - 1], ref = rows[Math.max(0, rows.length - 4)];
    const diff = Number(now.numeric_value) - Number(ref.numeric_value);
    const tol = type === "TEMPERATURE" ? 0.15 : 1.5;
    if (Math.abs(diff) < tol) return { text: "stable", bad: false };
    return { text: diff > 0 ? "rising" : "falling", bad: (diff > 0) === badUp };
  }, [chart]);

  const hr = Number(latest("HEART_RATE")?.numeric_value ?? 80);
  const ecg = useMemo(() => {
    const speed = hr / 28, out: string[] = [];
    for (let x = 0; x <= 164; x += 2) {
      const p = (x + tick * speed) % 56;
      let y = 0;
      if (p >= 8 && p < 14) y = -4 * Math.sin(((p - 8) / 6) * Math.PI);
      else if (p >= 18 && p < 20) y = 5;
      else if (p >= 20 && p < 23) y = -34;
      else if (p >= 23 && p < 25) y = 10;
      else if (p >= 32 && p < 42) y = -7 * Math.sin(((p - 32) / 10) * Math.PI);
      out.push(`${448 + x},${(172 + y).toFixed(1)}`);
    }
    return out.join(" ");
  }, [tick, hr]);

  const pts = history.filter(h => h.status === "COMPLETED" && h.calibratedRisk != null)
    .map(h => ({ t: (parseUtc(h.predictionTime) ?? parseUtc(h.completedAt))!.getTime(), r: h.calibratedRisk as number }));
  const risk = est?.status === "COMPLETED" ? est.calibratedRisk ?? null : null;
  const band = est?.status === "COMPLETED" ? est.riskBand ?? null : null;
  const color = band ? BAND_COLOR[band] : "#5d6b73";
  const threshold = est?.threshold ?? 0.05;
  const rMax = Math.max(0.12, ...pts.map(p => p.r * 1.15));
  const t0 = pts[0]?.t ?? 0, t1 = pts[pts.length - 1]?.t ?? 1;
  const cx = (t: number) => 24 + ((t - t0) / Math.max(t1 - t0, 1)) * 330;
  const cy = (r: number) => 130 - (r / rMax) * 122;

  if (!chart) return <PortalShell portal="doctor"><CareSyncStatus mode={mode} error={error} />
    <div className="care-empty">{mode === "loading" ? "Loading the bedside view…" : error} <Link href={`/doctor/encounter/${encounterId}`}>Back to the encounter</Link></div></PortalShell>;

  const value = (type: string, digits = 0) => { const v = latest(type); return v ? Number(v.numeric_value).toFixed(digits) : "—"; };
  const tiles = [
    { label: "Heart rate", v: `${value("HEART_RATE")} bpm`, t: trend("HEART_RATE", true) },
    { label: "Respiratory rate", v: `${value("RESP_RATE")} /min`, t: trend("RESP_RATE", true) },
    { label: "SpO2", v: `${value("SPO2")} %`, t: trend("SPO2", false) },
    { label: "Temperature", v: `${value("TEMPERATURE", 1)} °C`, t: trend("TEMPERATURE", true) },
  ];
  const ring = ((Math.min(risk ?? 0, 0.12) / 0.12) * 289).toFixed(1);

  return <PortalShell portal="doctor"><CareSyncStatus mode={mode} error={error} />
    <div className="detail-back"><Link href={`/doctor/encounter/${chart.id}`}><ArrowLeft size={16}/> Back to the encounter</Link>
      <span>Live · refreshes every 20 s{updatedAt ? ` · updated ${updatedAt.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : ""}</span></div>
    <div className="page-heading"><div><span className="page-eyebrow">{humanize(chart.visit_type)} · encounter #{chart.id} · bedside live</span><h1>{chart.patient_name}</h1>
      <p>{ageFrom(chart.birth_date)} years · {chart.chief_complaint}</p></div>
      <button className="portal-secondary" onClick={() => setPlaying(p => !p)} aria-pressed={!playing}>{playing ? <><Pause size={15}/> Pause animation</> : <><Play size={15}/> Play animation</>}</button></div>

    <div className="bs-wrap">
      <section className="bs-room" aria-label="Illustrated ICU room">
        <div className="bs-room-head"><span>ICU · {chart.patient_name}</span><span>{band ? `risk ${band}` : "no estimate"}</span></div>
        <svg viewBox="0 0 640 470" role="img" aria-label={`Illustrated ICU room. Monitor: heart rate ${value("HEART_RATE")}, SpO2 ${value("SPO2")} %, respiratory rate ${value("RESP_RATE")}. Floor light shows the risk band: ${band ?? "none"}.`}>
          <defs><radialGradient id="bs-floor" cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor={color} stopOpacity={0.75}/><stop offset="100%" stopColor={color} stopOpacity={0}/></radialGradient></defs>
          <polygon points="20,300 320,150 320,10 20,160" fill="#15252c"/>
          <polygon points="320,150 620,300 620,160 320,10" fill="#1a2d35"/>
          <polygon points="392,112 548,190 548,104 392,26" fill="#0d2d42" stroke="#2c4b5c" strokeWidth={3}/>
          <line x1={470} y1={65} x2={470} y2={150} stroke="#2c4b5c" strokeWidth={3}/>
          <circle cx={510} cy={92} r={11} fill="#e7eef0" opacity={0.85}/>
          <circle cx={425} cy={62} r={1.6} fill="#e7eef0"/><circle cx={448} cy={92} r={1.2} fill="#e7eef0"/><circle cx={530} cy={140} r={1.4} fill="#e7eef0"/>
          <polygon points="320,150 620,300 320,450 20,300" fill="#1e3139"/>
          <polyline points="20,300 320,450 620,300" fill="none" stroke="#2a4049" strokeWidth={2}/>
          <ellipse className={band === "high" ? "bs-glow-high" : ""} cx={305} cy={340} rx={215} ry={96} fill="url(#bs-floor)"/>
          <line x1={128} y1={335} x2={128} y2={168} stroke="#8aa0a6" strokeWidth={3}/>
          <ellipse cx={128} cy={337} rx={18} ry={6} fill="#55686e"/>
          <rect x={114} y={168} width={28} height={40} rx={8} fill="#cfe8ff" opacity={0.75}/>
          <path d="M128 208 C 140 260, 200 300, 262 292" fill="none" stroke="#9bc5d8" strokeWidth={2}/>
          <polygon points="170,300 260,255 260,212 170,257" fill="#cfdedb"/>
          <polygon points="170,300 360,395 360,421 170,326" fill="#b7c9c6"/>
          <polygon points="360,395 450,350 450,376 360,421" fill="#9fb3b0"/>
          <polygon points="170,300 360,395 450,350 260,255" fill="#e9f2f0"/>
          <line x1={176} y1={326} x2={176} y2={352} stroke="#6b7f84" strokeWidth={4}/>
          <line x1={356} y1={419} x2={356} y2={446} stroke="#6b7f84" strokeWidth={4}/>
          <line x1={446} y1={374} x2={446} y2={400} stroke="#6b7f84" strokeWidth={4}/>
          <ellipse cx={226} cy={284} rx={36} ry={15} fill="#ffffff" transform="rotate(26 226 284)"/>
          <ellipse cx={226} cy={270} rx={17} ry={11} fill="#4a3426"/>
          <circle cx={233} cy={277} r={16} fill="#d9ab84"/>
          <polygon className={playing ? "bs-breathe" : ""} points="252,302 378,365 444,332 318,269" fill="#70d3c5"/>
          <polyline points="285,318 410,380" fill="none" stroke="#4fb7a8" strokeWidth={2}/>
          <line x1={530} y1={355} x2={530} y2={232} stroke="#6b7f84" strokeWidth={4}/>
          <ellipse cx={530} cy={357} rx={24} ry={8} fill="#55686e"/>
          <path d="M444 196 C 400 230, 330 250, 300 282" fill="none" stroke="#5a7076" strokeWidth={2}/>
          <rect x={436} y={118} width={186} height={116} rx={12} fill="#061014" stroke="#2c4b5c" strokeWidth={3}/>
          <polyline points={ecg} fill="none" stroke="#5be3a0" strokeWidth={2} strokeLinejoin="round"/>
          <text x={448} y={136} fontSize={10} fill="#7fa3ab" fontFamily="IBM Plex Mono, monospace">ECG (illustrative)</text>
          <text x={612} y={140} fontSize={22} fill="#5be3a0" textAnchor="end" fontFamily="IBM Plex Mono, monospace">{value("HEART_RATE")}</text>
          <text x={448} y={200} fontSize={10} fill="#7fa3ab" fontFamily="IBM Plex Mono, monospace">SpO2</text>
          <text x={448} y={222} fontSize={18} fill="#6fd3ff" fontFamily="IBM Plex Mono, monospace">{value("SPO2")}%</text>
          <text x={510} y={200} fontSize={10} fill="#7fa3ab" fontFamily="IBM Plex Mono, monospace">RR</text>
          <text x={510} y={222} fontSize={18} fill="#f2d16b" fontFamily="IBM Plex Mono, monospace">{value("RESP_RATE")}</text>
          <text x={566} y={200} fontSize={10} fill="#7fa3ab" fontFamily="IBM Plex Mono, monospace">RISK</text>
          <text x={566} y={222} fontSize={18} fill={color} fontFamily="IBM Plex Mono, monospace">{risk != null ? `${(risk * 100).toFixed(1)}%` : "—"}</text>
        </svg>
        <p>The floor light follows the deterioration band: teal low, amber elevated, red high (pulsing). Numbers are the last recorded values; the ECG trace is a drawing paced by the last heart rate.</p>
      </section>

      <aside className="bs-side">
        <div className="care-panel bs-gauge">
          <svg viewBox="0 0 120 120" role="img" aria-label={`Risk gauge ${risk != null ? (risk * 100).toFixed(1) + " %" : "not estimated"}`} style={{ width: 120, height: 120, flex: "none" }}>
            <circle cx={60} cy={60} r={46} fill="none" stroke="#e6eeec" strokeWidth={11}/>
            <circle cx={60} cy={60} r={46} fill="none" stroke={color} strokeWidth={11} strokeLinecap="round" strokeDasharray={`${ring} 289`} transform="rotate(-90 60 60)"/>
            <text x={60} y={64} fontSize={22} textAnchor="middle" fill="#101d24" fontFamily="Questrial, Arial, sans-serif">{risk != null ? `${(risk * 100).toFixed(1)}%` : "—"}</text>
            <text x={60} y={82} fontSize={10} textAnchor="middle" fill="#5d6b73">next 6 h</text>
          </svg>
          <div><span className="page-eyebrow">Deterioration risk · live</span>
            <p style={{ margin: "6px 0" }}>{band ? <BandChip band={band} partial={est?.completeness === "PARTIAL"}/> : <span className="dt-muted">{est?.status === "ABSTAINED" ? "Not enough recent vitals" : est?.status === "FAILED" ? "Service unavailable" : "Not estimated"}</span>}</p>
            <span className="dt-muted">NEWS2-lite {est?.news2Lite ?? "—"} · alarm at {(threshold * 100).toFixed(0)} %, pending clinical sign-off</span></div>
        </div>
        <div className="care-panel"><h2 style={{ fontSize: 16, margin: "0 0 12px" }}>Vital signs now</h2>
          <div className="bs-tiles">{tiles.map(t => <div key={t.label}><span>{t.label}</span><strong>{t.v}</strong> <small style={{ color: t.t.bad ? "#a33a2a" : "#5d6b73", fontWeight: 600 }}>{t.t.text}</small></div>)}</div></div>
        <div className="care-panel"><h2 style={{ fontSize: 16, margin: "0 0 8px" }}>Risk, estimate by estimate</h2>
          {pts.length >= 2 ? <svg viewBox="0 0 360 150" role="img" aria-label={`Risk chart, ${pts.length} estimates`} style={{ width: "100%", height: "auto" }}>
            <rect x={24} y={8} width={330} height={cy(threshold) - 8} fill="#fdf0ed"/>
            <rect x={24} y={cy(threshold)} width={330} height={cy(0.02) - cy(threshold)} fill="#fdf6ea"/>
            <rect x={24} y={cy(0.02)} width={330} height={130 - cy(0.02)} fill="#eef7f5"/>
            <line x1={24} x2={354} y1={cy(threshold)} y2={cy(threshold)} stroke="#a33a2a" strokeWidth={1.2} strokeDasharray="4 3"/>
            <polyline points={pts.map(p => `${cx(p.t).toFixed(1)},${cy(p.r).toFixed(1)}`).join(" ")} fill="none" stroke="#146f6a" strokeWidth={2.5} strokeLinejoin="round"/>
            <circle className="dt-pulse" cx={cx(t1)} cy={cy(pts[pts.length - 1].r)} r={5} fill={color}/>
            <circle cx={cx(t1)} cy={cy(pts[pts.length - 1].r)} r={5} fill={color} stroke="#fff" strokeWidth={2}/>
          </svg> : <p className="dt-muted">The chart appears after two estimates.</p>}</div>
        <div className="care-panel"><h2 style={{ fontSize: 16, margin: "0 0 10px" }}>Events</h2>
          <ol className="bs-events">{chart.events.slice(0, 12).map(ev => <li key={ev.id}><time>{parseUtc(ev.happened_at)?.toLocaleString("en", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}</time><span>{ev.label ?? humanize(ev.event_type)}</span></li>)}
            {chart.events.length === 0 && <li className="dt-muted">No events yet.</li>}</ol></div>
      </aside>
    </div>
  </PortalShell>;
}
