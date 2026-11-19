import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./portal.css";
import "./ai-workspace.css";
import "./account.css";
import "./care.css";
import "./refine.css";
import "./deterioration.css";
import "./clinic.css";

const questrial = localFont({ src: "./fonts/questrial.woff2", variable: "--font-questrial", display: "swap" });
const urbanist = localFont({
  src: [
    { path: "./fonts/urbanist-variable.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/urbanist-variable-latin-ext.woff2", weight: "100 900", style: "normal" },
  ],
  variable: "--font-urbanist",
  display: "swap",
});
const plexMono = localFont({ src: [
  { path: "./fonts/ibm-plex-mono-400.woff2", weight: "400" },
  { path: "./fonts/ibm-plex-mono-500.woff2", weight: "500" },
], variable: "--font-plex-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Aeris — A clearer view of every breath",
  description: "A research prototype for evidence-linked respiratory triage and more understandable care journeys.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${questrial.variable} ${urbanist.variable} ${plexMono.variable}`}><body>{children}</body></html>;
}
