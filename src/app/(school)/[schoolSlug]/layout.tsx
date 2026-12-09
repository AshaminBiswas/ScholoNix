import { cookies } from "next/headers";
import {
  getCachedEntitlementsForSchool,
  getCachedSchoolBySlug,
  getCachedSessionFromToken,
} from "@/server/school/request-cache";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import { getSessionCookieName } from "@/server/auth/session-service";
import { buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { SchoolPersistentLayout } from "@/modules/school/components/school-persistent-layout";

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
      const [session, school] = await Promise.all([
        getCachedSessionFromToken(token),
        getCachedSchoolBySlug(schoolSlug.trim().toLowerCase()),
      ]);
      if (
        session?.user &&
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
  } catch {
    // Let individual pages handle auth/error views cleanly
  }

  return (
    <SchoolPersistentLayout initialShell={initialShell}>
      {children}
    </SchoolPersistentLayout>
  );
}
