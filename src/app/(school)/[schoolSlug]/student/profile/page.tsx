import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { resolvePortalRouteAccess } from "@/server/authorization/portal-guard";
import { portalService } from "@/server/school/portal-service";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import {
  calculateStudentAgeYears,
  isStudentPortalRestricted,
  MINOR_PORTAL_RESTRICTION_MESSAGE,
} from "@/modules/students/minor-policy";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";
import { TenantFeatureLockedView } from "@/modules/school/components/tenant-feature-locked-view";
import { TenantPortalShell } from "@/modules/school/components/portals/tenant-portal-shell";
import { StudentProfileView } from "@/modules/school/components/portals/student-profile-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Student Profile | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function StudentProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams: Promise<{ studentId?: string }>;
}) {
  const { schoolSlug } = await params;
  const { studentId } = await searchParams;
  const decodedSlug = decodeURIComponent(schoolSlug);

  const access = await resolvePortalRouteAccess({
    schoolSlug: decodedSlug,
    portal: "student",
    callbackPath: `/${decodedSlug}/student/profile`,
  });

  if (!access.authorized) {
    if (access.reason === "SERVICE_UNAVAILABLE") {
      return (
        <TenantServiceUnavailableView schoolSlug={decodedSlug} message={access.message} />
      );
    }
    if (access.reason === "FEATURE_NOT_ENTITLED") {
      return (
        <TenantFeatureLockedView
          schoolName={access.school.name}
          schoolSlug={access.school.slug}
          planName={access.entitlements.planName}
          moduleLabel={access.moduleLabel}
          moduleKey={access.moduleKey}
          userRole={access.userRole}
        />
      );
    }
    return (
      <TenantUnauthorizedView
        ownSchoolSlug={access.ownSchool.slug}
        ownSchoolName={access.ownSchool.name}
      />
    );
  }

  if (
    access.session.user.role === "STUDENT" &&
    process.env.NODE_ENV !== "test" &&
    hasConfiguredDatabaseUrl()
  ) {
    const cleanPhone = access.session.user.phone?.trim() || "";
    const cleanEmail = access.session.user.email?.trim().toLowerCase() || "";
    const studentDob = await db
      .$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${access.school.id}, true)`;
        return tx.student.findFirst({
          where: {
            schoolId: access.school.id,
            OR: [
              { userId: access.session.user.id },
              ...(cleanPhone ? [{ phone: cleanPhone }] : []),
              ...(cleanEmail ? [{ email: cleanEmail }] : []),
            ],
          },
          select: { dateOfBirth: true, currentGrade: true, studentName: true, guardianName: true },
        });
      })
      .catch(() => null);

    if (
      studentDob &&
      isStudentPortalRestricted({
        dateOfBirth: studentDob.dateOfBirth,
        grade: studentDob.currentGrade,
      })
    ) {
      const ageYears = calculateStudentAgeYears(studentDob.dateOfBirth);
      return (
        <TenantPortalShell
          school={access.school}
          user={access.session.user}
          activePortal="student"
          planName={access.entitlements.planName}
        >
          <div className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-white p-4 text-center shadow-xs dark:border-amber-800/60 dark:bg-[#0F172A]">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Parent Portal Access Required
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              {MINOR_PORTAL_RESTRICTION_MESSAGE}
              {ageYears !== null ? ` (Student age: ${ageYears} years)` : ""}
            </p>
            {studentDob.guardianName && (
              <p className="mt-2 text-xs font-semibold text-[#0F172A] dark:text-[#E2E8F0]">
                Registered Parent / Guardian: {studentDob.guardianName}
              </p>
            )}
            <div className="mt-4 flex justify-center gap-2">
              <Link
                href={`/${access.school.slug}/login`}
                className="inline-flex items-center justify-center rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2]"
              >
                Sign In as Parent
              </Link>
            </div>
          </div>
        </TenantPortalShell>
      );
    }
  }

  const data = await portalService.getStudentPortalData(
    {
      userId: access.session.user.id,
      userName: access.session.user.name,
      role: access.session.user.role,
      email: access.session.user.email,
      phone: access.session.user.phone,
      schoolId: access.school.id,
      schoolSlug: access.school.slug,
      schoolName: access.school.name,
    },
    studentId,
  );

  return (
    <TenantPortalShell
      school={access.school}
      user={access.session.user}
      activePortal="student"
      planName={access.entitlements.planName}
    >
      <StudentProfileView
        schoolSlug={access.school.slug}
        user={access.session.user}
        data={data}
      />
    </TenantPortalShell>
  );
}
