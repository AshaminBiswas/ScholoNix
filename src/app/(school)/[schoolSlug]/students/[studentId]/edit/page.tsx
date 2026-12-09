import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolveTenantRouteAccess } from "@/server/school/resolve-tenant-route";
import { buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { studentService } from "@/server/school/student-service";
import { StudentEditPageView } from "@/modules/students/components/student-edit-page-view";
import { TenantUnauthorizedView } from "@/modules/school/components/tenant-unauthorized-view";
import { TenantServiceUnavailableView } from "@/modules/school/components/tenant-service-unavailable-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Edit Student | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolStudentEditPage({
  params,
}: {
  params: Promise<{ schoolSlug: string; studentId: string }>;
}) {
  const { schoolSlug, studentId } = await params;
  const decodedId = decodeURIComponent(studentId);
  const access = await resolveTenantRouteAccess(
    schoolSlug,
    `/${schoolSlug}/students/${encodeURIComponent(decodedId)}/edit`,
  );

  if (!access.authorized) {
    if (access.reason === "SERVICE_UNAVAILABLE") {
      return (
        <TenantServiceUnavailableView
          schoolSlug={schoolSlug}
          message={access.message}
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

  const { school, user } = buildSchoolShellProps(access.school, access.session.user);
  const actor = {
    userId: access.session.user.id,
    userName: access.session.user.name,
    role: access.session.user.role,
    schoolId: access.school.id,
    schoolSlug: access.school.slug,
    schoolName: access.school.name,
  };

  let student;
  try {
    student = await studentService.getStudentDetail(actor, decodedId);
  } catch {
    notFound();
  }

  const dashboard = await studentService.getDashboardData(actor);

  return (
    <StudentEditPageView
      school={school}
      user={user}
      student={student}
      academicYears={dashboard.snapshot.academicYears}
      grades={dashboard.snapshot.grades}
      sections={dashboard.snapshot.sections}
    />
  );
}
