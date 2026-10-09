import { AccountProfile } from "@/components/account-profile";
import { PatientContextManager } from "@/components/patient-context-manager";
import { ProfileSetup } from "@/components/profile-setup";

export default function Page(){
  return <div className="patient-profile-stack">
    <AccountProfile portal="patient"/>
    <ProfileSetup/><PatientContextManager/>
  </div>;
}
