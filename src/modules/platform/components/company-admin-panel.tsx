"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  CreditCard,
  FileText,
  FolderKanban,
  GraduationCap,
  Headphones,
  HelpCircle,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCog,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import type {
  PlatformAdminRoleValue,
  PlatformOverviewData,
  PlatformOverviewPeriodDays,
  PlatformSchoolEntry,
  PlatformTab,
} from "@/modules/platform/types";
import {
  buildPlatformRouteUrl,
  normalizePlatformBasePath,
  parsePlatformUrlPath,
  type PlatformRouteState,
  type SchoolSubTab,
} from "@/modules/platform/routing";
import { canAccessPlatformTab } from "@/modules/platform/rbac-matrix";
import type { PlansSubView } from "./platform-plans-management-tab";
import type { EmployeesSubView } from "./platform-employees-tab";
import { PlatformTabErrorBoundary } from "./platform-tab-error-boundary";
import { formatDateShort } from "./platform-shared";

function PlatformTabSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading module"
      className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white/80 p-6 dark:border-[#1E293B] dark:bg-[#0F172A]/70"
    >
      <div className="h-5 w-48 animate-pulse rounded-lg bg-[#E2E8F0] dark:bg-[#1E293B]" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="h-24 animate-pulse rounded-xl bg-[#F1F5F9] dark:bg-[#1E293B]/70" />
        <div className="h-24 animate-pulse rounded-xl bg-[#F1F5F9] dark:bg-[#1E293B]/70" />
        <div className="h-24 animate-pulse rounded-xl bg-[#F1F5F9] dark:bg-[#1E293B]/70" />
      </div>
      <div className="h-44 animate-pulse rounded-xl bg-[#F1F5F9] dark:bg-[#1E293B]/60" />
    </div>
  );
}

