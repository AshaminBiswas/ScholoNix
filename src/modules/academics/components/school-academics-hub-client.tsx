"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import {
  SchoolWorkspaceShell,
  type SchoolShellSchool,
  type SchoolShellUser,
} from "@/modules/school/components/school-workspace-shell";
import { AcademicsManagementWorkspace } from "@/modules/academics/components/academics-management-workspace";
import { TeachersManagementWorkspace } from "@/modules/teachers/components/teachers-management-workspace";
import { StudentManagementWorkspace } from "@/modules/students/components/student-management-workspace";
import { ParentsManagementWorkspace } from "@/modules/parents/components/parents-management-workspace";
import type { AcademicNavSection, AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type {
  TeacherDashboardAnalytics,
  TeacherNavSection,
  TeacherWorkspaceSnapshot,
} from "@/modules/teachers/types";
import type {
  StudentDashboardAnalytics,
  StudentNavSection,
  StudentWorkspaceSnapshot,
} from "@/modules/students/types";
import type {
  ParentDashboardAnalytics,
  ParentNavSection,
  ParentWorkspaceSnapshot,
} from "@/modules/parents/types";

export type AcademicsHubModule = "academics" | "teachers" | "students" | "parents";

const STUDENT_SECTION_PATH_MAP: Record<StudentNavSection, string> = {
  dashboard: "",
  list: "/list",
  profile: "/profile",
  enrolment: "/enrolment",
  promotion: "/promotion",
  transfer: "/transfer",
  inactive: "/inactive",
  alumni: "/alumni",
  settings: "/settings",
};

function replaceBrowserUrl(urlPath: string): void {
  if (typeof window === "undefined") return;
  if (window.location.pathname !== urlPath) {
    window.history.replaceState(window.history.state, "", urlPath);
  }
}

export function SchoolAcademicsHubClient({
  school,
  user,
  initialModule,
  academicsData,
  teachersData,
  studentsData,
  parentsData,
}: {
  school: SchoolShellSchool;
  user: SchoolShellUser;
  initialModule: AcademicsHubModule;
  academicsData?: {
    snapshot: AcademicWorkspaceSnapshot;
    initialSection: AcademicNavSection;
    permissions: {
      canWrite: boolean;
      canManageSettings: boolean;
    };
  } | null;
  teachersData?: {
    snapshot: TeacherWorkspaceSnapshot;
    analytics: TeacherDashboardAnalytics;
    initialSection: TeacherNavSection;
    initialTeacherId?: string | null;
    permissions: {
      canWrite: boolean;
      canAssign: boolean;
      canPortal: boolean;
      canExport: boolean;
    };
  } | null;
  studentsData?: {
    snapshot: StudentWorkspaceSnapshot;
    analytics: StudentDashboardAnalytics;
    initialSection: StudentNavSection;
    initialStudentId?: string | null;
    permissions: {
      canCreate: boolean;
      canEdit: boolean;
      canPromote: boolean;
      canTransfer: boolean;
      canExport: boolean;
      canManageSettings: boolean;
    };
  } | null;
  parentsData?: {
    snapshot: ParentWorkspaceSnapshot;
    analytics: ParentDashboardAnalytics;
    initialSection: ParentNavSection;
    initialGuardianId?: string | null;
    permissions: {
      canWrite: boolean;
      canLink: boolean;
      canPortal: boolean;
      canCommunicate: boolean;
      canExport: boolean;
    };
  } | null;
}) {
  const [activeModule, setActiveModule] = useState<AcademicsHubModule>(initialModule);
  const [academicSection, setAcademicSection] = useState<AcademicNavSection>(
    academicsData?.initialSection ?? "explorer",
  );
  const [teacherSection, setTeacherSection] = useState<TeacherNavSection>(
    teachersData?.initialSection ?? "directory",
  );
  const [studentSection, setStudentSection] = useState<StudentNavSection>(
    studentsData?.initialSection ?? "dashboard",
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    studentsData?.initialStudentId ?? null,
  );
  const [parentSection, setParentSection] = useState<ParentNavSection>(
    parentsData?.initialSection === "households"
      ? "directory"
      : (parentsData?.initialSection ?? "directory"),
  );
  const [selectedGuardianId, setSelectedGuardianId] = useState<string | null>(
    parentsData?.initialGuardianId ?? null,
  );

  const encodedSlug = encodeURIComponent(school.slug);

  const buildModuleUrl = useCallback(
    (
      mod: AcademicsHubModule,
      overrides?: {
        academicSec?: AcademicNavSection;
        teacherSec?: TeacherNavSection;
        studentSec?: StudentNavSection;
        studentId?: string | null;
        parentSec?: ParentNavSection;
        guardianId?: string | null;
      },
    ): string => {
      if (mod === "academics") {
        const sec = overrides?.academicSec ?? academicSection;
        return sec === "explorer"
          ? `/${encodedSlug}/academics`
          : `/${encodedSlug}/academics/${sec}`;
      }
      if (mod === "teachers") {
        const sec = overrides?.teacherSec ?? teacherSection;
        return sec === "directory"
          ? `/${encodedSlug}/teachers`
          : `/${encodedSlug}/teachers/${sec}`;
      }
      if (mod === "students") {
        const sec = overrides?.studentSec ?? studentSection;
        const sId = overrides?.studentId !== undefined ? overrides.studentId : selectedStudentId;
        if (sec === "profile" && sId) {
          return `/${encodedSlug}/students/profile/${encodeURIComponent(sId)}`;
        }
        return `/${encodedSlug}/students${STUDENT_SECTION_PATH_MAP[sec]}`;
      }
      const pSec = overrides?.parentSec ?? parentSection;
      const gId = overrides?.guardianId !== undefined ? overrides.guardianId : selectedGuardianId;
      if (pSec === "profile" && gId) {
        return `/${encodedSlug}/parents/${encodeURIComponent(gId)}`;
      }
      return pSec === "directory"
        ? `/${encodedSlug}/parents`
        : `/${encodedSlug}/parents/${pSec}`;
    },
    [
      academicSection,
      encodedSlug,
      parentSection,
      selectedGuardianId,
      selectedStudentId,
      studentSection,
      teacherSection,
    ],
  );

  const handleSelectAcademicsNav = useCallback(
    (mod: AcademicsHubModule) => {
      setActiveModule(mod);
      replaceBrowserUrl(buildModuleUrl(mod));
    },
    [buildModuleUrl],
  );

  // Keep state aligned on browser back/forward
  useEffect(() => {
    const onPopState = () => {
      if (typeof window === "undefined") return;
      const parts = window.location.pathname.split("/").filter(Boolean);
      const area = parts[1];
      if (area === "academics") setActiveModule("academics");
      else if (area === "teachers") setActiveModule("teachers");
      else if (area === "students") setActiveModule("students");
      else if (area === "parents") setActiveModule("parents");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  return (
    <SchoolWorkspaceShell
      school={school}
      user={user}
      activeNav={activeModule}
      activeAcademicSection={academicSection}
      activeStudentSection={studentSection}
      activeParentSection={parentSection}
      onSelectAcademicsNav={handleSelectAcademicsNav}
    >
      {activeModule === "academics" &&
        (academicsData ? (
          <AcademicsManagementWorkspace
            initialSnapshot={academicsData.snapshot}
            initialSection={academicSection}
            permissions={academicsData.permissions}
            onNavigateSection={(sec) => {
              setAcademicSection(sec);
              replaceBrowserUrl(buildModuleUrl("academics", { academicSec: sec }));
            }}
          />
        ) : (
          <RestrictedModuleCard
            title="Academics Access Restricted"
            roleLabel={user.displayRole}
            schoolName={school.name}
          />
        ))}

      {activeModule === "teachers" &&
        (teachersData ? (
          <TeachersManagementWorkspace
            initialSnapshot={teachersData.snapshot}
            initialAnalytics={teachersData.analytics}
            initialSection={teacherSection}
            initialTeacherId={teachersData.initialTeacherId}
            permissions={teachersData.permissions}
            onSectionChange={(sec) => setTeacherSection(sec)}
          />
        ) : (
          <RestrictedModuleCard
            title="Teachers Access Restricted"
            roleLabel={user.displayRole}
            schoolName={school.name}
          />
        ))}

      {activeModule === "students" &&
        (studentsData ? (
          <StudentManagementWorkspace
            mode="school"
            schoolId={school.id}
            initialSnapshot={studentsData.snapshot}
            initialAnalytics={studentsData.analytics}
            initialSection={studentSection}
            initialStudentId={selectedStudentId}
            permissions={studentsData.permissions}
            sectionHrefBuilder={(sec, sId) =>
              buildModuleUrl("students", { studentSec: sec, studentId: sId ?? null })
            }
            onSelectedStudentUrlChange={(sec, sId) => {
              setStudentSection(sec);
              setSelectedStudentId(sId ?? null);
              replaceBrowserUrl(
                buildModuleUrl("students", { studentSec: sec, studentId: sId ?? null }),
              );
            }}
          />
        ) : (
          <RestrictedModuleCard
            title="Students Access Restricted"
            roleLabel={user.displayRole}
            schoolName={school.name}
          />
        ))}

      {activeModule === "parents" &&
        (parentsData ? (
          <ParentsManagementWorkspace
            mode="school"
            schoolId={school.id}
            initialSnapshot={parentsData.snapshot}
            initialAnalytics={parentsData.analytics}
            initialSection={parentSection}
            initialGuardianId={selectedGuardianId}
            permissions={parentsData.permissions}
            onNavigateSection={(sec, gId) => {
              const cleanSec = sec === "households" ? "directory" : sec;
              setParentSection(cleanSec);
              setSelectedGuardianId(gId ?? null);
              replaceBrowserUrl(
                buildModuleUrl("parents", { parentSec: cleanSec, guardianId: gId ?? null }),
              );
            }}
          />
        ) : (
          <RestrictedModuleCard
            title="Parents & Guardians Access Restricted"
            roleLabel={user.displayRole}
            schoolName={school.name}
          />
        ))}
    </SchoolWorkspaceShell>
  );
}

function RestrictedModuleCard({
  title,
  roleLabel,
  schoolName,
}: {
  title: string;
  roleLabel: string;
  schoolName: string;
}) {
  return (
    <div className="mx-auto max-w-lg rounded-[22px] border border-rose-200 bg-white p-8 text-center shadow-xs space-y-3 dark:border-rose-800/70 dark:bg-[#141731]">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">{title}</h1>
      <p className="text-xs text-[#4D5072] leading-relaxed dark:text-[#9DA6CC]">
        Your current role ({roleLabel}) does not have permission to view this section for {schoolName}.
      </p>
    </div>
  );
}
