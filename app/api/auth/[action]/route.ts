import { NextRequest, NextResponse } from "next/server";
import { apiBase, clearSession, rejectCrossOrigin, setSession } from "@/lib/auth-server";
import { rotateOnce } from "@/lib/session-refresh";

const actions:Record<string,string>={login:"auth/login",register:"auth/register",refresh:"auth/refresh",logout:"auth/logout",me:"account/me",profile:"account/me",password:"account/password"};
export async function GET(request:NextRequest,context:{params:Promise<{action:string}>}){
  const {action}=await context.params;if(action!=="me")return NextResponse.json({error:"Not found"},{status:404});
  const token=request.cookies.get("aeris_access")?.value;if(!token)return NextResponse.json({error:"Sign in required"},{status:401});
  try{const result=await fetch(`${apiBase}/api/v1/account/me`,{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});return new NextResponse(await result.text(),{status:result.status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});}catch{return NextResponse.json({error:"Account service unavailable"},{status:503});}
}
export async function POST(request:NextRequest,context:{params:Promise<{action:string}>}){
  const denied=rejectCrossOrigin(request);if(denied)return denied;
  const {action}=await context.params;if(!actions[action]||action==="me"||action==="profile")return NextResponse.json({error:"Not found"},{status:404});
  if(action==="refresh"){
    // Shared with the API proxy so concurrent renewals never present a rotated token twice.
    const current=request.cookies.get("aeris_refresh")?.value;
    const renewed=current?await rotateOnce(current):null;
    if(!renewed){const response=NextResponse.json({error:"Session expired"},{status:401});clearSession(response);return response;}
    const response=NextResponse.json({user:renewed.user,expiresIn:renewed.expiresIn});setSession(response,renewed);return response;
  }
  const body=await request.text();const token=request.cookies.get("aeris_access")?.value;
  if(action==="password"&&!token)return NextResponse.json({error:"Sign in required"},{status:401});
  const sent=action==="logout"?JSON.stringify({refreshToken:request.cookies.get("aeris_refresh")?.value}):body;
  try{const result=await fetch(`${apiBase}/api/v1/${actions[action]}`,{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},body:sent,cache:"no-store"});
    if(action==="logout"){const response=NextResponse.json({ok:true});clearSession(response);return response;}
    if(action==="password"&&result.ok){const response=NextResponse.json({ok:true});clearSession(response);return response;}
    const payload=await result.json().catch(()=>({error:"Request failed"}));
    if(!result.ok)return NextResponse.json({error:payload.error??payload.detail??"Request failed"},{status:result.status});
    const response=NextResponse.json({user:payload.user,expiresIn:payload.expiresIn});setSession(response,payload);return response;
  }catch{return NextResponse.json({error:"Account service unavailable"},{status:503});}
}
export async function PATCH(request:NextRequest,context:{params:Promise<{action:string}>}){
  const denied=rejectCrossOrigin(request);if(denied)return denied;
  const {action}=await context.params;if(action!=="profile")return NextResponse.json({error:"Not found"},{status:404});
  const token=request.cookies.get("aeris_access")?.value;if(!token)return NextResponse.json({error:"Sign in required"},{status:401});
  try{const result=await fetch(`${apiBase}/api/v1/account/me`,{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:await request.text(),cache:"no-store"});return new NextResponse(await result.text(),{status:result.status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});}catch{return NextResponse.json({error:"Account service unavailable"},{status:503});}
}
