import type {
  StaffAttendanceEntry,
  StaffCategory,
  StaffDashboardAnalytics,
  StaffFilterParams,
  StaffLeaveRequestRecord,
  StaffLifecycleStatus,
  StaffMemberRecord,
  StaffPortalStatus,
  StaffSortField,
  PayrollRunRecord,
} from "./types";

const CATEGORY_COLORS: Record<StaffCategory, string> = {
  TEACHING: "#663CF6",
  ADMIN: "#0EA5E9",
  FINANCE: "#10B981",
  OPERATIONS: "#F59E0B",
  TRANSPORT: "#EC4899",
  LIBRARY: "#8B5CF6",
  LAB: "#14B8A6",
  MEDICAL: "#EF4444",
  SUPPORT: "#64748B",
};

const PORTAL_COLORS: Record<StaffPortalStatus, string> = {
  ACTIVE: "#10B981",
  INVITED: "#F59E0B",
  NOT_INVITED: "#94A3B8",
  SUSPENDED: "#EF4444",
};

export function sanitizeStaffCsvCell(
  value: string | number | boolean | null | undefined,
): string {
  const str = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function formatPaiseToInr(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

export function parseStaffFiltersFromUrl(url: URL): StaffFilterParams {
  const sp = url.searchParams;
  const page = Number(sp.get("page") || "1");
  const pageSize = Number(sp.get("pageSize") || "12");
  const catRaw = (sp.get("category") || "ALL").toUpperCase();
  const statusRaw = (sp.get("status") || "ALL").toUpperCase();
  const portalRaw = (sp.get("portalStatus") || "ALL").toUpperCase();
  const sortRaw = (sp.get("sortBy") || "fullName") as StaffSortField;
  const dirRaw = sp.get("sortDir") === "desc" ? "desc" : "asc";

  const validCats = new Set([
    "ALL",
    "TEACHING",
    "ADMIN",
    "FINANCE",
    "OPERATIONS",
    "TRANSPORT",
    "LIBRARY",
    "LAB",
    "MEDICAL",
    "SUPPORT",
  ]);
  const validStatus = new Set([
    "ALL",
    "ACTIVE",
    "ON_LEAVE",
    "INACTIVE",
    "RESIGNED",
    "TERMINATED",
    "RETIRED",
    "ARCHIVED",
  ]);
  const validPortal = new Set(["ALL", "NOT_INVITED", "INVITED", "ACTIVE", "SUSPENDED"]);
  const validSorts = new Set([
    "fullName",
    "employeeCode",
    "staffCategory",
    "department",
    "status",
    "createdAt",
  ]);

  return {
    search: sp.get("search")?.trim() || undefined,
    category: (validCats.has(catRaw) ? catRaw : "ALL") as "ALL" | StaffCategory,
    branchId: sp.get("branchId")?.trim() || "ALL",
    department: sp.get("department")?.trim() || "ALL",
    status: (validStatus.has(statusRaw) ? statusRaw : "ALL") as
      | "ALL"
      | StaffLifecycleStatus,
    portalStatus: (validPortal.has(portalRaw) ? portalRaw : "ALL") as
      | "ALL"
      | StaffPortalStatus,
    sortBy: validSorts.has(sortRaw) ? sortRaw : "fullName",
    sortDir: dirRaw,
    page: Number.isFinite(page) && page > 0 ? Math.floor(page) : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? Math.min(100, Math.floor(pageSize)) : 12,
  };
}

export function filterAndSortStaff(
  staff: StaffMemberRecord[],
  filters?: StaffFilterParams,
): StaffMemberRecord[] {
  const f = filters ?? {};
  const q = f.search?.toLowerCase() ?? "";

  const filtered = staff.filter((s) => {
    if (f.category && f.category !== "ALL" && s.staffCategory !== f.category) return false;
    if (f.branchId && f.branchId !== "ALL" && s.branchId !== f.branchId) return false;
    if (f.status && f.status !== "ALL" && s.status !== f.status) return false;
    if (f.portalStatus && f.portalStatus !== "ALL" && s.portalStatus !== f.portalStatus) {
      return false;
    }
    if (
      f.department &&
      f.department !== "ALL" &&
      s.department.toLowerCase() !== f.department.toLowerCase()
    ) {
      return false;
    }
    if (q) {
      const hay = `${s.fullName} ${s.employeeCode} ${s.phone} ${s.email ?? ""} ${s.department} ${s.designation} ${s.staffCategory}`.toLowerCase();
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
      case "staffCategory":
        return a.staffCategory.localeCompare(b.staffCategory) * mult;
      case "department":
        return a.department.localeCompare(b.department) * mult;
      case "status":
        return a.status.localeCompare(b.status) * mult;
      case "createdAt":
        return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * mult;
      case "fullName":
      default:
        return a.fullName.localeCompare(b.fullName) * mult;
    }
  });
}

export function computeStaffAnalytics(params: {
  staff: StaffMemberRecord[];
  directoryTotal?: number;
  maxStaffLimit: number;
  todayAttendance?: StaffAttendanceEntry[];
  leaveRequests?: StaffLeaveRequestRecord[];
  payrollRuns?: PayrollRunRecord[];
  openTasksCount?: number;
  trainingRecordsCount?: number;
}): StaffDashboardAnalytics {
  const {
    staff,
    directoryTotal,
    maxStaffLimit,
    todayAttendance = [],
    leaveRequests = [],
    payrollRuns = [],
    openTasksCount = 0,
    trainingRecordsCount = 0,
  } = params;

  const totalStaff = directoryTotal ?? staff.length;
  const activeList = staff.filter((s) => s.status === "ACTIVE");
  const activeStaff = activeList.length;
  const onLeaveCount = staff.filter((s) => s.status === "ON_LEAVE").length;
  const quotaUsedPct =
    maxStaffLimit > 0 ? Math.min(100, Math.round((totalStaff / maxStaffLimit) * 100)) : 0;

  const portalActivated = staff.filter((s) => s.portalStatus === "ACTIVE").length;
  const portalActivationPct =
    totalStaff > 0 ? Math.round((portalActivated / totalStaff) * 100) : 0;

  const presentTodayCount = todayAttendance.filter(
    (a) => a.status === "PRESENT" || a.status === "LATE" || a.status === "HALF_DAY",
  ).length;
  const pendingLeavesCount = leaveRequests.filter((l) => l.status === "PENDING").length;

  const sortedRuns = [...payrollRuns].sort(
    (a, b) => b.year * 100 + b.month - (a.year * 100 + a.month),
  );
  const latestMonthlyPayrollPaise = sortedRuns[0]?.totalNetPaise ?? 0;

  // Category slices
  const catCounts = new Map<StaffCategory, number>();
  for (const s of staff) {
    catCounts.set(s.staffCategory, (catCounts.get(s.staffCategory) ?? 0) + 1);
  }
  const categorySlices = Array.from(catCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([cat, count]) => ({
      label: cat,
      count,
      percentage: totalStaff > 0 ? Math.round((count / totalStaff) * 100) : 0,
      color: CATEGORY_COLORS[cat] ?? "#64748B",
    }));

  // Portal slices
  const portalCounts = new Map<StaffPortalStatus, number>();
  for (const s of staff) {
    portalCounts.set(s.portalStatus, (portalCounts.get(s.portalStatus) ?? 0) + 1);
  }
  const portalSlices = (["ACTIVE", "INVITED", "NOT_INVITED", "SUSPENDED"] as StaffPortalStatus[])
    .filter((st) => (portalCounts.get(st) ?? 0) > 0)
    .map((st) => {
      const count = portalCounts.get(st) ?? 0;
      return {
        label: st.replace("_", " "),
        count,
        percentage: totalStaff > 0 ? Math.round((count / totalStaff) * 100) : 0,
        color: PORTAL_COLORS[st],
      };
    });

  // Department breakdown
  const deptMap = new Map<
    string,
    { totalStaff: number; activeStaff: number; categories: Set<string> }
  >();
  for (const s of staff) {
    const dept = s.department || "Administration";
    const entry = deptMap.get(dept) ?? {
      totalStaff: 0,
      activeStaff: 0,
      categories: new Set<string>(),
    };
    entry.totalStaff += 1;
    if (s.status === "ACTIVE") entry.activeStaff += 1;
    entry.categories.add(s.staffCategory);
    deptMap.set(dept, entry);
  }
  const departmentBreakdown = Array.from(deptMap.entries())
    .map(([department, d]) => ({
      department,
      totalStaff: d.totalStaff,
      activeStaff: d.activeStaff,
      categories: Array.from(d.categories).sort(),
    }))
    .sort((a, b) => b.totalStaff - a.totalStaff);

  return {
    kpis: {
      totalStaff,
      activeStaff,
      onLeaveCount,
      maxStaffLimit,
      quotaUsedPct,
      portalActivated,
      portalActivationPct,
      presentTodayCount,
      pendingLeavesCount,
      latestMonthlyPayrollPaise,
      openTasksCount,
      trainingRecordsCount,
    },
    categorySlices,
    portalSlices,
    departmentBreakdown,
  };
}
