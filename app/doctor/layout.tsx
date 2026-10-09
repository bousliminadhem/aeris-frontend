import { RoleGate } from "@/components/role-gate";
export default function DoctorLayout({children}:{children:React.ReactNode}){return <RoleGate role="DOCTOR">{children}</RoleGate>}
