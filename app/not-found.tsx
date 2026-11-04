import Link from "next/link";

export default function NotFound() {
  return <main className="state-page">
    <span className="state-orb" aria-hidden/>
    <span className="page-eyebrow">404</span>
    <h1>This page is not available.</h1>
    <p>The address may be wrong, or the record is not part of your care scope.</p>
    <div className="state-actions"><Link className="portal-primary" href="/">Back to Aeris</Link><Link className="portal-secondary" href="/login">Sign in</Link></div>
  </main>;
}
