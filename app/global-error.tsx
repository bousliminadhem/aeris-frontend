"use client";

/** Last-resort boundary: replaces the root layout, so it carries its own document and styles. */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <html lang="en"><body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#f5f8f7", color: "#101d24", fontFamily: "system-ui, sans-serif" }}>
    <main style={{ maxWidth: 440, padding: 24, textAlign: "center" }}>
      <h1 style={{ fontWeight: 500, letterSpacing: "-0.03em" }}>Aeris is temporarily unavailable.</h1>
      <p style={{ color: "#72818a", lineHeight: 1.6 }}>Nothing was changed. Try again in a moment.{error.digest ? ` Reference ${error.digest}.` : ""}</p>
      <button onClick={() => retry()} style={{ border: 0, borderRadius: 999, padding: "12px 22px", background: "#146f6a", color: "white", fontWeight: 600, cursor: "pointer" }}>Try again</button>
    </main>
  </body></html>;
}
