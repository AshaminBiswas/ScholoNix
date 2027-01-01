"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useMemo, useRef, useState } from "react";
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
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CreditCard,
  FileText,
  GraduationCap,
  Headphones,
  HelpCircle,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Plus,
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
import {
  BUSINESS_ANALYTICS_SECTIONS,
  type BusinessAnalyticsSection,
} from "@/modules/platform/analytics-types";
import type { PlansSubView } from "./platform-plans-management-tab";
import type { EmployeesSubView } from "./platform-employees-tab";
import {
  TASKS_SUBVIEWS,
  type TasksBadgeCounts,
  type TasksSubView,
} from "@/modules/platform/tasks-types";
import { PlatformTabErrorBoundary } from "./platform-tab-error-boundary";
import { PlatformOverviewTab } from "./platform-overview-tab";
import { formatDateShort } from "./platform-shared";

function PlatformTabSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading module"
      className="space-y-4 rounded-[16px] border border-[#E5E7F2] bg-white p-6 dark:border-[#29304D] dark:bg-[#11152D]"
    >
      <div className="h-5 w-48 animate-pulse rounded-[8px] bg-[#E5E7F2] dark:bg-[#151933]" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="h-24 animate-pulse rounded-[12px] bg-[#F5F6FC] dark:bg-[#151933]" />
        <div className="h-24 animate-pulse rounded-[12px] bg-[#F5F6FC] dark:bg-[#151933]" />
        <div className="h-24 animate-pulse rounded-[12px] bg-[#F5F6FC] dark:bg-[#151933]" />
      </div>
      <div className="h-44 animate-pulse rounded-[12px] bg-[#F5F6FC] dark:bg-[#151933]" />
    </div>
  );
}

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
const PlatformWebsiteCmsTab = dynamic(
  () => import("./platform-website-cms-tab").then((m) => m.PlatformWebsiteCmsTab),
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
const PlatformBusinessAnalyticsTab = dynamic(
  () =>
    import("./platform-business-analytics-tab").then(
      (m) => m.PlatformBusinessAnalyticsTab,
    ),
  { loading: () => <PlatformTabSkeleton /> },
);
const PlatformTasksProjectsTab = dynamic(
  () =>
    import("./platform-tasks-projects-tab").then(
      (m) => m.PlatformTasksProjectsTab,
    ),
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

const TAB_BREADCRUMB: Record<PlatformTab, { section: string; label: string }> = {
  overview: { section: "Overview", label: "Company Master Dashboard" },
  analytics: { section: "Overview", label: "Business Analytics" },
  employees: { section: "Company Operations", label: "Employees" },
  recruitment: { section: "Company Operations", label: "Recruitment" },
  attendance: { section: "Company Operations", label: "Attendance" },
  leaves: { section: "Company Operations", label: "Leave & Holidays" },
  payroll: { section: "Company Operations", label: "Payroll" },
  expenses: { section: "Company Operations", label: "Expenses" },
  projects: { section: "Overview", label: "Projects" },
  tasks: { section: "Overview", label: "Tasks" },
  schools: { section: "Customer Management", label: "Schools" },
  academics: { section: "Customer Management", label: "Academics & Tree" },
  students: { section: "Customer Management", label: "Students" },
  parents: { section: "Customer Management", label: "Parents & Guardians" },
  promotions: { section: "Customer Management", label: "Promotions" },
  users: { section: "Customer Management", label: "Global Users" },
  sales: { section: "Subscriptions & Billing", label: "Sales & Invoicing" },
  billing: { section: "Subscriptions & Billing", label: "Plans & Billing" },
  documents: { section: "Company Operations", label: "Documents" },
  reports: { section: "Company Operations", label: "Reports" },
  comms: { section: "Sales & Support", label: "Comms & Live Calls" },
  support: { section: "Sales & Support", label: "Support & Feedback" },
  announcements: { section: "Sales & Support", label: "Announcements" },
  cms: { section: "Sales & Support", label: "Website CMS" },
  admins: { section: "Platform & Security", label: "Company Admins" },
  audit: { section: "Platform & Security", label: "Audit & Health" },
  fleet: { section: "Platform & Security", label: "Live Fleet Monitor" },
  settings: { section: "Platform & Security", label: "System Settings" },
};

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
  const [sidebarFilter, setSidebarFilter] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [clientsMenuOpen, setClientsMenuOpen] = useState(true);
  const [analyticsMenuOpen, setAnalyticsMenuOpen] = useState(
    initialRoute?.tab === "analytics",
  );
  const [analyticsSection, setAnalyticsSection] = useState<BusinessAnalyticsSection>(
    initialRoute?.analyticsSection ?? "overview",
  );
  const [billingMenuOpen, setBillingMenuOpen] = useState(initialRoute?.tab === "billing");
  const [securityMenuOpen, setSecurityMenuOpen] = useState(
    initialRoute?.tab === "admins" ||
      initialRoute?.tab === "audit" ||
      initialRoute?.tab === "fleet",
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
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [provisionModalOpen, setProvisionModalOpen] = useState(false);
  const [employeesSubView, setEmployeesSubView] = useState<EmployeesSubView>("all");
  const [plansSubView, setPlansSubView] = useState<PlansSubView>("plans");
  const [tasksMenuOpen, setTasksMenuOpen] = useState(
    initialRoute?.tab === "tasks" || initialRoute?.tab === "projects",
  );
  const [tasksSubView, setTasksSubView] = useState<TasksSubView>(
    initialRoute?.tab === "projects" ? "projects" : "overview",
  );
  const [taskBadges, setTaskBadges] = useState<TasksBadgeCounts>({
    myTasks: 0,
    allTasks: 0,
    pendingApprovals: 0,
    overdueTasks: 0,
  });

  const headerMenusRef = useRef<HTMLDivElement>(null);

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
        setQuickCreateOpen(false);
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (headerMenusRef.current && !headerMenusRef.current.contains(e.target as Node)) {
        setQuickCreateOpen(false);
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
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
      if (parsed.tab === "analytics") {
        setAnalyticsMenuOpen(true);
        setAnalyticsSection(parsed.analyticsSection ?? "overview");
      }
      if (parsed.tab === "billing") setBillingMenuOpen(true);
      if (parsed.tab === "admins" || parsed.tab === "audit" || parsed.tab === "fleet") {
        setSecurityMenuOpen(true);
      }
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
    if (tab === "analytics") setAnalyticsMenuOpen(true);
    if (tab === "billing") setBillingMenuOpen(true);
    if (tab === "admins" || tab === "audit" || tab === "fleet") setSecurityMenuOpen(true);
    setMobileMenuOpen(false);
    setNotificationsOpen(false);
    setProfileMenuOpen(false);
    setQuickCreateOpen(false);
    syncBrowserRoute({
      tab,
      schoolId: tab === "schools" ? clearedSchool : null,
      schoolSubTab: "all",
      studentId: null,
      analyticsSection: tab === "analytics" ? analyticsSection : undefined,
    });
  };

  const navigateAnalyticsSection = (section: BusinessAnalyticsSection) => {
    setActiveTab("analytics");
    setAnalyticsSection(section);
    setAnalyticsMenuOpen(true);
    setMobileMenuOpen(false);
    syncBrowserRoute({
      tab: "analytics",
      schoolId: null,
      schoolSubTab: "all",
      studentId: null,
      analyticsSection: section,
    });
  };

  const alertCount =
    (overview.kpis.trialsExpiringNext7Days ?? overview.expiringTrials.length) +
    overview.kpis.openSupportTickets;

  const filterNorm = sidebarFilter.trim().toLowerCase();
  const matchesFilter = (label: string) => !filterNorm || label.toLowerCase().includes(filterNorm);

  const navBtnCls = (isActive: boolean, collapsed?: boolean) =>
    `w-full flex items-center ${
      collapsed ? "justify-center px-2" : "justify-between px-3"
    } gap-2.5 h-10 rounded-[10px] text-[13px] font-medium transition-colors duration-[120ms] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2400FF] dark:focus-visible:ring-[#635BFF] ${
      isActive
        ? "bg-[#E1DFFF] text-[#08006B] font-semibold dark:bg-[#1400A8] dark:text-[#E1DFFF]"
        : "text-[#475569] hover:bg-[#F8F9FD] hover:text-[#0B1035] dark:text-[#CBD5E1] dark:hover:bg-[#151933] dark:hover:text-[#F8FAFF]"
    }`;

  const subBtnCls = (isActive: boolean) =>
    `w-full flex items-center gap-2 text-left rounded-[8px] px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
      isActive
        ? "bg-[#F2EFFF] text-[#2400FF] font-semibold dark:bg-[#151933] dark:text-[#A78BFA]"
        : "text-[#627188] hover:bg-[#F8F9FD] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:bg-[#151933] dark:hover:text-[#F8FAFF]"
    }`;

  const groupLabelCls =
    "px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#627188] dark:text-[#94A3B8]";

  const isClientsActive =
    activeTab === "schools" ||
    activeTab === "academics" ||
    activeTab === "users" ||
    activeTab === "students" ||
    activeTab === "parents" ||
    activeTab === "promotions";

  const breadcrumbMeta =
    activeTab === "analytics"
      ? {
          section: "Business Analytics",
          label:
            BUSINESS_ANALYTICS_SECTIONS.find((s) => s.id === analyticsSection)?.label ??
            "Overview",
        }
      : TAB_BREADCRUMB[activeTab] ?? {
          section: "Overview",
          label: "Company Master Dashboard",
        };

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col justify-between">
      {/* Brand Header (68px) */}
      <div
        className={`h-[68px] shrink-0 border-b border-[#E5E7F2] px-4 flex items-center dark:border-[#29304D] ${
          collapsed ? "justify-center" : "justify-between"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#2400FF] text-white dark:bg-[#635BFF]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          {!collapsed && (
            <div className="flex flex-col min-w-0">
              <span className="truncate text-[16px] leading-tight font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                ScholoNix
              </span>
              <span className="truncate text-xs font-medium text-[#627188] dark:text-[#94A3B8]">
                Company Console
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:bg-[#F8F9FD] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:bg-[#151933] dark:hover:text-[#F8FAFF]"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Filter Menu Search Input */}
      {!collapsed && (
        <div className="p-3 pb-2 shrink-0">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={sidebarFilter}
              onChange={(e) => setSidebarFilter(e.target.value)}
              placeholder="Filter menu..."
              aria-label="Filter navigation menu"
              className="h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:border-[#2400FF] focus:outline-none focus:ring-2 focus:ring-[#2400FF]/20 dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8] dark:focus:border-[#635BFF]"
            />
          </div>
        </div>
      )}

      {/* Scrollable Navigation Groups */}
      <nav
        aria-label="Company Admin Navigation"
        className="flex-1 overflow-y-auto px-2.5 py-2 space-y-5 no-scrollbar"
      >
        {/* GROUP 1: OVERVIEW */}
        <div className="space-y-1">
          {!collapsed && <p className={groupLabelCls}>Overview</p>}
          {matchesFilter("Platform Overview") && (
            <button
              type="button"
              title="Platform Overview"
              aria-current={activeTab === "overview" ? "page" : undefined}
              onClick={() => navigateTab("overview")}
              className={navBtnCls(activeTab === "overview", collapsed)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <LayoutDashboard className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">Platform Overview</span>}
              </span>
            </button>
          )}
          {canAccessPlatformTab(adminUser.platformRole, "analytics") &&
            (matchesFilter("Business Analytics") ||
              BUSINESS_ANALYTICS_SECTIONS.some((s) => matchesFilter(s.label))) && (
              <div>
                <button
                  type="button"
                  title="Business Analytics"
                  aria-expanded={!collapsed && analyticsMenuOpen}
                  onClick={() => {
                    if (collapsed) {
                      navigateAnalyticsSection("overview");
                    } else if (activeTab === "analytics") {
                      setAnalyticsMenuOpen((v) => !v);
                    } else {
                      navigateAnalyticsSection(analyticsSection);
                    }
                  }}
                  className={navBtnCls(activeTab === "analytics", collapsed)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <BarChart3 className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">Business Analytics</span>}
                  </span>
                  {!collapsed && (
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform ${
                        analyticsMenuOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </button>

                {!collapsed && (analyticsMenuOpen || Boolean(filterNorm)) && (
                  <div className="mt-1 ml-4 space-y-0.5 border-l border-[#E5E7F2] pl-2.5 dark:border-[#29304D]">
                    {BUSINESS_ANALYTICS_SECTIONS.filter(
                      (s) => matchesFilter(s.label) || matchesFilter("Business Analytics"),
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        aria-current={
                          activeTab === "analytics" && analyticsSection === s.id
                            ? "page"
                            : undefined
                        }
                        onClick={() => navigateAnalyticsSection(s.id)}
                        className={subBtnCls(
                          activeTab === "analytics" && analyticsSection === s.id,
                        )}
                      >
                        <span className="truncate">{s.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          {(matchesFilter("Tasks & Projects") ||
            matchesFilter("Tasks") ||
            matchesFilter("Projects") ||
            TASKS_SUBVIEWS.some((s) => matchesFilter(s.label))) && (
            <div>
              <button
                type="button"
                title="Tasks & Projects"
                aria-expanded={!collapsed && tasksMenuOpen}
                onClick={() => {
                  if (collapsed) {
                    setTasksSubView("overview");
                    navigateTab("tasks");
                  } else if (activeTab === "tasks" || activeTab === "projects") {
                    setTasksMenuOpen((v) => !v);
                  } else {
                    setTasksMenuOpen(true);
                    setTasksSubView("overview");
                    navigateTab("tasks");
                  }
                }}
                className={navBtnCls(
                  activeTab === "tasks" || activeTab === "projects",
                  collapsed,
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <CheckSquare className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">Tasks &amp; Projects</span>}
                </span>
                {!collapsed && (
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      tasksMenuOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>

              {!collapsed && (tasksMenuOpen || Boolean(filterNorm)) && (
                <div className="mt-1 ml-4 space-y-0.5 border-l border-[#E5E7F2] pl-2.5 dark:border-[#29304D]">
                  {TASKS_SUBVIEWS.filter(
                    (s) =>
                      matchesFilter(s.label) ||
                      matchesFilter("Tasks & Projects") ||
                      matchesFilter("Tasks"),
                  ).map((s) => {
                    const isSubActive =
                      (activeTab === "tasks" || activeTab === "projects") &&
                      tasksSubView === s.id;
                    const badge =
                      s.id === "my-tasks" && taskBadges.myTasks > 0
                        ? { count: taskBadges.myTasks, cls: "bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]" }
                        : s.id === "approvals" && taskBadges.pendingApprovals > 0
                          ? { count: taskBadges.pendingApprovals, cls: "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]" }
                          : s.id === "overdue" && taskBadges.overdueTasks > 0
                            ? { count: taskBadges.overdueTasks, cls: "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]" }
                            : null;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-current={isSubActive ? "page" : undefined}
                        onClick={() => {
                          setTasksSubView(s.id);
                          navigateTab(s.id === "projects" ? "projects" : "tasks");
                        }}
                        className={`${subBtnCls(isSubActive)} flex items-center justify-between gap-2`}
                      >
                        <span className="truncate">{s.label}</span>
                        {badge && (
                          <span
                            className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${badge.cls}`}
                          >
                            {badge.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* GROUP 2: CUSTOMER MANAGEMENT */}
        <div className="space-y-1">
          {!collapsed && <p className={groupLabelCls}>Customer Management</p>}
          {(matchesFilter("Clients") ||
            matchesFilter("Schools") ||
            matchesFilter("Academics & Tree") ||
            matchesFilter("Students") ||
            matchesFilter("Parents & Guardians") ||
            matchesFilter("Promotions") ||
            matchesFilter("Global Users")) && (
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
                className={navBtnCls(isClientsActive, collapsed)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Briefcase className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">Clients</span>}
                </span>
                {!collapsed && (
                  <span className="flex items-center gap-1.5 shrink-0">
                    {schools.length > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          isClientsActive
                            ? "bg-[#2400FF] text-white dark:bg-[#635BFF]"
                            : "bg-[#F2EFFF] text-[#2400FF] dark:bg-[#151933] dark:text-[#A78BFA]"
                        }`}
                      >
                        {schools.length}
                      </span>
                    )}
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        clientsMenuOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                )}
              </button>

              {!collapsed && (clientsMenuOpen || Boolean(filterNorm)) && (
                <div className="mt-1 ml-4 space-y-0.5 border-l border-[#E5E7F2] pl-2.5 dark:border-[#29304D]">
                  {(
                    [
                      { tab: "schools", label: "Schools", title: "Schools", icon: Building2 },
                      { tab: "academics", label: "Academics & Tree", title: "Academics & Tree", icon: BookOpen },
                      { tab: "students", label: "Students", title: "Students", icon: GraduationCap },
                      { tab: "parents", label: "Parents & Guardians", title: "Parents & Guardians", icon: Users },
                      { tab: "promotions", label: "Promotions", title: "Promotions", icon: TrendingUp },
                      { tab: "users", label: "Global Users", title: "Global Users", icon: Users },
                    ] as const
                  )
                    .filter((item) => matchesFilter(item.label))
                    .map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.tab}
                          type="button"
                          title={item.title}
                          aria-current={activeTab === item.tab ? "page" : undefined}
                          onClick={() => navigateTab(item.tab)}
                          className={subBtnCls(activeTab === item.tab)}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* GROUP 3: SUBSCRIPTIONS & BILLING */}
        <div className="space-y-1">
          {!collapsed && <p className={groupLabelCls}>Subscriptions &amp; Billing</p>}
          {(matchesFilter("Plans & Billing") ||
            matchesFilter("Subscription Plans") ||
            matchesFilter("Feature Engine") ||
            matchesFilter("Active Subscriptions") ||
            matchesFilter("Coupons & Offers")) && (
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
                className={navBtnCls(activeTab === "billing", collapsed)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <CreditCard className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">Plans &amp; Billing</span>}
                </span>
                {!collapsed && (
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      billingMenuOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>
              {!collapsed && billingMenuOpen && (
                <div className="mt-1 ml-4 space-y-0.5 border-l border-[#E5E7F2] pl-2.5 dark:border-[#29304D]">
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
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setPlansSubView(item.id);
                        navigateTab("billing");
                      }}
                      className={subBtnCls(activeTab === "billing" && plansSubView === item.id)}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {matchesFilter("Sales & Invoicing") && (
            <button
              type="button"
              title="Sales & Invoicing"
              aria-current={activeTab === "sales" ? "page" : undefined}
              onClick={() => navigateTab("sales")}
              className={navBtnCls(activeTab === "sales", collapsed)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <TrendingUp className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">Sales &amp; Invoicing</span>}
              </span>
            </button>
          )}
        </div>

        {/* GROUP 4: SALES & SUPPORT */}
        <div className="space-y-1">
          {!collapsed && <p className={groupLabelCls}>Sales &amp; Support</p>}
          {matchesFilter("Comms & Live Calls") && (
            <button
              type="button"
              title="Comms & Live Calls"
              aria-current={activeTab === "comms" ? "page" : undefined}
              onClick={() => navigateTab("comms")}
              className={navBtnCls(activeTab === "comms", collapsed)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Megaphone className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">Comms &amp; Live Calls</span>}
              </span>
            </button>
          )}
          {matchesFilter("Support & Feedback") && (
            <button
              type="button"
              title="Support & Feedback"
              aria-current={activeTab === "support" ? "page" : undefined}
              onClick={() => navigateTab("support")}
              className={navBtnCls(activeTab === "support", collapsed)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Headphones className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">Support &amp; Feedback</span>}
              </span>
              {!collapsed && overview.kpis.openSupportTickets > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FFFBEB] px-1.5 text-[11px] font-semibold tabular-nums text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]">
                  {overview.kpis.openSupportTickets}
                </span>
              )}
            </button>
          )}
          {matchesFilter("Announcements") && (
            <button
              type="button"
              title="Announcements"
              aria-current={activeTab === "announcements" ? "page" : undefined}
              onClick={() => navigateTab("announcements")}
              className={navBtnCls(activeTab === "announcements", collapsed)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Bell className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">Announcements</span>}
              </span>
            </button>
          )}
          {canAccessPlatformTab(adminUser.platformRole, "cms") &&
            matchesFilter("Website CMS") && (
              <button
                type="button"
                title="Website CMS"
                aria-current={activeTab === "cms" ? "page" : undefined}
                onClick={() => navigateTab("cms")}
                className={navBtnCls(activeTab === "cms", collapsed)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <BookOpen className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">Website CMS</span>}
                </span>
              </button>
            )}
        </div>

        {/* GROUP 5: COMPANY OPERATIONS */}
        <div className="space-y-1">
          {!collapsed && <p className={groupLabelCls}>Company Operations</p>}
          {(
            [
              { tab: "employees", label: "Employees", icon: Users },
              { tab: "recruitment", label: "Recruitment", icon: UserPlus },
              { tab: "attendance", label: "Attendance", icon: CalendarCheck },
              { tab: "leaves", label: "Leave & Holidays", icon: CalendarClock },
              { tab: "payroll", label: "Payroll", icon: IndianRupee },
              { tab: "expenses", label: "Expenses", icon: Receipt },
              { tab: "documents", label: "Documents", icon: FileText },
              { tab: "reports", label: "Reports", icon: BarChart3 },
            ] as const
          )
            .filter((item) => matchesFilter(item.label))
            .map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.tab}>
                  <button
                    type="button"
                    title={item.label}
                    aria-current={activeTab === item.tab ? "page" : undefined}
                    onClick={() => {
                      if (item.tab === "employees") setEmployeesSubView("all");
                      navigateTab(item.tab);
                    }}
                    className={navBtnCls(activeTab === item.tab, collapsed)}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </span>
                  </button>

                  {item.tab === "employees" && activeTab === "employees" && !collapsed && (
                    <div className="ml-4 mt-1 space-y-0.5 border-l border-[#E5E7F2] pl-2.5 dark:border-[#29304D]">
                      {(
                        [
                          { id: "all", label: "All Employees" },
                          { id: "add", label: "Add Employee" },
                          { id: "departments", label: "Departments" },
                          { id: "designations", label: "Designations" },
                          { id: "org-chart", label: "Organization Chart" },
                        ] as const
                      ).map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setEmployeesSubView(sub.id)}
                          className={subBtnCls(employeesSubView === sub.id)}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0" aria-hidden="true" />
                          <span className="truncate">{sub.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
        </div>

        {/* GROUP 6: PLATFORM & SECURITY */}
        <div className="space-y-1 pb-4">
          {!collapsed && <p className={groupLabelCls}>Platform &amp; Security</p>}
          {(matchesFilter("Security & Health") ||
            matchesFilter("Company Admins") ||
            matchesFilter("Audit & Health") ||
            matchesFilter("Live Fleet Monitor")) && (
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
                className={navBtnCls(
                  activeTab === "audit" || activeTab === "admins" || activeTab === "fleet",
                  collapsed,
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <ShieldCheck className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">Security &amp; Health</span>}
                </span>
                {!collapsed && (
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      securityMenuOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>
              {!collapsed && securityMenuOpen && (
                <div className="mt-1 ml-4 space-y-0.5 border-l border-[#E5E7F2] pl-2.5 dark:border-[#29304D]">
                  <button
                    type="button"
                    onClick={() => navigateTab("admins")}
                    className={subBtnCls(activeTab === "admins")}
                  >
                    <UserCog className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Company Admins</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTab("audit")}
                    className={subBtnCls(activeTab === "audit")}
                  >
                    <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Audit &amp; Health</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTab("fleet")}
                    className={subBtnCls(activeTab === "fleet")}
                  >
                    <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Live Fleet Monitor</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {matchesFilter("Settings") && (
            <button
              type="button"
              title="Settings"
              aria-current={activeTab === "settings" ? "page" : undefined}
              onClick={() => navigateTab("settings")}
              className={navBtnCls(activeTab === "settings", collapsed)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Settings className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">System Settings</span>}
              </span>
            </button>
          )}
        </div>
      </nav>

      {/* Sidebar Footer: Environment Badge */}
      <div className="shrink-0 border-t border-[#E5E7F2] p-3.5 dark:border-[#29304D]">
        {collapsed ? (
          <button
            type="button"
            title="Sign Out"
            aria-label="Sign Out"
            onClick={handleLogout}
            className="flex h-9 w-full items-center justify-center rounded-[10px] border border-[#E5E7F2] text-[#DC2626] hover:bg-[#FEF2F2] dark:border-[#29304D] dark:text-[#EF4444] dark:hover:bg-[#7F1D1D]/40"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 font-medium text-[#0B1035] dark:text-[#F8FAFF]">
              <span
                role="status"
                aria-label="Operational status"
                className={`h-2.5 w-2.5 rounded-full ${
                  overview.health.databaseConnected
                    ? "bg-[#059669] dark:bg-[#10B981]"
                    : "bg-[#D97706] dark:bg-[#F59E0B]"
                }`}
              />
              <span>Company Console</span>
            </span>
            <span className="text-[#627188] dark:text-[#94A3B8]">v2.4</span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen overflow-x-clip bg-[#F5F6FC] text-[#475569] dark:bg-[#07091A] dark:text-[#CBD5E1]">
      {/* Desktop Collapsible Sidebar (248px / 72px) */}
      <aside
        className={`hidden lg:flex lg:flex-col shrink-0 sticky top-0 h-screen border-r border-[#E5E7F2] bg-white transition-all duration-[220ms] dark:border-[#29304D] dark:bg-[#090C20] ${
          sidebarCollapsed ? "w-[72px]" : "w-[248px]"
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B1035]/40 backdrop-blur-[2px] dark:bg-[#07091A]/75"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative flex h-full w-[248px] max-w-[85vw] flex-col border-r border-[#E5E7F2] bg-white shadow-2xl dark:border-[#29304D] dark:bg-[#090C20]">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Navbar (68px) */}
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-3 border-b border-[#E5E7F2] bg-white px-4 sm:px-6 dark:border-[#29304D] dark:bg-[#0D1026]">
          <div className="flex min-w-0 items-center gap-3">
            {/* Mobile Menu Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#E5E7F2] bg-white text-[#475569] hover:bg-[#F8F9FD] hover:text-[#0B1035] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:bg-[#151933]"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            {/* Desktop Sidebar Collapse Toggle (preserves Collapse/Expand aria-label contract) */}
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden lg:inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#E5E7F2] bg-white text-[#475569] hover:bg-[#F8F9FD] hover:text-[#0B1035] cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:bg-[#151933] dark:hover:text-[#F8FAFF]"
            >
              {sidebarCollapsed ? (
                <ChevronsRight className="h-5 w-5" aria-hidden="true" />
              ) : (
                <ChevronsLeft className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            <BrandLogo
              variant="icon"
              className="lg:hidden shrink-0"
              imgClassName="h-7 w-7"
              asLink={false}
            />

            <h1 className="sr-only">Company Admin Panel</h1>

            {/* Breadcrumb Navigation */}
            <nav
              aria-label="Breadcrumb"
              className="hidden sm:flex min-w-0 items-center gap-1.5 text-[13px] text-[#627188] dark:text-[#94A3B8]"
            >
              <span className="truncate">ScholoNix Console</span>
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate hidden xl:inline">{breadcrumbMeta.section}</span>
              <ChevronRight className="h-4 w-4 shrink-0 hidden xl:inline" aria-hidden="true" />
              <span className="truncate font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                {breadcrumbMeta.label}
              </span>
            </nav>
          </div>

          {/* Right Navbar Controls */}
          <div ref={headerMenusRef} className="flex shrink-0 items-center gap-2">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setQuickSearchOpen(true)}
              aria-label="Search schools, invoices, tickets"
              className="inline-flex h-10 w-10 md:w-56 items-center justify-center md:justify-between gap-2 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] md:px-3 text-[13px] text-[#627188] hover:border-[#2400FF] cursor-pointer dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8] dark:hover:border-[#635BFF]"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline truncate">Search schools...</span>
              </span>
              <kbd className="hidden lg:inline-block rounded-[6px] border border-[#E5E7F2] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#627188] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#94A3B8]">
                Ctrl+K
              </kbd>
            </button>

            {/* Quick Create Dropdown */}
            <div className="relative hidden sm:block">
              <button
                type="button"
                aria-expanded={quickCreateOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setQuickCreateOpen((v) => !v);
                  setNotificationsOpen(false);
                  setProfileMenuOpen(false);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-[#2400FF] px-3.5 text-sm font-medium text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Quick Create</span>
              </button>

              {quickCreateOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-52 rounded-[12px] border border-[#E5E7F2] bg-white p-1.5 shadow-xl space-y-0.5 z-50 dark:border-[#29304D] dark:bg-[#11152D]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setQuickCreateOpen(false);
                      setProvisionModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2 rounded-[8px] px-3 py-2 text-left text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
                  >
                    <Building2 className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
                    <span>New School</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => navigateTab("announcements")}
                    className="w-full flex items-center gap-2 rounded-[8px] px-3 py-2 text-left text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
                  >
                    <Megaphone className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
                    <span>Post Notice</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => navigateTab("billing")}
                    className="w-full flex items-center gap-2 rounded-[8px] px-3 py-2 text-left text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
                  >
                    <CreditCard className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
                    <span>Manage Billing</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setEmployeesSubView("add");
                      navigateTab("employees");
                    }}
                    className="w-full flex items-center gap-2 rounded-[8px] px-3 py-2 text-left text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
                  >
                    <UserPlus className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
                    <span>Add Employee</span>
                  </button>
                </div>
              )}
            </div>

            <ThemeToggle />

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => {
                  setNotificationsOpen((v) => !v);
                  setQuickCreateOpen(false);
                  setProfileMenuOpen(false);
                }}
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#E5E7F2] bg-white text-[#475569] hover:bg-[#F8F9FD] hover:text-[#0B1035] cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:bg-[#151933]"
              >
                <Bell className="h-5 w-5" aria-hidden="true" />
                {alertCount > 0 && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#DC2626] dark:bg-[#EF4444]" />
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-[14px] border border-[#E5E7F2] bg-white p-3.5 shadow-xl space-y-2.5 z-50 dark:border-[#29304D] dark:bg-[#11152D]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                      Platform Alerts ({alertCount})
                    </p>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-xs font-medium text-[#627188] hover:text-[#0B1035] cursor-pointer dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    >
                      Close
                    </button>
                  </div>
                  {overview.expiringTrials.length === 0 && overview.kpis.openSupportTickets === 0 ? (
                    <p className="py-3 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                      No pending trial expirations or open tickets.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {overview.kpis.openSupportTickets > 0 && (
                        <button
                          type="button"
                          onClick={() => navigateTab("support")}
                          className="w-full text-left rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B] cursor-pointer dark:border-[#991B1B] dark:bg-[#7F1D1D]/50 dark:text-[#FECACA]"
                        >
                          {overview.kpis.openSupportTickets} open support &amp; feedback tickets →
                        </button>
                      )}
                      {overview.expiringTrials.slice(0, 4).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleSelectSchoolFromAnywhere(s.id)}
                          className="w-full text-left rounded-[10px] border border-[#E5E7F2] bg-[#F8F9FD] px-3 py-2 text-xs hover:border-[#2400FF] cursor-pointer dark:border-[#29304D] dark:bg-[#151933]"
                        >
                          <p className="font-semibold text-[#0B1035] truncate dark:text-[#F8FAFF]">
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
              className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#E5E7F2] bg-white text-[#475569] hover:bg-[#F8F9FD] hover:text-[#0B1035] cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:bg-[#151933]"
            >
              <HelpCircle className="h-5 w-5" aria-hidden="true" />
            </button>

            {/* Admin Profile Dropdown */}
            <div className="relative pl-2 border-l border-[#E5E7F2] dark:border-[#29304D]">
              <button
                type="button"
                aria-expanded={profileMenuOpen}
                onClick={() => {
                  setProfileMenuOpen((v) => !v);
                  setQuickCreateOpen(false);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-2 rounded-[10px] p-1 hover:bg-[#F8F9FD] cursor-pointer dark:hover:bg-[#151933]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E1DFFF] text-[13px] font-semibold text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  {getInitials(adminUser.name)}
                </span>
                <span className="hidden xl:block text-left leading-tight">
                  <span className="block max-w-[120px] truncate text-[13px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    {adminUser.name}
                  </span>
                  <span className="block text-[11px] text-[#627188] dark:text-[#94A3B8]">
                    {adminUser.platformRole || "SUPER_ADMIN"}
                  </span>
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-[12px] border border-[#E5E7F2] bg-white p-1.5 shadow-xl space-y-0.5 z-50 dark:border-[#29304D] dark:bg-[#11152D]">
                  <div className="px-3 py-2 border-b border-[#E5E7F2] dark:border-[#29304D]">
                    <p className="text-xs font-semibold text-[#0B1035] truncate dark:text-[#F8FAFF]">
                      {adminUser.name}
                    </p>
                    <p className="text-xs text-[#627188] truncate dark:text-[#94A3B8]">
                      {adminUser.email || "Company Super Admin"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTab("settings")}
                    className="w-full flex items-center gap-2 rounded-[8px] px-3 py-2 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
                  >
                    <Settings className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
                    <span>Settings &amp; Passkeys</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTab("admins")}
                    className="w-full flex items-center gap-2 rounded-[8px] px-3 py-2 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
                  >
                    <UserCog className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
                    <span>Team &amp; 2FA Controls</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 rounded-[8px] px-3 py-2 text-[13px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer dark:text-[#EF4444] dark:hover:bg-[#7F1D1D]/40"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Dashboard Workspace */}
        <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 p-4 sm:p-6">
          {toast && (
            <div
              role={toast.type === "error" ? "alert" : "status"}
              className={`flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-xs font-semibold ${
                toast.type === "success"
                  ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-[#047857] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]"
              }`}
            >
              <span className="flex items-center gap-2">
                {toast.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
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
                className="rounded-[16px] border border-[#FDE68A] bg-[#FFFBEB] p-6 text-sm font-semibold text-[#92400E] dark:border-[#92400E] dark:bg-[#78350F]/40 dark:text-[#FDE68A]"
              >
                Your role ({adminUser.platformRole || "ADMIN"}) does not have permission to access
                the <span className="font-bold uppercase">{activeTab}</span> module.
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

                {activeTab === "analytics" && (
                  <PlatformBusinessAnalyticsTab
                    activeSection={analyticsSection}
                    onChangeSection={navigateAnalyticsSection}
                    onSelectSchool={handleSelectSchoolFromAnywhere}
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

                {(activeTab === "tasks" || activeTab === "projects") && (
                  <PlatformTasksProjectsTab
                    currentAdminId={adminUser.id}
                    currentAdminName={adminUser.name}
                    currentPlatformRole={adminUser.platformRole ?? "SUPER_ADMIN"}
                    activeView={tasksSubView}
                    onChangeView={(view) => {
                      setTasksSubView(view);
                      if (view === "projects" && activeTab !== "projects") {
                        navigateTab("projects");
                      } else if (view !== "projects" && activeTab !== "tasks") {
                        navigateTab("tasks");
                      }
                    }}
                    onBadgesChange={setTaskBadges}
                    onToast={showToast}
                  />
                )}

                {(activeTab === "recruitment" ||
                  activeTab === "attendance" ||
                  activeTab === "leaves" ||
                  activeTab === "payroll" ||
                  activeTab === "expenses" ||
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

                {activeTab === "cms" && (
                  <PlatformWebsiteCmsTab
                    adminRole={adminUser.platformRole}
                    onToast={showToast}
                  />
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

      {/* Shared Provision Modal */}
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
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickSearchOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#0B1035]/45 p-4 pt-12 backdrop-blur-[4px] dark:bg-[#07091A]/75"
        >
          <div className="w-full max-w-lg space-y-3 rounded-[16px] border border-[#E5E7F2] bg-white p-4 shadow-2xl dark:border-[#29304D] dark:bg-[#11152D]">
            <div className="flex items-center gap-2 border-b border-[#E5E7F2] pb-2.5 dark:border-[#29304D]">
              <Search className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
              <input
                type="text"
                autoFocus
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Type School Name, SNX Unique ID, city, or email..."
                className="flex-1 bg-transparent text-sm text-[#0B1035] placeholder:text-[#627188] focus:outline-none dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
              />
              <button
                type="button"
                onClick={() => setQuickSearchOpen(false)}
                className="rounded-[6px] border border-[#E5E7F2] px-2 py-0.5 text-xs font-medium text-[#627188] cursor-pointer dark:border-[#29304D] dark:text-[#94A3B8]"
              >
                Esc
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1">
              {quickResults.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                  No matching schools
                </p>
              ) : (
                quickResults.map((e) => (
                  <button
                    key={e.school.id}
                    type="button"
                    onClick={() => handleSelectSchoolFromAnywhere(e.school.id)}
                    className="w-full flex items-center justify-between gap-2 rounded-[10px] px-3 py-2 text-left text-xs hover:bg-[#F8F9FD] cursor-pointer dark:hover:bg-[#151933]"
                  >
                    <div>
                      <p className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                        {e.school.name}
                      </p>
                      <p className="font-mono text-xs text-[#2400FF] dark:text-[#A78BFA]">
                        {e.school.uniqueId || e.school.slug} · {e.school.city || "—"}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">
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
