"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import {
  SchoolWorkspaceShell,
  type SchoolShellSchool,
  type SchoolShellUser,
} from "@/modules/school/components/school-workspace-shell";
import { Skeleton } from "@/components/ui/skeleton";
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
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";

export type AcademicsHubModule = "academics" | "teachers" | "students" | "parents";

interface AcademicsModulePermissions {
  academics: { canWrite: boolean; canManageSettings: boolean } | null;
  teachers: {
    canWrite: boolean;
    canAssign: boolean;
    canPortal: boolean;
    canExport: boolean;
  } | null;
  students: {
    canCreate: boolean;
    canEdit: boolean;
    canMarkAttendance?: boolean;
    canPromote: boolean;
    canTransfer: boolean;
    canExport: boolean;
    canManageSettings: boolean;
  } | null;
  parents: {
    canWrite: boolean;
    canLink: boolean;
    canPortal: boolean;
    canCommunicate: boolean;
    canExport: boolean;
  } | null;
}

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

/**
 * Uses clean `null` history state so Next.js 15 App Router does not revert or ignore
 * cross-route URL transitions using stale internal __PRIVATE_NEXTJS_INTERNALS_TREE state.
 */
function syncBrowserUrl(urlPath: string, mode: "push" | "replace" = "push"): void {
  if (typeof window === "undefined") return;
  const current = `${window.location.pathname}${window.location.search}`;
  if (current !== urlPath) {
    if (mode === "push") {
      window.history.pushState(null, "", urlPath);
    } else {
      window.history.replaceState(null, "", urlPath);
    }
  }
}

