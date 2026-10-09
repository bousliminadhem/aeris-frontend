"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Brand } from "./brand";

export function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    onScroll(); window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return <header className={`landing-nav ${scrolled ? "landing-nav-scrolled" : ""}`}>
    <div className="nav-inner container">
      <Brand light />
      <nav className={open ? "nav-links nav-open" : "nav-links"} aria-label="Main navigation">
        <a href="#platform" onClick={() => setOpen(false)}>Platform</a>
        <a href="#intelligence" onClick={() => setOpen(false)}>Intelligence</a>
        <a href="#people" onClick={() => setOpen(false)}>For people</a>
        <a href="#principles" onClick={() => setOpen(false)}>Our principles</a>
      </nav>
      <Link href="/login" className="nav-cta">Explore the demo <ArrowUpRight size={16} /></Link>
      <button className="menu-button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>{open ? <X size={22} /> : <Menu size={22} />}</button>
    </div>
  </header>;
}
