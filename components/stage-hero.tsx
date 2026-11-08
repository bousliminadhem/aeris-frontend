import { ClinicScene, type SceneFocus } from "./clinic-scene";

/** A page hero with the live 3D scene on one side: dark for clinician and admin tools, light for patients. */
export function StageHero({ eyebrow, title, lede, children, focus = "all", signals = true, tone = "dark", legend }: {
  eyebrow: string; title: string; lede: React.ReactNode; children?: React.ReactNode;
  focus?: SceneFocus; signals?: boolean; tone?: "dark" | "light"; legend?: { label: string; on: boolean }[];
}) {
  return <section className={`pulse-hero stage-hero stage-${tone}`}>
    <div className="pulse-copy">
      <span className="pulse-eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{lede}</p>
      {children}
    </div>
    <div className="pulse-stage"><ClinicScene className="pulse-scene" focus={focus} signals={signals} tone={tone} />
      {legend && <ul className="pulse-legend" aria-label="Model status">{legend.map(l => <li key={l.label} className={l.on ? "on" : undefined}><span className="legend-dot" />{l.label}</li>)}</ul>}
    </div>
  </section>;
}