const PlatformOverviewTab = dynamic(
  () => import("./platform-overview-tab").then((m) => m.PlatformOverviewTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformSchoolsTab = dynamic(
  () => import("./platform-schools-tab").then((m) => m.PlatformSchoolsTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformStudentsGlobalTab = dynamic(
  () => import("./platform-students-global-tab").then((m) => m.PlatformStudentsGlobalTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformPromotionsGlobalTab = dynamic(
  () => import("./platform-promotions-global-tab").then((m) => m.PlatformPromotionsGlobalTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformAcademicsGlobalTab = dynamic(
  () => import("./platform-academics-parents-tabs").then((m) => m.PlatformAcademicsGlobalTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformParentsGlobalTab = dynamic(
  () => import("./platform-academics-parents-tabs").then((m) => m.PlatformParentsGlobalTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformAdminsTab = dynamic(
  () => import("./platform-admins-tab").then((m) => m.PlatformAdminsTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformSettingsTab = dynamic(
  () => import("./platform-settings-tab").then((m) => m.PlatformSettingsTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformProvisionSchoolModal = dynamic(
  () => import("./platform-provision-modal").then((m) => m.PlatformProvisionSchoolModal),
  { ssr: false },
);
const PlatformAnnouncementsTab = dynamic(
  () => import("./platform-operations-tabs").then((m) => m.PlatformAnnouncementsTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformAuditHealthTab = dynamic(
  () => import("./platform-operations-tabs").then((m) => m.PlatformAuditHealthTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformSupportTab = dynamic(
  () => import("./platform-operations-tabs").then((m) => m.PlatformSupportTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformUsersTab = dynamic(
  () => import("./platform-operations-tabs").then((m) => m.PlatformUsersTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformCompanyOpsTab = dynamic(
  () => import("./platform-company-ops-tabs").then((m) => m.PlatformCompanyOpsTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformPlansManagementTab = dynamic(
  () => import("./platform-plans-management-tab").then((m) => m.PlatformPlansManagementTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformEmployeesTab = dynamic(
  () => import("./platform-employees-tab").then((m) => m.PlatformEmployeesTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformFleetTab = dynamic(
  () => import("./platform-fleet-tab").then((m) => m.PlatformFleetTab),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformCommsPanel = dynamic(
  () => import("./platform-comms-panel").then((m) => m.PlatformCommsPanel),
  { loading: () => <PlatformTabSkeleton /> },
);

interface CompanyAdminPanelProps {
  adminUser: {
    id: string;
    name: string;
    email: string | null;
    platformRole?: PlatformAdminRoleValue;
    twoFactorEnabled?: boolean;
    passkeyCount?: number;
  };
  initialOverview: PlatformOverviewData;
  initialSchools: PlatformSchoolEntry[];
  adminBasePath?: string;
  initialRoute?: PlatformRouteState;
}

const SIDEBAR_STORAGE_KEY = "snx_platform_sidebar_collapsed";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

export function CompanyAdminPanel({
  adminUser,
  initialOverview,
  initialSchools,
  adminBasePath,
  initialRoute,
}: CompanyAdminPanelProps) {
  const router = useRouter();
  const basePath = normalizePlatformBasePath(adminBasePath);
  const [activeTab, setActiveTab] = useState<PlatformTab>(initialRoute?.tab ?? "overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [clientsMenuOpen, setClientsMenuOpen] = useState(true);
  const [billingMenuOpen, setBillingMenuOpen] = useState(
    initialRoute?.tab === "billing",
  );
  const [securityMenuOpen, setSecurityMenuOpen] = useState(
    initialRoute?.tab === "admins" || initialRoute?.tab === "audit",
  );

  const [periodDays, setPeriodDays] = useState<PlatformOverviewPeriodDays>(
    initialOverview.periodDays ?? 30,
  );
  const [loadingPeriod, setLoadingPeriod] = useState(false);
  const [overview, setOverview] = useState<PlatformOverviewData>(initialOverview);
  const [schools, setSchools] = useState<PlatformSchoolEntry[]>(initialSchools);
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(
    initialRoute?.schoolId ?? null,
  );
  const [schoolSubTab, setSchoolSubTab] = useState<SchoolSubTab>(
    initialRoute?.schoolSubTab ?? "all",
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    initialRoute?.studentId ?? null,
  );
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [provisionModalOpen, setProvisionModalOpen] = useState(false);
  const [employeesSubView, setEmployeesSubView] = useState<EmployeesSubView>("all");
  const [plansSubView, setPlansSubView] = useState<PlansSubView>("plans");

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
  };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true") setSidebarCollapsed(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuickSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setQuickSearchOpen(false);
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const refreshOverview = async (targetDays: PlatformOverviewPeriodDays = periodDays) => {
    setLoadingPeriod(true);
    try {
      const res = await fetch(`/api/platform/overview?days=${targetDays}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setOverview(json.data);
      }
    } catch {
      // keep current snapshot
    } finally {
      setLoadingPeriod(false);
    }
  };

  const handleChangePeriod = (days: PlatformOverviewPeriodDays) => {
    setPeriodDays(days);
    void refreshOverview(days);
  };

  const refreshSchools = async (filters?: { q?: string; status?: string; plan?: string }) => {
    const qs = new URLSearchParams();
    if (filters?.q?.trim()) qs.set("q", filters.q.trim());
    if (filters?.status && filters.status !== "ALL") qs.set("status", filters.status);
    if (filters?.plan && filters.plan !== "ALL") qs.set("plan", filters.plan);

    const res = await fetch(`/api/platform/schools?${qs.toString()}`, { cache: "no-store" });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json?.error?.message || "Failed to refresh schools directory.");
    }
    const nextSchools: PlatformSchoolEntry[] = json.schools || [];
    setSchools(nextSchools);
    if (selectedSchoolId && !nextSchools.some((e) => e.school.id === selectedSchoolId)) {
      setSelectedSchoolId(null);
    }
    void refreshOverview(periodDays);
  };

  const quickResults = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return schools.slice(0, 6);
    return schools
      .filter((e) =>
        [e.school.name, e.school.uniqueId, e.school.slug, e.school.city, e.school.contactEmail].some(
          (f) => (f ? f.toLowerCase().includes(q) : false),
        ),
      )
      .slice(0, 8);
  }, [schools, quickQuery]);

  const handleLogout = async () => {
    try {
      await Promise.all([
        fetch("/api/platform/auth/logout", { method: "POST" }),
        fetch("/api/auth/logout", { method: "POST" }),
      ]);
    } catch {
      // ignore
    }
    router.refresh();
  };

  const syncBrowserRoute = (next: PlatformRouteState) => {
    try {
      const nextUrl = buildPlatformRouteUrl(basePath, next);
      if (typeof window !== "undefined" && window.location.pathname !== nextUrl) {
        window.history.pushState(next, "", nextUrl);
      }
    } catch {
      // ignore history errors in sandboxed frames
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      if (typeof window === "undefined") return;
      const parsed = parsePlatformUrlPath(window.location.pathname, basePath);
      setActiveTab(parsed.tab);
      setSelectedSchoolId(parsed.schoolId);
      setSchoolSubTab(parsed.schoolSubTab);
      setSelectedStudentId(parsed.studentId);
      if (parsed.tab === "schools" || parsed.tab === "users") setClientsMenuOpen(true);
      if (parsed.tab === "billing") setBillingMenuOpen(true);
      if (parsed.tab === "admins" || parsed.tab === "audit") setSecurityMenuOpen(true);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [basePath]);

  const handleSelectSchoolId = (schoolId: string | null) => {
    setSelectedSchoolId(schoolId);
    setSchoolSubTab("all");
    setSelectedStudentId(null);
    setActiveTab("schools");
    syncBrowserRoute({
      tab: "schools",
      schoolId,
      schoolSubTab: "all",
      studentId: null,
    });
  };

  const handleSelectSchoolSubTab = (subTab: SchoolSubTab) => {
    setSchoolSubTab(subTab);
    setSelectedStudentId(null);
    syncBrowserRoute({
      tab: "schools",
      schoolId: selectedSchoolId,
      schoolSubTab: subTab,
      studentId: null,
    });
  };

  const handleSelectStudentId = (studentId: string | null) => {
    const nextSubTab: SchoolSubTab = studentId ? "students" : schoolSubTab;
    setSchoolSubTab(nextSubTab);
    setSelectedStudentId(studentId);
    syncBrowserRoute({
      tab: "schools",
      schoolId: selectedSchoolId,
      schoolSubTab: nextSubTab,
      studentId,
    });
  };

  const handleSelectSchoolFromAnywhere = (schoolId: string) => {
    setSelectedSchoolId(schoolId);
    setSchoolSubTab("all");
    setSelectedStudentId(null);
    setActiveTab("schools");
    setClientsMenuOpen(true);
    setQuickSearchOpen(false);
    setNotificationsOpen(false);
    setMobileMenuOpen(false);
    syncBrowserRoute({
      tab: "schools",
      schoolId,
      schoolSubTab: "all",
      studentId: null,
    });
  };

  const navigateTab = (tab: PlatformTab) => {
    setActiveTab(tab);
    const clearedSchool = tab === "schools" ? null : selectedSchoolId;
    if (tab === "schools") {
      setSelectedSchoolId(null);
      setSchoolSubTab("all");
      setSelectedStudentId(null);
      setClientsMenuOpen(true);
    } else if (tab === "users") {
      setClientsMenuOpen(true);
    }
    if (tab === "billing") setBillingMenuOpen(true);
    if (tab === "admins" || tab === "audit") setSecurityMenuOpen(true);
    setMobileMenuOpen(false);
    setNotificationsOpen(false);
    setProfileMenuOpen(false);
    syncBrowserRoute({
      tab,
      schoolId: tab === "schools" ? clearedSchool : null,
      schoolSubTab: "all",
      studentId: null,
    });
  };

  const alertCount =
    (overview.kpis.trialsExpiringNext7Days ?? overview.expiringTrials.length) +
    overview.kpis.openSupportTickets;

  const navBtnCls = (isActive: boolean) =>
    `w-full flex items-center justify-between gap-2.5 rounded-[12px] px-3 py-2 text-xs font-bold transition cursor-pointer ${
      isActive
        ? "bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)]"
        : "text-[#383A63] hover:bg-white/80 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#162036] dark:hover:text-[#F8FAFC]"
    }`;

  const subBtnCls = (isActive: boolean) =>
    `w-full flex items-center gap-2 text-left rounded-lg px-2 py-1.5 text-[11px] font-bold transition cursor-pointer ${
      isActive
        ? "text-[#7A38E5] bg-[#F6F2FF]/75 dark:text-[#D8C8FE] dark:bg-[#1D1538]"
        : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
    }`;

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col justify-between p-3.5 overflow-y-auto no-scrollbar">
      <div className="space-y-3.5">
        {/* Brand Header & Collapse Toggle */}
        <div
          className={`flex items-center gap-2 px-1 pt-0.5 ${
            collapsed ? "flex-col justify-center" : "justify-between"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            <BrandLogo
              className="max-w-full shrink"
              imgClassName={collapsed ? "h-8 w-8" : "h-7 w-auto max-w-[144px]"}
              asLink={false}
              variant={collapsed ? "icon" : "full"}
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden shrink-0 rounded-lg p-1.5 text-[#475569] hover:bg-white/60 dark:text-[#E2E8F0] dark:hover:bg-[#162036]"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E2E8F0] bg-white/90 text-[#7A38E5] shadow-xs hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#162036] dark:text-[#C4B5FD] dark:hover:border-[#1FA2FF]"
          >
            {collapsed ? (
              <ChevronsRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronsLeft className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Workspace Subtitle Badge */}
        {!collapsed && (
          <div className="rounded-[10px] border border-[#E4DDFC] bg-white/70 px-3 py-1.5 dark:border-[#342B63] dark:bg-[#181538]">
            <p className="flex items-center gap-2 text-[11px] font-extrabold text-[#4666E5] truncate dark:text-[#D8C8FE]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Company Admin Panel</span>
            </p>
          </div>
        )}

        {/* Primary Grouped Navigation */}
        <nav aria-label="Company Admin Navigation" className="space-y-1">
          <button
            type="button"
            title="Platform Overview"
            aria-current={activeTab === "overview" ? "page" : undefined}
            onClick={() => navigateTab("overview")}
            className={navBtnCls(activeTab === "overview")}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">Platform Overview</span>}
            </span>
          </button>

          {(
            [
              { tab: "employees", label: "Employees", icon: <Users className="h-4 w-4 shrink-0" /> },
              { tab: "recruitment", label: "Recruitment", icon: <UserPlus className="h-4 w-4 shrink-0" /> },
              { tab: "attendance", label: "Attendance", icon: <CalendarCheck className="h-4 w-4 shrink-0" /> },
              { tab: "leaves", label: "Leave & Holidays", icon: <CalendarClock className="h-4 w-4 shrink-0" /> },
              { tab: "payroll", label: "Payroll", icon: <IndianRupee className="h-4 w-4 shrink-0" /> },
              { tab: "expenses", label: "Expenses", icon: <Receipt className="h-4 w-4 shrink-0" /> },
              { tab: "projects", label: "Projects", icon: <FolderKanban className="h-4 w-4 shrink-0" /> },
              { tab: "tasks", label: "Tasks", icon: <CheckSquare className="h-4 w-4 shrink-0" /> },
            ] as const
          ).map((item) => (
            <div key={item.tab}>
              <button
                type="button"
                title={item.label}
                aria-current={activeTab === item.tab ? "page" : undefined}
                onClick={() => {
                  if (item.tab === "employees") {
                    setEmployeesSubView("all");
                  }
                  navigateTab(item.tab);
                }}
                className={navBtnCls(activeTab === item.tab)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
              </button>

              {item.tab === "employees" && activeTab === "employees" && !collapsed && (
                <div className="ml-4 mt-1 space-y-0.5 border-l border-[#E4D8FD] pl-2.5 dark:border-[#322960]">
                  <button
                    type="button"
                    onClick={() => setEmployeesSubView("all")}
                    className={subBtnCls(employeesSubView === "all")}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0" />
                    <span className="truncate">All Employees</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmployeesSubView("add")}
                    className={subBtnCls(employeesSubView === "add")}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0 opacity-60" />
                    <span className="truncate">Add Employee</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmployeesSubView("departments")}
                    className={subBtnCls(employeesSubView === "departments")}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0 opacity-60" />
                    <span className="truncate">Departments</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmployeesSubView("designations")}
                    className={subBtnCls(employeesSubView === "designations")}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0 opacity-60" />
                    <span className="truncate">Designations</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmployeesSubView("org-chart")}
                    className={subBtnCls(employeesSubView === "org-chart")}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0 opacity-60" />
                    <span className="truncate">Organization Chart</span>
                  </button>
                </div>
              )}
            </div>
          ))}

          {/* Clients Accordion (Schools & Global Users) */}
          <div>
            <button
              type="button"
              title="Clients"
              aria-expanded={!collapsed && clientsMenuOpen}
              onClick={() => {
                if (collapsed) {
                  navigateTab("schools");
                } else {
                  setClientsMenuOpen((v) => !v);
                }
              }}
              className={navBtnCls(
                activeTab === "schools" ||
                  activeTab === "academics" ||
                  activeTab === "users" ||
                  activeTab === "students" ||
                  activeTab === "parents" ||
                  activeTab === "promotions",
              )}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Briefcase className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">Clients</span>}
              </span>
              {!collapsed && (
                <span className="flex items-center gap-1.5 shrink-0">
                  {schools.length > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                        activeTab === "schools" ||
                        activeTab === "academics" ||
                        activeTab === "users" ||
                        activeTab === "students" ||
                        activeTab === "parents" ||
                        activeTab === "promotions"
                          ? "bg-white/20 text-white"
                          : "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                      }`}
                    >
                      {schools.length}
                    </span>
                  )}
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      clientsMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </span>
              )}
            </button>
            {!collapsed && clientsMenuOpen && (
              <div className="mt-1 ml-4 space-y-0.5 border-l border-[#E2E8F0] pl-2.5 dark:border-[#1E293B]">
                <button
                  type="button"
                  title="Schools"
                  aria-current={activeTab === "schools" ? "page" : undefined}
                  onClick={() => navigateTab("schools")}
                  className={`w-full flex items-center justify-between gap-2 text-left rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                    activeTab === "schools"
                      ? "text-[#7A38E5] bg-[#F6F2FF]/75 dark:text-[#D8C8FE] dark:bg-[#1D1538]"
                      : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Building2 className="h-3 w-3 shrink-0" />
                    <span className="truncate">Schools</span>
                  </span>
                  {schools.length > 0 && (
                    <span className="rounded-full bg-[#F6F2FF] px-1.5 py-0.5 text-[10px] font-extrabold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                      {schools.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  title="Academics & Tree"
                  aria-current={activeTab === "academics" ? "page" : undefined}
                  onClick={() => navigateTab("academics")}
                  className={`w-full flex items-center gap-1.5 text-left rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                    activeTab === "academics"
                      ? "text-[#7A38E5] bg-[#F6F2FF]/75 dark:text-[#D8C8FE] dark:bg-[#1D1538]"
                      : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                  }`}
                >
                  <BookOpen className="h-3 w-3 shrink-0" />
                  <span className="truncate">Academics &amp; Tree</span>
                </button>

                <button
                  type="button"
                  title="Students"
                  aria-current={activeTab === "students" ? "page" : undefined}
                  onClick={() => navigateTab("students")}
                  className={`w-full flex items-center gap-1.5 text-left rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                    activeTab === "students"
                      ? "text-[#7A38E5] bg-[#F6F2FF]/75 dark:text-[#D8C8FE] dark:bg-[#1D1538]"
                      : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                  }`}
                >
                  <GraduationCap className="h-3 w-3 shrink-0" />
                  <span className="truncate">Students</span>
                </button>

                <button
                  type="button"
                  title="Parents & Guardians"
                  aria-current={activeTab === "parents" ? "page" : undefined}
                  onClick={() => navigateTab("parents")}
                  className={`w-full flex items-center gap-1.5 text-left rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                    activeTab === "parents"
                      ? "text-[#7A38E5] bg-[#F6F2FF]/75 dark:text-[#D8C8FE] dark:bg-[#1D1538]"
                      : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                  }`}
                >
                  <Users className="h-3 w-3 shrink-0" />
                  <span className="truncate">Parents &amp; Guardians</span>
                </button>

                <button
                  type="button"
                  title="Promotions"
                  aria-current={activeTab === "promotions" ? "page" : undefined}
                  onClick={() => navigateTab("promotions")}
                  className={`w-full flex items-center gap-1.5 text-left rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                    activeTab === "promotions"
                      ? "text-[#7A38E5] bg-[#F6F2FF]/75 dark:text-[#D8C8FE] dark:bg-[#1D1538]"
                      : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                  }`}
                >
                  <TrendingUp className="h-3 w-3 shrink-0" />
                  <span className="truncate">Promotions</span>
                </button>

                <button
                  type="button"
                  title="Global Users"
                  aria-current={activeTab === "users" ? "page" : undefined}
                  onClick={() => navigateTab("users")}
                  className={`w-full flex items-center gap-1.5 text-left rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                    activeTab === "users"
                      ? "text-[#7A38E5] bg-[#F6F2FF]/75 dark:text-[#D8C8FE] dark:bg-[#1D1538]"
                      : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                  }`}
                >
                  <Users className="h-3 w-3 shrink-0" />
                  <span className="truncate">Global Users</span>
                </button>
              </div>
            )}
          </div>

          {(
            [
              { tab: "sales", label: "Sales & Invoicing", icon: <TrendingUp className="h-4 w-4 shrink-0" /> },
              { tab: "documents", label: "Documents", icon: <FileText className="h-4 w-4 shrink-0" /> },
              { tab: "reports", label: "Reports", icon: <BarChart3 className="h-4 w-4 shrink-0" /> },
            ] as const
          ).map((item) => (
            <button
              key={item.tab}
              type="button"
              title={item.label}
              aria-current={activeTab === item.tab ? "page" : undefined}
              onClick={() => navigateTab(item.tab)}
              className={navBtnCls(activeTab === item.tab)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {item.icon}
                {!collapsed && <span className="truncate">{item.label}</span>}
              </span>
            </button>
          ))}

          {/* Plans & Billing Accordion */}
          <div>
            <button
              type="button"
              title="Plans & Billing"
              aria-expanded={!collapsed && billingMenuOpen}
              onClick={() => {
                if (collapsed) {
                  navigateTab("billing");
                } else if (activeTab === "billing") {
                  setBillingMenuOpen((v) => !v);
                } else {
                  navigateTab("billing");
                }
              }}
              className={navBtnCls(activeTab === "billing")}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <CreditCard className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">Plans &amp; Billing</span>}
              </span>
              {!collapsed && (
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                    billingMenuOpen ? "rotate-180" : ""
                  }`}
                />
              )}
            </button>
            {!collapsed && billingMenuOpen && (
              <div className="mt-1 ml-4 space-y-0.5 border-l border-[#E2E8F0] pl-2.5 dark:border-[#1E293B]">
                {(
                  [
                    { id: "plans", label: "Subscription Plans" },
                    { id: "features", label: "Feature Engine" },
                    { id: "subscriptions", label: "Active Subscriptions" },
                    { id: "invoices", label: "Billing & Invoices" },
                    { id: "payments", label: "Payment History" },
                    { id: "coupons", label: "Coupons & Offers" },
                    { id: "settings", label: "Plan Settings" },
                  ] as const
                ).map((item) => {
                  const activeItem = activeTab === "billing" && plansSubView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setPlansSubView(item.id);
                        navigateTab("billing");
                      }}
                      className={`w-full flex items-center gap-2 text-left rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                        activeItem
                          ? "text-[#7A38E5] bg-[#F6F2FF]/75 dark:text-[#D8C8FE] dark:bg-[#1D1538]"
                          : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full bg-current shrink-0 ${
                          activeItem ? "" : "opacity-60"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            title="Comms & Live Calls"
            aria-current={activeTab === "comms" ? "page" : undefined}
            onClick={() => navigateTab("comms")}
            className={navBtnCls(activeTab === "comms")}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Megaphone className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">Comms &amp; Live Calls</span>}
            </span>
          </button>

          <button
            type="button"
            title="Support & Feedback"
            aria-current={activeTab === "support" ? "page" : undefined}
            onClick={() => navigateTab("support")}
            className={navBtnCls(activeTab === "support")}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Headphones className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">Support &amp; Feedback</span>}
            </span>
            {!collapsed && overview.kpis.openSupportTickets > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                  activeTab === "support"
                    ? "bg-white/20 text-white"
                    : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                }`}
              >
                {overview.kpis.openSupportTickets}
              </span>
            )}
          </button>

          {/* Security & Health Accordion */}
          <div>
            <button
              type="button"
              title="Security & Health"
              aria-expanded={!collapsed && securityMenuOpen}
              onClick={() => {
                if (collapsed) {
                  navigateTab("admins");
                } else {
                  setSecurityMenuOpen((v) => !v);
                }
              }}
              className={navBtnCls(activeTab === "audit" || activeTab === "admins")}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">Security &amp; Health</span>}
              </span>
              {!collapsed && (
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                    securityMenuOpen ? "rotate-180" : ""
                  }`}
                />
              )}
            </button>
            {!collapsed && securityMenuOpen && (
                <div className="mt-1 ml-4 space-y-0.5 border-l border-[#E2E8F0] pl-2.5 dark:border-[#1E293B]">
                  <button
                    type="button"
                    onClick={() => navigateTab("admins")}
                    className={`w-full flex items-center gap-1.5 text-left rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                      activeTab === "admins"
                        ? "text-[#7A38E5] bg-[#F6F2FF]/75 dark:text-[#D8C8FE] dark:bg-[#1D1538]"
                        : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                    }`}
                  >
                    <UserCog className="h-3 w-3 shrink-0" />
                    <span>Company Admins</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTab("audit")}
                    className={`w-full flex items-center gap-1.5 text-left rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                      activeTab === "audit"
                        ? "text-[#7A38E5] bg-[#F6F2FF]/75 dark:text-[#D8C8FE] dark:bg-[#1D1538]"
                        : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                    }`}
                  >
                    <Activity className="h-3 w-3 shrink-0" />
                    <span>Audit &amp; Health</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTab("fleet")}
                    className={`w-full flex items-center gap-1.5 text-left rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                      activeTab === "fleet"
                        ? "text-[#7A38E5] bg-[#F6F2FF]/75 dark:text-[#D8C8FE] dark:bg-[#1D1538]"
                        : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                    }`}
                  >
                    <Activity className="h-3 w-3 shrink-0" />
                    <span>Live Fleet Monitor</span>
                  </button>
                </div>
              )}
          </div>

          <button
            type="button"
            title="Announcements"
            aria-current={activeTab === "announcements" ? "page" : undefined}
            onClick={() => navigateTab("announcements")}
            className={navBtnCls(activeTab === "announcements")}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Megaphone className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">Announcements</span>}
            </span>
          </button>

          <button
            type="button"
            title="Settings"
            aria-current={activeTab === "settings" ? "page" : undefined}
            onClick={() => navigateTab("settings")}
            className={navBtnCls(activeTab === "settings")}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Settings className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">Company Settings</span>}
            </span>
          </button>
        </nav>
      </div>

      {/* Bottom Footer */}
      <div className="space-y-2.5 pt-3">
        {collapsed ? (
          <button
            type="button"
            title="Sign Out"
            onClick={handleLogout}
            className="w-full flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white p-2 text-rose-600 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        ) : (
          <p className="text-center text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            v1.0.0 &nbsp;|&nbsp; © 2026 ScholoNix
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen overflow-x-clip bg-transparent text-[#1E293B] flex dark:text-[#E2E8F0]">
      <AtmosphericBackground />
      {/* Desktop Frosted Lavender Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 border-r border-[#E2E8F0]/85 surface-glass-chrome sticky top-0 h-screen transition-all duration-200 dark:border-[#334155]/85 ${
          sidebarCollapsed ? "w-[78px]" : "w-64"
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-gradient-to-b from-[#F4F0FC] via-[#EFEAFD] to-[#EAE3FC] h-full shadow-2xl dark:from-[#0E1026] dark:via-[#0B1222] dark:to-[#111430]">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Frosted Top Utility Bar */}
        <header className="sticky top-0 z-30 h-16 border-b border-[#E2E8F0]/85 surface-glass-chrome px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 dark:border-[#334155]/85">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden shrink-0 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F6F2FF] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:bg-[#162036]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <BrandLogo
              variant="icon"
              className="lg:hidden shrink-0"
              imgClassName="h-7 w-7"
              asLink={false}
            />
            <h1 className="sr-only">Company Admin Panel</h1>
            <button
              type="button"
              onClick={() => setQuickSearchOpen(true)}
              className="inline-flex items-center justify-between gap-2 sm:gap-3 rounded-full border border-[#E2E8F0] bg-white/85 px-3 sm:px-4 py-2 text-xs font-semibold text-[#64748B] shadow-2xs hover:border-[#7A38E5] w-full max-w-[190px] sm:max-w-xs md:max-w-md min-w-0 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8] dark:hover:border-[#1FA2FF]"
            >
              <span className="flex items-center gap-2 truncate min-w-0">
                <Search className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" />
                <span className="truncate hidden sm:inline">Search schools, users, invoices, tickets...</span>
                <span className="truncate sm:hidden">Search...</span>
              </span>
              <kbd className="hidden md:inline-block shrink-0 rounded-md border border-[#E2E8F0] bg-[#F6F2FF] px-1.5 py-0.5 text-[10px] font-bold text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                Ctrl + K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => {
                  setNotificationsOpen((v) => !v);
                  setProfileMenuOpen(false);
                }}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white/90 text-[#475569] shadow-2xs hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
              >
                <Bell className="h-4 w-4" />
                {alertCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#0F172A]" />
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-[16px] border border-[#E2E8F0] bg-white p-3.5 shadow-xl space-y-2.5 z-50 dark:border-[#1E293B] dark:bg-[#0F172A]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Platform Alerts ({alertCount})
                    </p>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] font-bold text-[#64748B] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                    >
                      Close
                    </button>
                  </div>
                  {overview.expiringTrials.length === 0 && overview.kpis.openSupportTickets === 0 ? (
                    <p className="py-3 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                      No pending trial expirations or open tickets.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {overview.kpis.openSupportTickets > 0 && (
                        <button
                          type="button"
                          onClick={() => navigateTab("support")}
                          className="w-full text-left rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs font-bold text-rose-700 cursor-pointer dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                        >
                          {overview.kpis.openSupportTickets} open support &amp; feedback tickets →
                        </button>
                      )}
                      {overview.expiringTrials.slice(0, 4).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleSelectSchoolFromAnywhere(s.id)}
                          className="w-full text-left rounded-xl border border-[#F7F9FC] bg-[#F6F2FF] px-3 py-2 text-xs hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]"
                        >
                          <p className="font-bold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                            {s.name} trial ends {formatDateShort(s.trialEndsAt)}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              aria-label="Help & Support Queue"
              title="Open Support Queue"
              onClick={() => navigateTab("support")}
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white/90 text-[#475569] shadow-2xs hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            <ThemeToggle />

            {/* User Profile Pill Dropdown */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={profileMenuOpen}
                onClick={() => {
                  setProfileMenuOpen((v) => !v);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white/90 pl-1.5 pr-2.5 sm:pr-3 py-1 shadow-2xs hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#0F172A]"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#1FA2FF] to-[#4666E5] text-[11px] font-black text-white">
                  {getInitials(adminUser.name)}
                </span>
                <span className="hidden md:block text-left leading-tight">
                  <span className="block text-xs font-extrabold text-[#0F172A] max-w-[140px] truncate dark:text-[#F8FAFC]">
                    {adminUser.name}
                  </span>
                  <span className="block text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {adminUser.platformRole || "SUPER_ADMIN"}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-[16px] border border-[#E2E8F0] bg-white p-2 shadow-xl space-y-1 z-50 dark:border-[#1E293B] dark:bg-[#0F172A]">
                  <div className="px-2.5 py-2 border-b border-[#F7F9FC] dark:border-[#1E293B]">
                    <p className="text-xs font-extrabold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                      {adminUser.name}
                    </p>
                    <p className="text-[10px] text-[#64748B] truncate dark:text-[#94A3B8]">
                      {adminUser.email || "Company Super Admin"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTab("settings")}
                    className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-[#1E293B] hover:bg-[#F6F2FF] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#162036]"
                  >
                    <Settings className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <span>Settings &amp; Passkeys</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTab("admins")}
                    className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-[#1E293B] hover:bg-[#F6F2FF] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#162036]"
                  >
                    <UserCog className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                    <span>Team &amp; 2FA Controls</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-4 max-w-[1440px] w-full mx-auto space-y-4">
          {toast && (
            <div
              role={toast.type === "error" ? "alert" : "status"}
              className={`flex items-center justify-between gap-3 rounded-[14px] border px-4 py-3 text-xs font-bold ${
                toast.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
              }`}
            >
              <span className="flex items-center gap-2">
                {toast.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{toast.text}</span>
              </span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <PlatformTabErrorBoundary resetKey={activeTab}>
          {!canAccessPlatformTab(adminUser.platformRole, activeTab) ? (
            <div
              role="alert"
              className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm font-semibold text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
            >
              Your role ({adminUser.platformRole || "ADMIN"}) does not have permission to access the{" "}
              <span className="font-extrabold uppercase">{activeTab}</span> module.
            </div>
          ) : (
          <>
          {activeTab === "overview" && (
            <PlatformOverviewTab
              overview={overview}
              schools={schools}
              periodDays={periodDays}
              loadingPeriod={loadingPeriod}
              onChangePeriod={handleChangePeriod}
              onRefreshOverview={() => void refreshOverview(periodDays)}
              onSelectSchool={handleSelectSchoolFromAnywhere}
              onNavigateTab={navigateTab}
              onOpenProvision={() => setProvisionModalOpen(true)}
            />
          )}

          {activeTab === "employees" && (
            <PlatformEmployeesTab
              currentPlatformRole={adminUser.platformRole ?? "SUPER_ADMIN"}
              activeSubView={employeesSubView}
              onChangeSubView={setEmployeesSubView}
              onNavigateTab={navigateTab}
              onToast={showToast}
            />
          )}

          {(activeTab === "recruitment" ||
            activeTab === "attendance" ||
            activeTab === "leaves" ||
            activeTab === "payroll" ||
            activeTab === "expenses" ||
            activeTab === "projects" ||
            activeTab === "tasks" ||
            activeTab === "sales" ||
            activeTab === "documents" ||
            activeTab === "reports") && (
            <PlatformCompanyOpsTab
              tab={activeTab}
              overview={overview}
              schools={schools}
              onNavigateTab={navigateTab}
              onToast={showToast}
            />
          )}

          {activeTab === "schools" && (
            <PlatformSchoolsTab
              schools={schools}
              selectedSchoolId={selectedSchoolId}
              onSelectSchoolId={handleSelectSchoolId}
              selectedSubTab={schoolSubTab}
              onSelectSubTab={handleSelectSchoolSubTab}
              selectedStudentId={selectedStudentId}
              onSelectStudentId={handleSelectStudentId}
              onRefreshSchools={refreshSchools}
              onToast={showToast}
            />
          )}

          {activeTab === "admins" && (
            <PlatformAdminsTab
              currentAdminId={adminUser.id}
              currentPlatformRole={adminUser.platformRole ?? "SUPER_ADMIN"}
              currentTwoFactorEnabled={adminUser.twoFactorEnabled}
              onToast={showToast}
            />
          )}

          {activeTab === "users" && <PlatformUsersTab onToast={showToast} />}

          {activeTab === "students" && (
            <PlatformStudentsGlobalTab
              onToast={showToast}
              onSelectSchoolStudent={(targetSchoolId, targetStudentId) => {
                setActiveTab("schools");
                setSelectedSchoolId(targetSchoolId);
                setSchoolSubTab("students");
                setSelectedStudentId(targetStudentId ?? null);
                setClientsMenuOpen(true);
                syncBrowserRoute({
                  tab: "schools",
                  schoolId: targetSchoolId,
                  schoolSubTab: "students",
                  studentId: targetStudentId ?? null,
                });
              }}
            />
          )}

          {activeTab === "academics" && (
            <PlatformAcademicsGlobalTab
              onToast={showToast}
              onOpenSchoolAcademics={(targetSchoolId) => {
                setActiveTab("schools");
                setSelectedSchoolId(targetSchoolId);
                setSchoolSubTab("academics");
                setSelectedStudentId(null);
                setClientsMenuOpen(true);
                syncBrowserRoute({
                  tab: "schools",
                  schoolId: targetSchoolId,
                  schoolSubTab: "academics",
                  studentId: null,
                });
              }}
            />
          )}

          {activeTab === "parents" && (
            <PlatformParentsGlobalTab
              onToast={showToast}
              onOpenSchoolParents={(targetSchoolId) => {
                setActiveTab("schools");
                setSelectedSchoolId(targetSchoolId);
                setSchoolSubTab("parents");
                setSelectedStudentId(null);
                setClientsMenuOpen(true);
                syncBrowserRoute({
                  tab: "schools",
                  schoolId: targetSchoolId,
                  schoolSubTab: "parents",
                  studentId: null,
                });
              }}
            />
          )}

          {activeTab === "promotions" && (
            <PlatformPromotionsGlobalTab
              onOpenSchoolPromotions={(targetSchoolId) => {
                setActiveTab("schools");
                setSelectedSchoolId(targetSchoolId);
                setSchoolSubTab("promotions");
                setSelectedStudentId(null);
                setClientsMenuOpen(true);
                syncBrowserRoute({
                  tab: "schools",
                  schoolId: targetSchoolId,
                  schoolSubTab: "promotions",
                  studentId: null,
                });
              }}
            />
          )}

          {activeTab === "billing" && (
            <PlatformPlansManagementTab
              schools={schools}
              overview={overview}
              activeSubView={plansSubView}
              onChangeSubView={setPlansSubView}
              onSelectSchool={handleSelectSchoolFromAnywhere}
              onRefreshSchools={refreshSchools}
              onNavigateTab={navigateTab}
              onToast={showToast}
            />
          )}

          {activeTab === "support" && <PlatformSupportTab onToast={showToast} />}

          {activeTab === "comms" && <PlatformCommsPanel schools={schools} />}

          {activeTab === "audit" && <PlatformAuditHealthTab />}

          {activeTab === "fleet" && (
            <PlatformFleetTab onSelectSchool={handleSelectSchoolFromAnywhere} />
          )}

          {activeTab === "announcements" && (
            <PlatformAnnouncementsTab schools={schools} onToast={showToast} />
          )}

          {activeTab === "settings" && (
            <PlatformSettingsTab
              adminUser={adminUser}
              overview={overview}
              onNavigateTab={navigateTab}
              onToast={showToast}
            />
          )}
          </>
          )}
          </PlatformTabErrorBoundary>
        </main>
      </div>

      {/* Shared Provision Modal for Overview CTA */}
      <PlatformProvisionSchoolModal
        open={provisionModalOpen}
        onClose={() => setProvisionModalOpen(false)}
        onToast={showToast}
        onSuccess={async (newSchoolId) => {
          setSelectedSchoolId(newSchoolId);
          await refreshSchools();
        }}
      />

      {/* Ctrl+K Quick Search Modal */}
      {quickSearchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick search registered schools"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-4 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-[20px] border border-[#E2E8F0]/95 surface-glass-chrome p-4 shadow-[0_24px_64px_rgba(15,23,42,0.22)] dark:border-[#334155] space-y-3">
            <div className="flex items-center gap-2 border-b border-[#F7F9FC] pb-2.5 dark:border-[#1E293B]">
              <Search className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <input
                type="text"
                autoFocus
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Type School Name, SNX Unique ID, city, or email..."
                className="flex-1 bg-transparent text-xs font-semibold text-[#0F172A] focus:outline-none dark:text-[#F8FAFC]"
              />
              <button
                type="button"
                onClick={() => setQuickSearchOpen(false)}
                className="text-xs font-bold text-[#64748B] cursor-pointer dark:text-[#94A3B8]"
              >
                Esc
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1">
              {quickResults.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                  No matching schools
                </p>
              ) : (
                quickResults.map((e) => (
                  <button
                    key={e.school.id}
                    type="button"
                    onClick={() => handleSelectSchoolFromAnywhere(e.school.id)}
                    className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-[#F6F2FF] cursor-pointer dark:hover:bg-[#162036]"
                  >
                    <div>
                      <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {e.school.name}
                      </p>
                      <p className="font-mono text-[10px] text-[#7A38E5] dark:text-[#29D8F5]">
                        {e.school.uniqueId || e.school.slug} · {e.school.city || "—"}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                      {e.school.status}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
