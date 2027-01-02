import type { Metadata } from "next";
import { PRIVATE_NOINDEX_ROBOTS } from "@/modules/marketing/seo/social-metadata";
import { SchoolLoginPage } from "@/modules/authentication/components/school-login-page";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "School Login | ScholoNix",
  description:
    "Sign in to your school's workspace and manage students, staff, academics, fees and more on ScholoNix.",
  robots: PRIVATE_NOINDEX_ROBOTS,
};

export default function LoginPage() {
  return <SchoolLoginPage />;
}
