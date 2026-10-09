import { NextRequest, NextResponse } from "next/server";

export const apiBase=process.env.AERIS_API_URL??"http://127.0.0.1:8088";
export const cookieOptions={httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict" as const,path:"/"};
export function sameOrigin(request:NextRequest){
  const origin=request.headers.get("origin");if(!origin)return false;
  try{
    // Compare the literal Host header rather than nextUrl.origin: browsers on
    // http://127.0.0.1 vs http://localhost send different origins for the same
    // server, and Next may normalize one of them away. An attacker's page still
    // cannot produce a matching Host.
    return new URL(origin).host===request.headers.get("host");
  }catch{return false;}
}
export function rejectCrossOrigin(request:NextRequest){if(!sameOrigin(request))return NextResponse.json({error:"Invalid request origin"},{status:403});return null;}
export function setSession(response:NextResponse,data:{accessToken:string;refreshToken:string;expiresIn:number}){
  response.cookies.set("aeris_access",data.accessToken,{...cookieOptions,maxAge:data.expiresIn});
  response.cookies.set("aeris_refresh",data.refreshToken,{...cookieOptions,maxAge:60*60*24*30});
}
export function clearSession(response:NextResponse){response.cookies.set("aeris_access","",{...cookieOptions,maxAge:0});response.cookies.set("aeris_refresh","",{...cookieOptions,maxAge:0});}
export async function refreshSession(request:NextRequest){
  const token=request.cookies.get("aeris_refresh")?.value;if(!token)return null;
  try{const result=await fetch(`${apiBase}/api/v1/auth/refresh`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({refreshToken:token}),cache:"no-store"});if(!result.ok)return null;return await result.json() as {accessToken:string;refreshToken:string;expiresIn:number;user:{role:string}};}catch{return null;}
}
