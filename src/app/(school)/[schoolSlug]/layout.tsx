import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PRIVATE_NOINDEX_ROBOTS } from "@/modules/marketing/seo/social-metadata";
import {
  getCachedEntitlementsForSchool,
  getCachedSchoolBySlug,
  getCachedSessionFromToken,
} from "@/server/school/request-cache";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import { getSessionCookieName } from "@/server/auth/session-service";
import { buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { SchoolPersistentLayout } from "@/modules/school/components/school-persistent-layout";

export const metadata: Metadata = {
  robots: PRIVATE_NOINDEX_ROBOTS,
};

export default async function SchoolSlugLayout({
  params,
  children,
}: {
  params: Promise<{ schoolSlug: string }>;
  children: React.ReactNode;
}) {
  const { schoolSlug } = await params;
  let initialShell: {
    school: ReturnType<typeof buildSchoolShellProps>["school"];
    user: ReturnType<typeof buildSchoolShellProps>["user"];
    entitlements?: EffectiveTenantEntitlements;
  } | null = null;

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(getSessionCookieName())?.value;
    if (token) {
      const normalizedSlug = schoolSlug.trim().toLowerCase();
      const session = await getCachedSessionFromToken(token);
      if (session?.user) {
        const school =
          session.school && session.school.slug.toLowerCase() === normalizedSlug
            ? session.school
            : await getCachedSchoolBySlug(normalizedSlug);
        if (
          school &&
          (session.user.role === "PLATFORM_SUPER_ADMIN" || session.user.schoolId === school.id)
        ) {
          const entitlements = await getCachedEntitlementsForSchool(school).catch(() => undefined);
          initialShell = {
            ...buildSchoolShellProps(school, session.user),
            entitlements,
          };
        }
      }
    }
  } catch {
    // Let individual pages handle auth/error views cleanly
  }

  return (
    <SchoolPersistentLayout initialShell={initialShell}>
      {children}
    </SchoolPersistentLayout>
  );
}