export function SchoolAcademicsHubClient({
  school,
  user,
  entitlements,
  initialModule,
  modulePermissions,
  initialSections,
  academicsData = null,
  teachersData = null,
  studentsData = null,
  parentsData = null,
}: {
  school: SchoolShellSchool;
  user: SchoolShellUser;
  entitlements?: EffectiveTenantEntitlements;
  initialModule: AcademicsHubModule;
  modulePermissions?: AcademicsModulePermissions;
  initialSections?: {
    academicSection?: AcademicNavSection;
    teacherSection?: TeacherNavSection;
    teacherId?: string | null;
    studentSection?: StudentNavSection;
    studentId?: string | null;
    parentSection?: ParentNavSection;
    guardianId?: string | null;
  };
  academicsData?: {
    snapshot: AcademicWorkspaceSnapshot;
    initialSection: AcademicNavSection;
    permissions: NonNullable<AcademicsModulePermissions["academics"]>;
  } | null;
  teachersData?: {
    snapshot: TeacherWorkspaceSnapshot;
    analytics: TeacherDashboardAnalytics;
    initialSection: TeacherNavSection;
    initialTeacherId?: string | null;
    permissions: NonNullable<AcademicsModulePermissions["teachers"]>;
  } | null;
  studentsData?: {
    snapshot: StudentWorkspaceSnapshot;
    analytics: StudentDashboardAnalytics;
    initialSection: StudentNavSection;
    initialStudentId?: string | null;
    permissions: NonNullable<AcademicsModulePermissions["students"]>;
  } | null;
  parentsData?: {
    snapshot: ParentWorkspaceSnapshot;
    analytics: ParentDashboardAnalytics;
    initialSection: ParentNavSection;
    initialGuardianId?: string | null;
    permissions: NonNullable<AcademicsModulePermissions["parents"]>;
  } | null;
}) {
  const perms: AcademicsModulePermissions = {
    academics: modulePermissions?.academics ?? academicsData?.permissions ?? null,
    teachers: modulePermissions?.teachers ?? teachersData?.permissions ?? null,
    students: modulePermissions?.students ?? studentsData?.permissions ?? null,
    parents: modulePermissions?.parents ?? parentsData?.permissions ?? null,
  };

  const [activeModule, setActiveModule] = useState<AcademicsHubModule>(initialModule);
  const [academicSection, setAcademicSection] = useState<AcademicNavSection>(
    initialSections?.academicSection ?? academicsData?.initialSection ?? "overview",
  );
  const [teacherSection, setTeacherSection] = useState<TeacherNavSection>(
    initialSections?.teacherSection ?? teachersData?.initialSection ?? "directory",
  );
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(
    initialSections?.teacherId ?? teachersData?.initialTeacherId ?? null,
  );
  const [studentSection, setStudentSection] = useState<StudentNavSection>(
    initialSections?.studentSection ?? studentsData?.initialSection ?? "dashboard",
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    initialSections?.studentId ?? studentsData?.initialStudentId ?? null,
  );
  const [parentSection, setParentSection] = useState<ParentNavSection>(
    (initialSections?.parentSection ?? parentsData?.initialSection) === "households"
      ? "directory"
      : (initialSections?.parentSection ?? parentsData?.initialSection ?? "directory"),
  );
  const [selectedGuardianId, setSelectedGuardianId] = useState<string | null>(
    initialSections?.guardianId ?? parentsData?.initialGuardianId ?? null,
  );

  // Client cache for peer modules so initial SSR loads 1 module fast and switching stays instant
  const [academicsLoaded, setAcademicsLoaded] = useState(academicsData ?? null);
  const [teachersLoaded, setTeachersLoaded] = useState(teachersData ?? null);
  const [studentsLoaded, setStudentsLoaded] = useState(studentsData ?? null);
  const [parentsLoaded, setParentsLoaded] = useState(parentsData ?? null);
  const [loadingMod, setLoadingMod] = useState<AcademicsHubModule | null>(null);
  const [loadErrors, setLoadErrors] = useState<Partial<Record<AcademicsHubModule, string>>>({});
  const inFlightModRef = useRef<Partial<Record<AcademicsHubModule, Promise<void>>>>({});

  const encodedSlug = encodeURIComponent(school.slug);

  const buildModuleUrl = useCallback(
    (
      mod: AcademicsHubModule,
      overrides?: {
        academicSec?: AcademicNavSection;
        teacherSec?: TeacherNavSection;
        teacherId?: string | null;
        studentSec?: StudentNavSection;
        studentId?: string | null;
        parentSec?: ParentNavSection;
        guardianId?: string | null;
      },
    ): string => {
      if (mod === "academics") {
        const sec = overrides?.academicSec ?? academicSection;
        return sec === "overview" || sec === "explorer"
          ? `/${encodedSlug}/academics`
          : `/${encodedSlug}/academics/${sec}`;
      }
      if (mod === "teachers") {
        const sec = overrides?.teacherSec ?? teacherSection;
        const tId = overrides?.teacherId !== undefined ? overrides.teacherId : selectedTeacherId;
        if (sec === "profile" && tId) {
          return `/${encodedSlug}/teachers/${encodeURIComponent(tId)}`;
        }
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
      selectedTeacherId,
      studentSection,
      teacherSection,
    ],
  );

  const ensureModuleLoaded = useCallback(
    async (mod: AcademicsHubModule, showSpinner: boolean): Promise<void> => {
      if (mod === "academics" && (academicsLoaded || !perms.academics)) return;
      if (mod === "teachers" && (teachersLoaded || !perms.teachers)) return;
      if (mod === "students" && (studentsLoaded || !perms.students)) return;
      if (mod === "parents" && (parentsLoaded || !perms.parents)) return;

      const existing = inFlightModRef.current[mod];
      if (existing) {
        if (showSpinner) setLoadingMod(mod);
        return existing;
      }

      if (showSpinner) setLoadingMod(mod);
      setLoadErrors((prev) => ({ ...prev, [mod]: undefined }));

      const task = (async () => {
        try {
          if (mod === "academics" && perms.academics) {
            const res = await fetch("/api/school/academics");
            const data = await res.json();
            if (!res.ok || !data?.snapshot) {
              throw new Error(data?.error?.message || data?.error || "Failed to load Academics.");
            }
            setAcademicsLoaded({
              snapshot: data.snapshot as AcademicWorkspaceSnapshot,
              initialSection: academicSection,
              permissions: perms.academics,
            });
          } else if (mod === "teachers" && perms.teachers) {
            const res = await fetch("/api/school/teachers?pageSize=100");
            const data = await res.json();
            if (!res.ok || !data?.snapshot) {
              throw new Error(data?.error?.message || data?.error || "Failed to load Teachers.");
            }
            setTeachersLoaded({
              snapshot: data.snapshot as TeacherWorkspaceSnapshot,
              analytics: data.analytics as TeacherDashboardAnalytics,
              initialSection: teacherSection,
              initialTeacherId: selectedTeacherId,
              permissions: perms.teachers,
            });
          } else if (mod === "students" && perms.students) {
            const res = await fetch("/api/school/students/overview");
            const data = await res.json();
            if (!res.ok || !data?.snapshot) {
              throw new Error(data?.error?.message || data?.error || "Failed to load Students.");
            }
            setStudentsLoaded({
              snapshot: data.snapshot as StudentWorkspaceSnapshot,
              analytics: data.analytics as StudentDashboardAnalytics,
              initialSection: studentSection,
              initialStudentId: selectedStudentId,
              permissions: perms.students,
            });
          } else if (mod === "parents" && perms.parents) {
            const res = await fetch("/api/school/parents?pageSize=100");
            const data = await res.json();
            if (!res.ok || !data?.snapshot) {
              throw new Error(
                data?.error?.message || data?.error || "Failed to load Parents & Guardians.",
              );
            }
            setParentsLoaded({
              snapshot: data.snapshot as ParentWorkspaceSnapshot,
              analytics: data.analytics as ParentDashboardAnalytics,
              initialSection: parentSection,
              initialGuardianId: selectedGuardianId,
              permissions: perms.parents,
            });
          }
        } catch (err) {
          setLoadErrors((prev) => ({
            ...prev,
            [mod]: err instanceof Error ? err.message : "Unable to load workspace module.",
          }));
        } finally {
          delete inFlightModRef.current[mod];
          setLoadingMod((cur) => (cur === mod ? null : cur));
        }
      })();

      inFlightModRef.current[mod] = task;
      return task;
    },
    [
      academicSection,
      academicsLoaded,
      parentSection,
      parentsLoaded,
      perms.academics,
      perms.parents,
      perms.students,
      perms.teachers,
      selectedGuardianId,
      selectedStudentId,
      selectedTeacherId,
      studentSection,
      studentsLoaded,
      teacherSection,
      teachersLoaded,
    ],
  );

  const handleSelectAcademicsNav = useCallback(
    (mod: AcademicsHubModule) => {
      setActiveModule(mod);
      syncBrowserUrl(buildModuleUrl(mod), "push");
      void ensureModuleLoaded(mod, true);
    },
    [buildModuleUrl, ensureModuleLoaded],
  );

  const handlePrefetchAcademicsNav = useCallback(
    (mod: AcademicsHubModule) => {
      void ensureModuleLoaded(mod, false);
    },
    [ensureModuleLoaded],
  );

  // Restore active module & sub-section on Browser Back/Forward
  useEffect(() => {
    const onPopState = () => {
      if (typeof window === "undefined") return;
      const parts = window.location.pathname.split("/").filter(Boolean);
      const area = parts[1];
      const sub = parts[2];
      const subId = parts[3] ?? null;

      if (area === "academics") {
        setActiveModule("academics");
        if (
          sub === "years" ||
          sub === "classes" ||
          sub === "subjects" ||
          sub === "assignments" ||
          sub === "sections" ||
          sub === "timetable" ||
          sub === "calendar" ||
          sub === "events"
        ) {
          setAcademicSection(sub);
        } else {
          setAcademicSection("overview");
        }
        void ensureModuleLoaded("academics", true);
      } else if (area === "teachers") {
        if (sub === "new") return;
        setActiveModule("teachers");
        if (sub === "assignments" || sub === "workload") {
          setTeacherSection(sub);
          setSelectedTeacherId(null);
        } else if (sub) {
          setTeacherSection("profile");
          setSelectedTeacherId(sub);
        } else {
          setTeacherSection("directory");
          setSelectedTeacherId(null);
        }
        void ensureModuleLoaded("teachers", true);
      } else if (area === "students") {
        setActiveModule("students");
        if (sub === "profile") {
          setStudentSection("profile");
          setSelectedStudentId(subId);
        } else if (
          sub === "list" ||
          sub === "enrolment" ||
          sub === "promotion" ||
          sub === "transfer" ||
          sub === "inactive" ||
          sub === "alumni" ||
          sub === "settings"
        ) {
          setStudentSection(sub);
        } else {
          setStudentSection("dashboard");
        }
        void ensureModuleLoaded("students", true);
      } else if (area === "parents") {
        setActiveModule("parents");
        if (sub === "communications" || sub === "portal") {
          setParentSection(sub);
          setSelectedGuardianId(null);
        } else if (sub === "households") {
          setParentSection("directory");
          setSelectedGuardianId(null);
        } else if (sub) {
          setParentSection("profile");
          setSelectedGuardianId(sub);
        } else {
          setParentSection("directory");
          setSelectedGuardianId(null);
        }
        void ensureModuleLoaded("parents", true);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [ensureModuleLoaded]);

  const activePermission = perms[activeModule];
  const activeError = loadErrors[activeModule];

  return (
    <SchoolWorkspaceShell
      school={school}
      user={user}
      activeNav={activeModule}
      activeAcademicSection={academicSection}
      activeStudentSection={studentSection}
      activeParentSection={parentSection}
      onSelectAcademicsNav={handleSelectAcademicsNav}
      onPrefetchAcademicsNav={handlePrefetchAcademicsNav}
      onSelectAcademicSection={(sec) => {
        setActiveModule("academics");
        setAcademicSection(sec);
        syncBrowserUrl(buildModuleUrl("academics", { academicSec: sec }), "push");
        void ensureModuleLoaded("academics", true);
      }}
    >
      {/* Keep already-loaded workspaces mounted (CSS hidden) so switching tabs preserves state & renders in 0ms */}
      {academicsLoaded && (
        <div className={activeModule === "academics" ? "" : "hidden"}>
          <AcademicsManagementWorkspace
            initialSnapshot={academicsLoaded.snapshot}
            initialSection={academicSection}
            permissions={academicsLoaded.permissions}
            entitlements={entitlements}
            onNavigateSection={(sec) => {
              setAcademicSection(sec);
              syncBrowserUrl(buildModuleUrl("academics", { academicSec: sec }), "replace");
            }}
          />
        </div>
      )}

      {teachersLoaded && (
        <div className={activeModule === "teachers" ? "" : "hidden"}>
          <TeachersManagementWorkspace
            initialSnapshot={teachersLoaded.snapshot}
            initialAnalytics={teachersLoaded.analytics}
            initialSection={teacherSection}
            initialTeacherId={selectedTeacherId}
            permissions={teachersLoaded.permissions}
            onSectionChange={(sec) => setTeacherSection(sec)}
          />
        </div>
      )}

      {studentsLoaded && (
        <div className={activeModule === "students" ? "" : "hidden"}>
          <StudentManagementWorkspace
            mode="school"
            schoolId={school.id}
            schoolSlug={school.slug}
            entitlements={entitlements}
            initialSnapshot={studentsLoaded.snapshot}
            initialAnalytics={studentsLoaded.analytics}
            initialSection={studentSection}
            initialStudentId={selectedStudentId}
            permissions={studentsLoaded.permissions}
            sectionHrefBuilder={(sec, sId) =>
              buildModuleUrl("students", { studentSec: sec, studentId: sId ?? null })
            }
            onSelectedStudentUrlChange={(sec, sId) => {
              setStudentSection(sec);
              setSelectedStudentId(sId ?? null);
              syncBrowserUrl(
                buildModuleUrl("students", { studentSec: sec, studentId: sId ?? null }),
                "push",
              );
            }}
          />
        </div>
      )}

      {parentsLoaded && (
        <div className={activeModule === "parents" ? "" : "hidden"}>
          <ParentsManagementWorkspace
            mode="school"
            schoolId={school.id}
            schoolSlug={school.slug}
            schoolCode={school.uniqueId || school.slug}
            initialSnapshot={parentsLoaded.snapshot}
            initialAnalytics={parentsLoaded.analytics}
            initialSection={parentSection}
            initialGuardianId={selectedGuardianId}
            permissions={parentsLoaded.permissions}
            onNavigateSection={(sec, gId) => {
              const cleanSec = sec === "households" ? "directory" : sec;
              setParentSection(cleanSec);
              setSelectedGuardianId(gId ?? null);
              syncBrowserUrl(
                buildModuleUrl("parents", { parentSec: cleanSec, guardianId: gId ?? null }),
                "push",
              );
            }}
          />
        </div>
      )}

      {!activePermission && (
        <RestrictedModuleCard
          title={
            activeModule === "academics"
              ? "Academics Access Restricted"
              : activeModule === "teachers"
                ? "Teachers Access Restricted"
                : activeModule === "students"
                  ? "Students Access Restricted"
                  : "Parents & Guardians Access Restricted"
          }
          roleLabel={user.displayRole}
          schoolName={school.name}
        />
      )}

      {activePermission &&
        ((activeModule === "academics" && !academicsLoaded) ||
          (activeModule === "teachers" && !teachersLoaded) ||
          (activeModule === "students" && !studentsLoaded) ||
          (activeModule === "parents" && !parentsLoaded)) &&
        (activeError && loadingMod !== activeModule ? (
          <div className="mx-auto max-w-lg rounded-[20px] border border-rose-200 bg-white p-4 text-center shadow-xs space-y-3 dark:border-rose-800/60 dark:bg-[#0F172A]">
            <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">{activeError}</p>
            <button
              type="button"
              onClick={() => void ensureModuleLoaded(activeModule, true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : (
          <AcademicsContentSkeleton />
        ))}
    </SchoolWorkspaceShell>
  );
}

function AcademicsContentSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading module content"
      className="space-y-4"
    >
      <div className="space-y-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 space-y-3 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85"
          >
            <Skeleton className="h-9 w-9 rounded-xl bg-[#F6F2FF] dark:bg-[#1D1538]" />
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-16" />
          </div>
        ))}
      </div>
      <div className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 space-y-3 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
      </div>
    </div>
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
    <div className="mx-auto max-w-lg rounded-[22px] border border-rose-200 bg-white p-4 text-center shadow-xs space-y-3 dark:border-rose-800/70 dark:bg-[#0F172A]">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{title}</h1>
      <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
        Your current role ({roleLabel}) does not have permission to view this section for {schoolName}.
      </p>
    </div>
  );
}
