import { NextRequest } from "next/server";
import { apiBase, rejectCrossOrigin } from "@/lib/auth-server";

const allowed = [
  /^doctors(?:\/me\/directory|\/\d+\/(?:slots|details))?$/,
  /^patient\/me\/(?:appointments(?:\/\d+)?|records(?:\/\d+\/print)?|context(?:\/\d+)?|refills|care-team|vitals(?:\/\d+)?|reports(?:\/symptom-check|\/\d+\/(?:share|report\.pdf))?|notifications(?:\/read-all|\/\d+\/read)?|assistant)$/,
  /^doctor\/me\/(?:appointments(?:\/\d+)?|slots(?:\/(?:\d+(?:\/state)?|batch-state))?|patients(?:\/\d+)?(?:\/fiche\.pdf)?|digest|note-templates(?:\/\d+)?|availability(?:\/rules(?:\/\d+)?|\/unavailability(?:\/\d+)?|\/day)?|refills(?:\/\d+)?|notifications(?:\/read-all|\/\d+\/read)?|patient-reports(?:\/\d+(?:\/report\.pdf)?)?|media\/(?:imaging|audio)\/\d+|diagnoses(?:\/\d+(?:\/release)?)?|prescriptions(?:\/\d+(?:\/(?:sign|release))?)?|notes\/\d+\/entities|encounters(?:\/\d+(?:\/(?:release|reassign|notes|vitals|imaging|audio|diagnostic\.pdf|brief|entities))?)?|assistant)$/,
  /^account\/(?:me(?:\/(?:avatar|publish|completion))?|avatar\/\d+|password-(?:reset|confirm))$/,
  /^nurse\/me\/(?:encounters(?:\/\d+)?(?:\/(?:vitals|audio))?|media\/(?:imaging|audio)\/\d+)$/,
  /^admin\/(?:users(?:\/\d+\/status)?|audit(?:\/export)?|specialties(?:\/\d+)?|guidelines(?:\/\d+(?:\/(?:import|chunks))?)?|guidelines\/chunks\/\d+|assistant)$/,
];
const allowedMethods = new Set(["GET", "POST", "PATCH", "DELETE"]);

async function forward(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  if (process.env.AERIS_ENABLE_DEMO_PROXY !== "true") return Response.json({ error: "Demo proxy disabled" }, { status: 503 });
  const path = (await context.params).path.join("/");
  if (!allowed.some(pattern => pattern.test(path)) || !allowedMethods.has(request.method)) return Response.json({ error: "Route unavailable" }, { status: 404 });
  if(request.method!=="GET"){const denied=rejectCrossOrigin(request);if(denied)return denied;}
  const token=request.cookies.get("aeris_access")?.value;
  if(!token)return Response.json({error:"Sign in required"},{status:401});
  const isMultipart=(request.headers.get("content-type")??"").includes("multipart/form-data");
  const isMedia=path.startsWith("doctor/me/media/")||/^account\/avatar\/\d+$/.test(path);
  try {
    const upstream = await fetch(`${apiBase}/api/v1/${path}`, {
      method: request.method,
      headers: { Authorization: `Bearer ${token}`, ...(isMultipart ? { "Content-Type": request.headers.get("content-type") ?? "application/json" } : { "Content-Type": "application/json" }) },
      body: request.method === "GET" || request.method === "DELETE" ? undefined : isMultipart ? Buffer.from(await request.arrayBuffer()) : await request.text(),
      cache: "no-store",
    });
    if (isMedia) {
      return new Response(await upstream.arrayBuffer(), { status: upstream.status, headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/octet-stream", "Cache-Control": "no-store" } });
    }
    return new Response(await upstream.text(), { status: upstream.status, headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json", "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Demo API unavailable" }, { status: 503 });
  }
}
export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
