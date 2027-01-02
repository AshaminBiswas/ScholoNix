import type { Metadata } from "next";
import { PRIVATE_NOINDEX_ROBOTS } from "@/modules/marketing/seo/social-metadata";
import { RegisterSchoolPage } from "@/modules/schools/components/register-school-page";

export const metadata: Metadata = {
  title: "Register Your School",
  description:
    "Create your school's independent workspace on our modern, secure multi-tenant School Management Platform.",
  robots: PRIVATE_NOINDEX_ROBOTS,
};

export default function RegisterPage() {
  return <RegisterSchoolPage />;
}
