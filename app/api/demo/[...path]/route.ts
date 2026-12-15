import { NextRequest, NextResponse } from "next/server";
import { apiBase, clearSession, rejectCrossOrigin, setSession } from "@/lib/auth-server";
import { rotateOnce, type TokenPair } from "@/lib/session-refresh";

/**
 * Server-side proxy from the browser to the Spring API. The browser only ever
 * talks to this origin; the access token stays in an HttpOnly cookie and is
 * attached here. The allowlist is a coarse second gate (Spring re-checks role
 * and object scope on every call): numeric ids only, no traversal.
 */
const ID = "\\d+";
const allowed: RegExp[] = [
  `doctors(?:/me/directory|/${ID}/(?:slots|details))?`,
  `patient/me/(?:appointments(?:/${ID})?|records(?:/${ID}/(?:print|visit\\.pdf))?|prescriptions/${ID}/prescription\\.pdf|health-summary\\.pdf|context(?:/${ID})?|refills|care-team|vitals(?:/${ID})?|timeline`
    + `|reports(?:/symptom-check|/${ID}/(?:share|report\\.pdf))?|notifications(?:/read-all|/${ID}/read)?|assistant`
    + `|threads(?:/${ID}(?:/messages)?)?|stay)`,
  `doctor/me/(?:appointments(?:/${ID})?|slots(?:/(?:${ID}/state|batch-state))?|patients(?:/${ID}(?:/fiche\\.pdf)?)?|digest|worklist`
    + `|note-templates(?:/${ID})?|availability(?:/rules(?:/${ID})?|/unavailability(?:/${ID})?|/day)?|refills(?:/${ID})?`
    + `|notifications(?:/read-all|/${ID}/read)?|patient-reports(?:/${ID}(?:/report\\.pdf)?)?|media/(?:imaging|audio)/${ID}|media/imaging/${ID}/heatmaps/(?:Pneumonia|Pneumothorax|Atelectasis|Consolidation|Edema)|audio-analysis/status|imaging-analysis/status|notes-analysis/status|heart-risk/model|deterioration/(?:inputs|model)`
    + `|diagnoses(?:/${ID}(?:/release)?)?|prescriptions(?:/${ID}(?:/(?:sign|release|prescription\\.pdf))?)?|notes/${ID}/entities|patients/${ID}/sex`
    + `|encounters(?:/${ID}(?:/(?:release|reassign|notes|vitals|imaging|audio|diagnostic\\.pdf|visit\\.pdf|letter\\.pdf|letter/draft|release/draft|brief|entities|audio(?:/${ID}/(?:analysis|simulation)|/simulation)?|imaging/${ID}/(?:analysis|simulation)|heart-risk(?:/history|/simulation)?|measurements|labs|deterioration-risk(?:/history|/${ID}/review)?|admission|admit))?)?`
    + `|threads(?:/${ID}(?:/messages)?)?|assistant|ward|beds/available|admissions/${ID}/(?:transfer|discharge|rounds))`,
  `account/(?:me(?:/(?:avatar|publish|completion))?|avatar/${ID}|password-(?:reset|confirm))`,
  `nurse/me/(?:encounters(?:/${ID}(?:/(?:vitals|audio|heart-risk|measurements|labs|deterioration-risk))?)?|media/(?:imaging|audio)/${ID}|deterioration/inputs|patients/${ID}/sex|ward|handoff|arrivals|beds/${ID}/ready|appointments/${ID}/check-in|notifications(?:/read-all|/${ID}/read)?)`,
  `admin/(?:users(?:/${ID}/status)?|audit(?:/export)?|specialties(?:/${ID})?|guidelines(?:/${ID}(?:/(?:import|chunks))?)?`
    + `|guidelines/chunks/${ID}|me/assistant|facility(?:/units(?:/${ID}(?:/rooms|/nurses(?:/${ID})?)?)?|/rooms/${ID}/beds|/beds/${ID})?)`,
].map(source => new RegExp(`^(?:${source})$`));

/** Reachable without a session: the signed-out password-reset flow. */
const anonymous = new Set(["account/password-reset", "account/password-confirm"]);
/** Model-output ingestion belongs to AI workers, never to a browser session. */
const workerOnly = /^doctor\/me\/notes\/\d+\/entities$/;
const methods = new Set(["GET", "POST", "PATCH", "DELETE"]);
/** Statuses that must not carry a body (the Response constructor throws otherwise). */
const nullBody = new Set([101, 204, 205, 304]);
const passHeaders = ["content-type", "content-disposition", "last-modified", "etag"];

function enabled() {
  return process.env.AERIS_API_PROXY === "true" || process.env.AERIS_ENABLE_DEMO_PROXY === "true";
}

async function upstream(request: NextRequest, path: string, token: string | undefined, body: BodyInit | undefined) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const contentType = request.headers.get("content-type");
  if (body !== undefined) headers["Content-Type"] = contentType ?? "application/json";
  const accept = request.headers.get("accept");
  if (accept) headers.Accept = accept;
  return fetch(`${apiBase}/api/v1/${path}${request.nextUrl.search}`, { method: request.method, headers, body, cache: "no-store" });
}

async function forward(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  if (!enabled()) return NextResponse.json({ error: "API proxy disabled" }, { status: 503 });
  const path = (await context.params).path.join("/");
  if (!methods.has(request.method) || !allowed.some(pattern => pattern.test(path))) return NextResponse.json({ error: "Route unavailable" }, { status: 404 });
  if (request.method === "POST" && workerOnly.test(path)) return NextResponse.json({ error: "Model output is written by AI workers only" }, { status: 403 });
  if (request.method !== "GET") { const denied = rejectCrossOrigin(request); if (denied) return denied; }

  let token = request.cookies.get("aeris_access")?.value;
  const refresh = request.cookies.get("aeris_refresh")?.value;
  let renewed: TokenPair | null = null;
  if (!token && refresh && !anonymous.has(path)) { renewed = await rotateOnce(refresh); token = renewed?.accessToken; }
  if (!token && !anonymous.has(path)) {
    const response = NextResponse.json({ error: "Your session has ended. Sign in again." }, { status: 401 });
    if (refresh) clearSession(response);
    return response;
  }

  // Buffer the body once so a retry after a silent refresh can resend it.
  const body = request.method === "GET" || request.method === "DELETE" ? undefined : Buffer.from(await request.arrayBuffer());
  try {
    let result = await upstream(request, path, token, body);
    if (result.status === 401 && refresh && !renewed && !anonymous.has(path)) {
      renewed = await rotateOnce(refresh);
      if (renewed) result = await upstream(request, path, renewed.accessToken, body);
    }
    const headers = new Headers({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    for (const name of passHeaders) { const value = result.headers.get(name); if (value) headers.set(name, value); }
    const payload = nullBody.has(result.status) ? null : await result.arrayBuffer();
    const response = new NextResponse(payload, { status: result.status, headers });
    if (renewed) setSession(response, renewed);
    else if (result.status === 401 && refresh) clearSession(response);
    return response;
  } catch {
    return NextResponse.json({ error: "The care service is unavailable. Try again shortly." }, { status: 503 });
  }
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
