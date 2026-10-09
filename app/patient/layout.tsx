import { RoleGate } from "@/components/role-gate";
export default function PatientLayout({children}:{children:React.ReactNode}){return <RoleGate role="PATIENT">{children}</RoleGate>}
