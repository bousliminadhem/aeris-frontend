import { NextRequest, NextResponse } from "next/server";

export function proxy(request:NextRequest){
  if(!request.cookies.has("aeris_access")){
    const url=new URL(request.cookies.has("aeris_refresh")?"/session/renew":"/login",request.url);url.searchParams.set("next",request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}
export const config={matcher:["/doctor/:path*","/patient/:path*","/admin/:path*","/nurse/:path*","/onboarding/:path*","/reset/:path*"]};
