import type {
  TeacherDashboardAnalytics,
  TeacherFilterParams,
  TeacherLifecycleStatus,
  TeacherPortalStatus,
  TeacherRecord,
  TeacherSortField,
} from "./types";

export function sanitizeTeacherCsvCell(
  value: string | number | boolean | null | undefined,
): string {
  const str = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function parseTeacherFiltersFromUrl(url: URL): TeacherFilterParams {
  const sp = url.searchParams;
  const page = Number(sp.get("page") || "1");
  const pageSize = Number(sp.get("pageSize") || "10");
  const statusRaw = (sp.get("status") || "ALL").toUpperCase();
  const portalRaw = (sp.get("portalStatus") || "ALL").toUpperCase();
  const sortRaw = (sp.get("sortBy") || "fullName") as TeacherSortField;
  const dirRaw = sp.get("sortDir") === "desc" ? "desc" : "asc";

  const validStatus = new Set(["ALL", "ACTIVE", "ON_LEAVE", "INACTIVE", "ARCHIVED"]);
  const validPortal = new Set(["ALL", "NOT_INVITED", "INVITED", "ACTIVE", "SUSPENDED"]);
  const validSorts = new Set([
    "fullName",
    "employeeCode",
    "department",
    "weeklyLoadPeriods",
    "status",
    "createdAt",
  ]);

  return {
    search: sp.get("search")?.trim() || undefined,
    department: sp.get("department")?.trim() || "ALL",
    status: (validStatus.has(statusRaw) ? statusRaw : "ALL") as
      | "ALL"
      | TeacherLifecycleStatus,
    portalStatus: (validPortal.has(portalRaw) ? portalRaw : "ALL") as
      | "ALL"
      | TeacherPortalStatus,
    classTeacherOnly: sp.get("classTeacherOnly") === "true",
    sortBy: validSorts.has(sortRaw) ? sortRaw : "fullName",
    sortDir: dirRaw,
    page: Number.isFinite(page) && page > 0 ? Math.floor(page) : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? Math.min(100, Math.floor(pageSize)) : 10,
  };
}

export function filterAndSortTeachers(
  teachers: TeacherRecord[],
  filters?: TeacherFilterParams,
): TeacherRecord[] {
  const f = filters ?? {};
  const q = f.search?.toLowerCase() ?? "";

  const filtered = teachers.filter((t) => {
    if (f.status && f.status !== "ALL" && t.status !== f.status) return false;
    if (f.portalStatus && f.portalStatus !== "ALL" && t.portalStatus !== f.portalStatus) {
      return false;
    }
    if (
      f.department &&
      f.department !== "ALL" &&
      t.department.toLowerCase() !== f.department.toLowerCase()
    ) {
      return false;
    }
    if (f.classTeacherOnly && !t.allocations.some((a) => a.isClassTeacher)) {
      return false;
    }
    if (q) {
      const allocText = t.allocations
        .map((a) => `${a.className} ${a.sectionName} ${a.subjectName ?? ""}`)
        .join(" ");
      const hay = `${t.fullName} ${t.employeeCode} ${t.phone} ${t.email ?? ""} ${t.department} ${t.designation} ${t.subjects.join(" ")} ${allocText}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sortBy = f.sortBy ?? "fullName";
  const mult = f.sortDir === "desc" ? -1 : 1;

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case "employeeCode":
        return a.employeeCode.localeCompare(b.employeeCode) * mult;
      case "department":
        return a.department.localeCompare(b.department) * mult;
      case "weeklyLoadPeriods":
        return (a.weeklyLoadPeriods - b.weeklyLoadPeriods) * mult;
      case "status":
        return a.status.localeCompare(b.status) * mult;
      case "createdAt":
        return a.createdAt.localeCompare(b.createdAt) * mult;
      case "fullName":
      default:
        return a.fullName.localeCompare(b.fullName) * mult;
    }
  });
}

const DEPT_PALETTE = [
  "#7A38E5",
  "#10B981",
  "#0EA5E9",
  "#F59E0B",
  "#EC4899",
  "#4666E5",
];

export function computeTeacherAnalytics(teachers: TeacherRecord[]): TeacherDashboardAnalytics {
  const totalTeachers = teachers.length;
  const activeTeachers = teachers.filter((t) => t.status === "ACTIVE").length;
  const onLeaveCount = teachers.filter((t) => t.status === "ON_LEAVE").length;
  const classTeachersCount = teachers.filter((t) =>
    t.allocations.some((a) => a.isClassTeacher),
  ).length;
  const portalActivated = teachers.filter((t) => t.portalStatus === "ACTIVE").length;
  const portalActivationPct =
    totalTeachers > 0 ? Math.round((portalActivated / totalTeachers) * 100) : 0;

  let totalAllocatedPeriods = 0;
  const deptMap = new Map<string, { count: number; periods: number }>();

  for (const t of teachers) {
    const teacherPeriods =
      t.allocations.length > 0
        ? t.allocations.reduce((acc, a) => acc + a.weeklyPeriods, 0)
        : t.weeklyLoadPeriods;
    totalAllocatedPeriods += teacherPeriods;
    const dept = t.department || "General";
    const entry = deptMap.get(dept) ?? { count: 0, periods: 0 };
    entry.count += 1;
    entry.periods += teacherPeriods;
    deptMap.set(dept, entry);
  }

  const avgWeeklyPeriods =
    totalTeachers > 0 ? Math.round(totalAllocatedPeriods / totalTeachers) : 0;

  const departmentSlices = Array.from(deptMap.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 6)
    .map(([label, d], idx) => ({
      label,
      count: d.count,
      percentage: totalTeachers > 0 ? Math.round((d.count / totalTeachers) * 100) : 0,
      color: DEPT_PALETTE[idx % DEPT_PALETTE.length]!,
    }));

  const portalOrder: Array<{ key: TeacherPortalStatus; label: string; color: string }> = [
    { key: "ACTIVE", label: "Active Portal", color: "#10B981" },
    { key: "INVITED", label: "Invited", color: "#7A38E5" },
    { key: "NOT_INVITED", label: "Not Invited", color: "#94A3B8" },
    { key: "SUSPENDED", label: "Suspended", color: "#F43F5E" },
  ];
  const portalSlices = portalOrder.map((p) => {
    const count = teachers.filter((t) => t.portalStatus === p.key).length;
    return {
      label: p.label,
      count,
      percentage: totalTeachers > 0 ? Math.round((count / totalTeachers) * 100) : 0,
      color: p.color,
    };
  });

  const departmentWorkload = Array.from(deptMap.entries()).map(([department, d]) => ({
    department,
    teacherCount: d.count,
    totalPeriods: d.periods,
    avgPeriods: d.count > 0 ? Math.round(d.periods / d.count) : 0,
  }));

  return {
    kpis: {
      totalTeachers,
      activeTeachers,
      onLeaveCount,
      classTeachersCount,
      avgWeeklyPeriods,
      portalActivated,
      portalActivationPct,
    },
    departmentSlices,
    portalSlices,
    departmentWorkload,
  };
}
