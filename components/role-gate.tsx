import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiBase } from "@/lib/auth-server";

export async function RoleGate({role,children}:{role:"DOCTOR"|"PATIENT"|"ADMIN"|"NURSE";children:React.ReactNode}){
  const token=(await cookies()).get("aeris_access")?.value;
  if(!token)redirect("/session/renew");
  let account:{role?:string}|null=null;
  try{const response=await fetch(`${apiBase}/api/v1/account/me`,{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});if(response.ok)account=await response.json();}catch{redirect("/session/renew")}
  if(!account)redirect("/session/renew");
  if(account.role!==role)redirect(`/${account.role?.toLowerCase()??"login"}`);
  return children;
}
