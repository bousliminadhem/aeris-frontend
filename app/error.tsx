"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCcw } from "lucide-react";

export default function ErrorBoundary({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main className="state-page">
    <span className="state-orb" aria-hidden/>
    <span className="page-eyebrow">Something went wrong</span>
    <h1>This page could not load.</h1>
    <p>Nothing was changed. You can try again, or go back to your workspace.{error.digest ? ` Reference ${error.digest}.` : ""}</p>
    <div className="state-actions"><button className="portal-primary" onClick={() => retry()}><RotateCcw size={15}/> Try again</button><Link className="portal-secondary" href="/">Home</Link></div>
  </main>;
}
