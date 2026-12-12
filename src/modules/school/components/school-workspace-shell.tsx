"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSchoolShellLayoutContext } from "./school-persistent-layout";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";

const GlobalSearchModal = dynamic(
  () => import("./global-search-modal").then((m) => m.GlobalSearchModal),
  { ssr: false },
);
export { buildSchoolRoute };
import {
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";

import type { AdmissionsTab } from "@/modules/school/admissions/types";
import type { StudentNavSection } from "@/modules/students/types";
import type { ParentNavSection } from "@/modules/parents/types";
import type { AcademicNavSection } from "@/modules/academics/types";
import type {
  EffectiveTenantEntitlements,
  FeatureModuleKey,
} from "@/modules/platform/feature-engine";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import {
  ACCORDION_ICONS,
  ACADEMICS_SUB_ITEMS,
  ADMISSIONS_SUB_ITEMS,
  ATTENDANCE_SUB_ITEMS,
  COMMUNICATIONS_SUB_ITEMS,
  EXAMS_SUB_ITEMS,
  FEES_SUB_ITEMS,
  LIBRARY_SUB_ITEMS,
  PORTAL_LINKS,
  RESOURCES_SUB_ITEMS,
  SETTINGS_SUB_ITEMS,
  SHELL_DIRECT_GROUPS,
  STAFF_SUB_ITEMS,
  STUDENTS_SUB_ITEMS,
  TRANSPORT_SUB_ITEMS,
  type AccordionGroupId,
  type DirectNavItemConfig,
  type SchoolShellNavKey,
  type SchoolShellSubNavKey,
} from "./school-shell-nav-config";
import { SchoolShellNotificationsPopover } from "./school-shell-notifications-popover";

export interface SchoolShellSchool {
  id: string;
  name: string;
  slug: string;
  uniqueId?: string | null;
  code: string;
  affiliationBoard: string;
  contactEmail?: string | null;
  contactPhone?: string | null;
}

export interface SchoolShellUser {
  id: string;
  name: string;
  displayRole: string;
  avatarInitials: string;
  email: string | null;
  phone: string | null;
}

export interface SchoolWorkspaceShellProps {
  school: SchoolShellSchool;
  user: SchoolShellUser;
  activeNav: SchoolShellNavKey;
  activeSubNav?: SchoolShellSubNavKey;
  activeAdmissionsTab?: AdmissionsTab;
  onSelectAdmissionsTab?: (tab: AdmissionsTab) => void;
  onSelectAcademicsNav?: (navKey: "academics" | "teachers" | "students" | "parents") => void;
  onPrefetchAcademicsNav?: (navKey: "academics" | "teachers" | "students" | "parents") => void;
  onSelectAcademicSection?: (section: AcademicNavSection) => void;
  activeAcademicSection?: AcademicNavSection;
  activeStudentSection?: StudentNavSection;
  activeParentSection?: ParentNavSection;
  entitlements?: EffectiveTenantEntitlements;
  academicSessionLabel?: string;
  noticeCount?: number;
  onOpenSearch?: () => void;
  isPersistentHost?: boolean;
  children: React.ReactNode;
}

type FlyoutKey = AccordionGroupId | "portals";

interface FlyoutPosition {
  key: FlyoutKey;
  topPx?: number;
  bottomPx?: number;
}

const ACTIVE_PILL_CLS =
  "bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white shadow-[0_6px_18px_rgba(109,40,217,0.32)]";

const OPEN_GROUP_CLS =
  "bg-[#F3E8FF] text-[#6D28D9] dark:bg-[#1E1B4B] dark:text-[#A78BFA]";

const IDLE_PILL_CLS =
  "text-[#475569] hover:bg-[#F5F3FF] hover:text-[#6D28D9] dark:text-[#94A3B8] dark:hover:bg-[#1E1B4B]/70 dark:hover:text-[#F8FAFC]";

const SUBMENU_CONTAINER_CLS =
  "mt-1 ml-3.5 space-y-0.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 text-[11px] font-medium text-[#475569] dark:border-[#2E2A69] dark:bg-[#0B0F24]/70 dark:text-[#94A3B8]";

const SUBMENU_UP_CONTAINER_CLS =
  "mb-1 ml-3.5 space-y-0.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 text-[11px] font-medium text-[#475569] dark:border-[#2E2A69] dark:bg-[#0B0F24]/70 dark:text-[#94A3B8]";

const SUBLINK_ACTIVE_CLS =
  "border-[#7C3AED] bg-white font-bold text-[#6D28D9] shadow-[0_4px_12px_rgba(124,58,237,0.12)] dark:border-[#8B5CF6] dark:bg-[#1E1B4B] dark:text-[#A78BFA]";

const SUBLINK_IDLE_CLS =
  "border-transparent text-[#475569] hover:border-[#7C3AED]/70 hover:bg-white hover:text-[#6D28D9] dark:text-[#94A3B8] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1E1B4B]/60 dark:hover:text-[#F8FAFC]";

function SchoolShellSyncBridge({
  children,
  ...rest
}: SchoolWorkspaceShellProps) {
  const { syncShellProps } = useSchoolShellLayoutContext();

  useEffect(() => {
    syncShellProps(rest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    rest.school.id,
    rest.school.name,
    rest.school.slug,
    rest.user.id,
    rest.activeNav,
    rest.activeSubNav,
    rest.activeAdmissionsTab,
    rest.activeAcademicSection,
    rest.activeStudentSection,
    rest.activeParentSection,
    rest.academicSessionLabel,
    rest.noticeCount,
    rest.entitlements,
    rest.onSelectAdmissionsTab,
    rest.onSelectAcademicsNav,
    rest.onPrefetchAcademicsNav,
    rest.onSelectAcademicSection,
    rest.onOpenSearch,
    syncShellProps,
  ]);

  return <>{children}</>;
}

export function SchoolWorkspaceShell(props: SchoolWorkspaceShellProps) {
  const { isInsidePersistentLayout } = useSchoolShellLayoutContext();
  if (!props.isPersistentHost && isInsidePersistentLayout) {
    return <SchoolShellSyncBridge {...props} />;
  }
  return <SchoolWorkspaceShellInner {...props} />;
}

function SchoolWorkspaceShellInner({
  school,
  user,
  activeNav,
  activeSubNav,
  activeAdmissionsTab,
  onSelectAdmissionsTab,
  onSelectAcademicsNav,
  onPrefetchAcademicsNav,
  onSelectAcademicSection,
  activeAcademicSection,
  activeStudentSection,
  entitlements,
  academicSessionLabel,
  noticeCount = 0,
  onOpenSearch,
  children,
}: SchoolWorkspaceShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [clientPath, setClientPath] = useState(pathname ?? "");
  const [clientTab, setClientTab] = useState<string | null>(searchParams?.get("tab") ?? null);

  useEffect(() => {
    setClientPath(pathname ?? "");
    setClientTab(searchParams?.get("tab") ?? null);
  }, [pathname, searchParams]);

  useEffect(() => {
    const onNavSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ path?: string; tab?: string | null }>).detail;
      if (detail?.path !== undefined) setClientPath(detail.path);
      if (detail?.tab !== undefined) setClientTab(detail.tab);
    };
    window.addEventListener("scholonix:nav-sync", onNavSync);
    return () => window.removeEventListener("scholonix:nav-sync", onNavSync);
  }, []);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  const handleOpenSearch = useCallback(() => {
    if (onOpenSearch) {
      onOpenSearch();
      return;
    }
    setSearchModalOpen(true);
  }, [onOpenSearch]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (onOpenSearch) {
          onOpenSearch();
        } else {
          setSearchModalOpen((prev) => !prev);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpenSearch]);

  const inAcademicsHub =
    activeNav === "academics" ||
    activeNav === "students" ||
    activeNav === "parents";

  const getInitialOpenGroup = (): AccordionGroupId | null => {
    if (activeNav === "admissions") return "admissions";
    if (activeNav === "academics") return "academics";
    if (activeNav === "students" || activeNav === "parents") return "students";
    if (activeNav === "attendance") return "attendance";
    if (activeNav === "exams") return "exams";
    if (activeNav === "fees") return "fees";
    if (activeNav === "staff" || activeNav === "teachers" || activeSubNav === "add-teacher") return "staff";
    if (activeNav === "resources") return "resources";
    if (activeNav === "library") return "library";
    if (activeNav === "transport") return "transport";
    if (activeNav === "communications") return "communications";
    if (activeNav === "settings") return "settings";
    return null;
  };
  const [openMenuGroup, setOpenMenuGroup] = useState<AccordionGroupId | null>(getInitialOpenGroup);

  const admissionsOpen = openMenuGroup === "admissions";
  const academicsOpen = openMenuGroup === "academics";
  const studentsOpen = openMenuGroup === "students";
  const attendanceOpen = openMenuGroup === "attendance";
  const examsOpen = openMenuGroup === "exams";
  const feesOpen = openMenuGroup === "fees";
  const staffOpen = openMenuGroup === "staff";
  const resourcesOpen = openMenuGroup === "resources";
  const libraryOpen = openMenuGroup === "library";
  const transportOpen = openMenuGroup === "transport";
  const communicationsOpen = openMenuGroup === "communications";
  const settingsOpen = openMenuGroup === "settings";

  const toggleMenuGroup = (group: AccordionGroupId) => {
    setOpenMenuGroup((prev) => (prev === group ? null : group));
  };

  const [activeFlyout, setActiveFlyout] = useState<FlyoutPosition | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [navigatingNav, setNavigatingNav] = useState<string | null>(null);
  const [portalModal, setPortalModal] = useState<"support" | "feedback" | null>(null);

  const userMenuRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);

  // In-portal Support & Feedback submission state
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [rating, setRating] = useState<number>(5);
  const [feedbackCategory, setFeedbackCategory] = useState<
    "General Experience" | "Feature Request" | "Bug Report" | "Design & Usability" | "Administration & Billing"
  >("General Experience");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitFeedbackMsg, setSubmitFeedbackMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const dashboardHref = buildSchoolRoute(school.slug);
  const profileHref = buildSchoolRoute(school.slug, "profile");
  const helpHref = buildSchoolRoute(school.slug, "help");
  const isMiniRail = !desktopSidebarOpen && !mobileSidebarOpen;

  useEffect(() => {
    if (!openMenuGroup || isMiniRail || typeof window === "undefined") return;
    const raf = window.requestAnimationFrame(() => {
      const submenuEl = document.getElementById(`${openMenuGroup}-submenu`);
      submenuEl?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [openMenuGroup, isMiniRail]);

  useEffect(() => {
    setNavigatingNav(null);
    setActiveFlyout(null);
  }, [activeNav, dashboardHref]);

  useEffect(() => {
    if (typeof router.prefetch !== "function") return;
    const routesToWarm = [
      dashboardHref,
      buildSchoolRoute(school.slug, "admissions?tab=overview"),
      buildSchoolRoute(school.slug, "academics"),
      buildSchoolRoute(school.slug, "attendance"),
      buildSchoolRoute(school.slug, "staff"),
      buildSchoolRoute(school.slug, "teachers/new"),
      buildSchoolRoute(school.slug, "teachers"),
      buildSchoolRoute(school.slug, "communications"),
      buildSchoolRoute(school.slug, "resources"),
      buildSchoolRoute(school.slug, "leaderboard"),
      buildSchoolRoute(school.slug, "documents"),
      buildSchoolRoute(school.slug, "library"),
      buildSchoolRoute(school.slug, "transport"),
      buildSchoolRoute(school.slug, "reports"),
      buildSchoolRoute(school.slug, "settings"),
    ];
    for (const target of routesToWarm) {
      router.prefetch(target);
    }
  }, [activeNav, dashboardHref, router, school.slug]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setUserMenuOpen(false);
        setActiveFlyout(null);
        setPortalModal(null);
        setMobileSidebarOpen(false);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (sidebarRef.current && !sidebarRef.current.contains(target)) {
        setActiveFlyout(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, []);

  const prefetchIfIdle = (href: string, active: boolean) => {
    if (!active && typeof router.prefetch === "function") {
      router.prefetch(href);
    }
  };

  const openOrToggleFlyout = (key: FlyoutKey, targetEl: HTMLElement | null) => {
    if (!targetEl) return;
    const rect = targetEl.getBoundingClientRect();
    const openUpward =
      key === "fees" ||
      key === "staff" ||
      key === "resources" ||
      key === "library" ||
      key === "transport" ||
      key === "communications" ||
      key === "settings" ||
      key === "portals" ||
      (typeof window !== "undefined" && rect.top > window.innerHeight * 0.55);

    if (openUpward && typeof window !== "undefined") {
      const bottomPx = Math.max(12, window.innerHeight - rect.bottom);
      setActiveFlyout((prev) => (prev?.key === key ? null : { key, bottomPx }));
      return;
    }

    const maxTop = typeof window !== "undefined" ? Math.max(72, window.innerHeight - 280) : rect.top;
    const topPx = Math.min(Math.max(64, rect.top), maxTop);
    setActiveFlyout((prev) => (prev?.key === key ? null : { key, topPx }));
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore network error during sign-out
    }
    router.push("/login");
  };

  const openSupportModal = (mode: "support" | "feedback") => {
    setUserMenuOpen(false);
    setSubmitFeedbackMsg(null);
    setSubject("");
    setMessage("");
    setPortalModal(mode);
  };

  const handleSubmitPortalForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitFeedbackMsg(null);
    setIsSubmitting(true);

    try {
      if (portalModal === "support") {
        const res = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: user.name,
            email: user.email || "noreply@scholonix.com",
            phone: user.phone || "",
            schoolName: school.name,
            role: user.displayRole,
            subject: subject.trim() || "School Workspace Support Request",
            message: message.trim(),
          }),
        });
        const contentType = res.headers.get("content-type") ?? "";
        const json = contentType.includes("application/json")
          ? await res.json()
          : null;
        if (!res.ok || !json?.success) {
          throw new Error(
            json?.message || `Server returned ${res.status}. Please try again in a moment.`,
          );
        }
        setSubmitFeedbackMsg({ type: "success", text: json.message });
      } else if (portalModal === "feedback") {
        const res = await fetch("/api/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category: feedbackCategory,
            rating,
            feedback: message.trim(),
            role: user.displayRole,
            email: user.email || "",
            schoolName: school.name,
          }),
        });
        const contentType = res.headers.get("content-type") ?? "";
        const json = contentType.includes("application/json")
          ? await res.json()
          : null;
        if (!res.ok || !json?.success) {
          throw new Error(
            json?.message || `Server returned ${res.status}. Please try again in a moment.`,
          );
        }
        setSubmitFeedbackMsg({ type: "success", text: json.message });
      }
      setSubject("");
      setMessage("");
    } catch (err: unknown) {
      setSubmitFeedbackMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Something went wrong. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderSectionLabel = (title: string) => (
    <div className={`pt-2 pb-0.5 ${isMiniRail ? "lg:px-1.5 lg:pt-2 lg:pb-0.5" : "px-2.5"}`}>
      <p
        className={`text-[9.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#8E96C0] ${
          isMiniRail ? "lg:hidden" : ""
        }`}
      >
        {title}
      </p>
      {isMiniRail && (
        <div className="hidden lg:block h-px w-full bg-[#E2E8F0]/90 dark:bg-[#252A4D]" />
      )}
    </div>
  );

  const isModuleEnabled = useCallback(
    (key: FeatureModuleKey) => (entitlements ? entitlements.modules[key] !== false : true),
    [entitlements],
  );

  const renderDirectNavItem = (item: DirectNavItemConfig) => {
    const directModuleMap: Partial<Record<DirectNavItemConfig["navKey"], FeatureModuleKey>> = {
      leaderboard: "leaderboard",
      documents: "documents",
      reports: "reportsExport",
    };
    const requiredModule = directModuleMap[item.navKey];
    if (requiredModule && !isModuleEnabled(requiredModule)) {
      return null;
    }
    const Icon = item.icon;
    const href = buildSchoolRoute(school.slug, item.subPath);
    const active = activeNav === item.navKey || navigatingNav === item.navKey;
    const showNoticeBadge = item.navKey === "communications" && noticeCount > 0;

    return (
      <Link
        key={item.navKey}
        href={href}
        title={isMiniRail ? item.label : undefined}
        onMouseEnter={() => prefetchIfIdle(href, active)}
        onFocus={() => prefetchIfIdle(href, active)}
        onClick={() => {
          setMobileSidebarOpen(false);
          setActiveFlyout(null);
          setOpenMenuGroup(null);
          if (activeNav !== item.navKey) setNavigatingNav(item.navKey);
        }}
        className={`group relative flex items-center rounded-[10px] text-[11.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
          isMiniRail
            ? "lg:mx-auto lg:h-9 lg:w-9 lg:justify-center lg:px-0 px-2.5 py-1.5 justify-between"
            : "justify-between px-2.5 py-1.5"
        } ${active ? ACTIVE_PILL_CLS : IDLE_PILL_CLS}`}
      >
        <div className={`flex items-center ${isMiniRail ? "lg:justify-center gap-2.5" : "gap-2.5 min-w-0"}`}>
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className={`truncate ${isMiniRail ? "lg:hidden" : ""}`}>{item.label}</span>
        </div>
        {!isMiniRail && showNoticeBadge ? (
          <span
            className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
              active
                ? "bg-white/20 text-white"
                : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
            }`}
          >
            {noticeCount}
          </span>
        ) : !isMiniRail ? (
          <ChevronRight
            className={`h-3 w-3 shrink-0 transition-transform group-hover:translate-x-0.5 ${
              active ? "text-white" : "text-[#CBD5E1] dark:text-[#4C5582]"
            }`}
            aria-hidden="true"
          />
        ) : null}
        {isMiniRail && showNoticeBadge && (
          <span className="hidden lg:block absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#0F172A]" />
        )}
      </Link>
    );
  };

  const renderAdmissionsSubLinks = () => (
    <>
      {ADMISSIONS_SUB_ITEMS.map((subItem) => {
        const isSubActive =
          activeNav === "admissions" &&
          ((activeAdmissionsTab ?? "overview") === subItem.tab ||
            (activeAdmissionsTab === "admitted" && subItem.tab === "archive"));
        const href = buildSchoolRoute(school.slug, `admissions?tab=${subItem.tab}`);
        return (
          <Link
            key={subItem.tab}
            href={href}
            aria-current={isSubActive ? "page" : undefined}
            onMouseEnter={() => prefetchIfIdle(href, activeNav === "admissions")}
            onFocus={() => prefetchIfIdle(href, activeNav === "admissions")}
            onClick={(e) => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              if (
                activeNav === "admissions" &&
                onSelectAdmissionsTab &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                e.button === 0
              ) {
                e.preventDefault();
                onSelectAdmissionsTab(subItem.tab);
              }
            }}
            className={`flex w-full items-center gap-2 rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isSubActive
                  ? "bg-[#7A38E5] dark:bg-[#29D8F5]"
                  : "bg-[#CBD5E1] dark:bg-[#4C5582]"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{subItem.label}</span>
          </Link>
        );
      })}
    </>
  );

  const renderStudentsSubLinks = () => {
    const upperRole = String(user.displayRole || "").toUpperCase();
    const canPromote =
      upperRole.includes("SUPER") ||
      upperRole.includes("ADMIN") ||
      upperRole.includes("PRINCIPAL");
    const canTransfer = canPromote;
    const visibleItems = STUDENTS_SUB_ITEMS.filter(
      (subItem) =>
        (!subItem.requiresPromote || canPromote) &&
        (!subItem.requiresTransfer || canTransfer),
    );
    return (
      <>
        {visibleItems.map((subItem) => {
          const isParentItem = subItem.navKey === "parents";
          const isSubActive = isParentItem
            ? activeNav === "parents"
            : activeNav === "students" &&
              ((subItem.section === "list" &&
                (activeStudentSection === "list" || activeStudentSection === "dashboard") &&
                subItem.label === "Student Directory") ||
                (subItem.section !== "list" && activeStudentSection === subItem.section));
          const href = buildSchoolRoute(school.slug, subItem.subPath);
          return (
            <Link
              key={subItem.label}
              href={href}
                aria-current={isSubActive ? "page" : undefined}
              onMouseEnter={() => {
                if (inAcademicsHub && onPrefetchAcademicsNav) {
                  onPrefetchAcademicsNav(subItem.navKey);
                } else {
                  prefetchIfIdle(href, false);
                }
              }}
              onClick={() => {
                setMobileSidebarOpen(false);
                setActiveFlyout(null);
                if (!inAcademicsHub) {
                  setNavigatingNav(subItem.navKey);
                }
              }}
              className={`flex w-full items-center gap-2 rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
              }`}
            >
              <span className="truncate">{subItem.label}</span>
            </Link>
          );
        })}
      </>
    );
  };

  const renderAcademicsSubLinks = () => (
    <>
      {ACADEMICS_SUB_ITEMS.map((subItem) => {
        const isSubActive =
          activeNav === "academics" &&
          (activeAcademicSection === subItem.section ||
            (subItem.section === "classes" && activeAcademicSection === "explorer"));
        const href = buildSchoolRoute(school.slug, subItem.subPath);
        return (
          <Link
            key={subItem.section}
            href={href}
            aria-current={isSubActive ? "page" : undefined}
            onMouseEnter={() => {
              if (inAcademicsHub && onPrefetchAcademicsNav) {
                onPrefetchAcademicsNav("academics");
              } else {
                prefetchIfIdle(href, false);
              }
            }}
            onFocus={() => {
              if (inAcademicsHub && onPrefetchAcademicsNav) {
                onPrefetchAcademicsNav("academics");
              } else {
                prefetchIfIdle(href, false);
              }
            }}
            onClick={(e) => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              if (
                inAcademicsHub &&
                onSelectAcademicSection &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                e.button === 0
              ) {
                e.preventDefault();
                onSelectAcademicSection(subItem.section);
              } else {
                setNavigatingNav("academics");
              }
            }}
            className={`flex w-full items-center gap-2 rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isSubActive
                  ? "bg-[#7A38E5] dark:bg-[#29D8F5]"
                  : "bg-[#CBD5E1] dark:bg-[#4C5582]"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{subItem.label}</span>
          </Link>
        );
      })}
    </>
  );

  const renderAttendanceSubLinks = () => (
    <>
      {ATTENDANCE_SUB_ITEMS.map((subItem) => {
        const href = buildSchoolRoute(school.slug, subItem.subPath);
        const isSubActive =
          activeNav === "attendance" && clientPath === href;
        const targetSection =
          subItem.subPath === "attendance"
            ? "mark"
            : subItem.subPath.replace("attendance/", "");
        return (
          <Link
            key={subItem.subPath}
            href={href}
            aria-current={isSubActive ? "page" : undefined}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onClick={(e) => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              if (
                activeNav === "attendance" &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                e.button === 0
              ) {
                e.preventDefault();
                window.history.replaceState(null, "", href);
                setClientPath(href);
                window.dispatchEvent(
                  new CustomEvent("scholonix:workspace-tab", {
                    detail: { nav: "attendance", value: targetSection },
                  }),
                );
              } else {
                setNavigatingNav("attendance");
              }
            }}
            className={`flex w-full items-center gap-2 rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isSubActive
                  ? "bg-[#7A38E5] dark:bg-[#29D8F5]"
                  : "bg-[#CBD5E1] dark:bg-[#4C5582]"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{subItem.label}</span>
          </Link>
        );
      })}
    </>
  );

  const renderExamsSubLinks = () => (
    <>
      {EXAMS_SUB_ITEMS.map((subItem) => {
        const href = buildSchoolRoute(school.slug, subItem.subPath);
        const targetTab = subItem.subPath.includes("?tab=")
          ? subItem.subPath.split("?tab=")[1]!
          : "dashboard";
        const isSubActive =
          activeNav === "exams" && (clientTab ?? "dashboard") === targetTab;
        return (
          <Link
            key={subItem.subPath}
            href={href}
            aria-current={isSubActive ? "page" : undefined}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onClick={(e) => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              if (
                activeNav === "exams" &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                e.button === 0
              ) {
                e.preventDefault();
                window.history.replaceState(null, "", href);
                setClientTab(targetTab);
                window.dispatchEvent(
                  new CustomEvent("scholonix:workspace-tab", {
                    detail: { nav: "exams", value: targetTab },
                  }),
                );
              } else {
                setNavigatingNav("exams");
              }
            }}
            className={`flex w-full items-center gap-2 rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isSubActive
                  ? "bg-[#7A38E5] dark:bg-[#29D8F5]"
                  : "bg-[#CBD5E1] dark:bg-[#4C5582]"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{subItem.label}</span>
          </Link>
        );
      })}
    </>
  );

  const renderFeesSubLinks = () => (
    <>
      {FEES_SUB_ITEMS.map((subItem) => {
        const href = buildSchoolRoute(school.slug, subItem.subPath);
        const targetTab = subItem.subPath.includes("?tab=")
          ? subItem.subPath.split("?tab=")[1]!
          : "dashboard";
        const isSubActive =
          activeNav === "fees" && (clientTab ?? "dashboard") === targetTab;
        return (
          <Link
            key={subItem.subPath}
            href={href}
            aria-current={isSubActive ? "page" : undefined}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onClick={(e) => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              if (
                activeNav === "fees" &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                e.button === 0
              ) {
                e.preventDefault();
                window.history.replaceState(null, "", href);
                setClientTab(targetTab);
                window.dispatchEvent(
                  new CustomEvent("scholonix:workspace-tab", {
                    detail: { nav: "fees", value: targetTab },
                  }),
                );
              } else {
                setNavigatingNav("fees");
              }
            }}
            className={`flex w-full items-center gap-2 rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isSubActive
                  ? "bg-[#7A38E5] dark:bg-[#29D8F5]"
                  : "bg-[#CBD5E1] dark:bg-[#4C5582]"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{subItem.label}</span>
          </Link>
        );
      })}
    </>
  );

  const renderStaffSubLinks = () => (
    <>
      {STAFF_SUB_ITEMS.map((subItem) => {
        const href = buildSchoolRoute(school.slug, subItem.subPath);
        const isTabItem = Boolean(subItem.tab);
        const activeStaffTab = clientTab ?? "overview";
        const isSubActive =
          activeSubNav === subItem.key ||
          (activeNav === "staff" && !activeSubNav && isTabItem && activeStaffTab === subItem.tab) ||
          (activeNav === "teachers" && !activeSubNav && subItem.key === "staff-directory");
        return (
          <Link
            key={subItem.key}
            href={href}
            aria-current={isSubActive ? "page" : undefined}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onFocus={() => prefetchIfIdle(href, false)}
            onClick={(e) => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              if (
                activeNav === "staff" &&
                !activeSubNav &&
                subItem.tab &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                e.button === 0
              ) {
                e.preventDefault();
                window.history.replaceState(null, "", href);
                setClientTab(subItem.tab);
                window.dispatchEvent(
                  new CustomEvent("scholonix:workspace-tab", {
                    detail: { nav: "staff", value: subItem.tab },
                  }),
                );
              } else {
                setNavigatingNav("staff");
              }
            }}
            className={`flex w-full items-center gap-2 rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isSubActive
                  ? "bg-[#7A38E5] dark:bg-[#29D8F5]"
                  : "bg-[#CBD5E1] dark:bg-[#4C5582]"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{subItem.label}</span>
          </Link>
        );
      })}
    </>
  );

  const renderResourcesSubLinks = () => (
    <>
      {RESOURCES_SUB_ITEMS.map((subItem) => {
        const href = buildSchoolRoute(school.slug, subItem.subPath);
        const targetTab = subItem.subPath.includes("?tab=")
          ? subItem.subPath.split("?tab=")[1]!
          : "materials";
        const isSubActive =
          activeNav === "resources" && (clientTab ?? "materials") === targetTab;
        return (
          <Link
            key={subItem.subPath}
            href={href}
            aria-current={isSubActive ? "page" : undefined}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onClick={(e) => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              if (
                activeNav === "resources" &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                e.button === 0
              ) {
                e.preventDefault();
                window.history.replaceState(null, "", href);
                setClientTab(targetTab);
                window.dispatchEvent(
                  new CustomEvent("scholonix:workspace-tab", {
                    detail: { nav: "resources", value: targetTab },
                  }),
                );
              } else {
                setNavigatingNav("resources");
              }
            }}
            className={`flex w-full items-center rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            {subItem.label}
          </Link>
        );
      })}
    </>
  );

  const renderLibrarySubLinks = () => (
    <>
      {LIBRARY_SUB_ITEMS.map((subItem) => {
        const href = buildSchoolRoute(school.slug, subItem.subPath);
        const targetTab = subItem.subPath.includes("?tab=")
          ? subItem.subPath.split("?tab=")[1]!
          : "dashboard";
        const isSubActive =
          activeNav === "library" && (clientTab ?? "dashboard") === targetTab;
        return (
          <Link
            key={subItem.subPath}
            href={href}
            aria-current={isSubActive ? "page" : undefined}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onClick={(e) => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              if (
                activeNav === "library" &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                e.button === 0
              ) {
                e.preventDefault();
                window.history.replaceState(null, "", href);
                setClientTab(targetTab);
                window.dispatchEvent(
                  new CustomEvent("scholonix:workspace-tab", {
                    detail: { nav: "library", value: targetTab },
                  }),
                );
              } else {
                setNavigatingNav("library");
              }
            }}
            className={`flex w-full items-center rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            {subItem.label}
          </Link>
        );
      })}
    </>
  );

  const renderTransportSubLinks = () => (
    <>
      {TRANSPORT_SUB_ITEMS.map((subItem) => {
        const href = buildSchoolRoute(school.slug, subItem.subPath);
        const targetTab = subItem.subPath.includes("?tab=")
          ? subItem.subPath.split("?tab=")[1]!
          : "dashboard";
        const isSubActive =
          activeNav === "transport" && (clientTab ?? "dashboard") === targetTab;
        return (
          <Link
            key={subItem.subPath}
            href={href}
            aria-current={isSubActive ? "page" : undefined}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onClick={(e) => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              if (
                activeNav === "transport" &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                e.button === 0
              ) {
                e.preventDefault();
                window.history.replaceState(null, "", href);
                setClientTab(targetTab);
                window.dispatchEvent(
                  new CustomEvent("scholonix:workspace-tab", {
                    detail: { nav: "transport", value: targetTab },
                  }),
                );
              } else {
                setNavigatingNav("transport");
              }
            }}
            className={`flex w-full items-center rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            {subItem.label}
          </Link>
        );
      })}
    </>
  );

  const renderCommunicationsSubLinks = () => (
    <>
      {COMMUNICATIONS_SUB_ITEMS.map((subItem) => {
        const href = buildSchoolRoute(school.slug, subItem.subPath);
        const targetTab = subItem.subPath.includes("?tab=")
          ? subItem.subPath.split("?tab=")[1]!
          : "board";
        const isSubActive =
          activeNav === "communications" && (clientTab ?? "board") === targetTab;
        return (
          <Link
            key={subItem.subPath}
            href={href}
            aria-current={isSubActive ? "page" : undefined}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onClick={(e) => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              if (
                activeNav === "communications" &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                e.button === 0
              ) {
                e.preventDefault();
                window.history.replaceState(null, "", href);
                setClientTab(targetTab);
                window.dispatchEvent(
                  new CustomEvent("scholonix:workspace-tab", {
                    detail: { nav: "communications", value: targetTab },
                  }),
                );
              } else {
                setNavigatingNav("communications");
              }
            }}
            className={`flex w-full items-center rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            {subItem.label}
          </Link>
        );
      })}
    </>
  );

  const renderSettingsSubLinks = () => (
    <>
      {SETTINGS_SUB_ITEMS.map((subItem) => {
        const href = buildSchoolRoute(school.slug, subItem.subPath);
        return (
          <Link
            key={subItem.subPath}
            href={href}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onClick={() => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              setNavigatingNav("settings");
            }}
            className={`flex w-full items-center rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${SUBLINK_IDLE_CLS}`}
          >
            {subItem.label}
          </Link>
        );
      })}
    </>
  );

  const renderFlyoutPanel = () => {
    if (!isMiniRail || !activeFlyout) return null;

    let title = "";
    let content: React.ReactNode = null;
    if (activeFlyout.key === "admissions") {
      title = "Admissions & Enrolment";
      content = renderAdmissionsSubLinks();
    } else if (activeFlyout.key === "academics") {
      title = "Academics";
      content = renderAcademicsSubLinks();
    } else if (activeFlyout.key === "students") {
      title = "Students & Parents";
      content = renderStudentsSubLinks();
    } else if (activeFlyout.key === "attendance") {
      title = "Attendance & Calendar";
      content = renderAttendanceSubLinks();
    } else if (activeFlyout.key === "exams") {
      title = "Examinations";
      content = renderExamsSubLinks();
    } else if (activeFlyout.key === "fees") {
      title = "Fees & Payments";
      content = renderFeesSubLinks();
    } else if (activeFlyout.key === "staff") {
      title = "Teachers & Staff";
      content = renderStaffSubLinks();
    } else if (activeFlyout.key === "resources") {
      title = "Study Materials";
      content = renderResourcesSubLinks();
    } else if (activeFlyout.key === "library") {
      title = "Library";
      content = renderLibrarySubLinks();
    } else if (activeFlyout.key === "transport") {
      title = "Transport";
      content = renderTransportSubLinks();
    } else if (activeFlyout.key === "communications") {
      title = "Communication";
      content = renderCommunicationsSubLinks();
    } else if (activeFlyout.key === "settings") {
      title = "Settings, RBAC & Security";
      content = renderSettingsSubLinks();
    } else if (activeFlyout.key === "portals") {
      title = "Tenant Portals";
      content = PORTAL_LINKS.map((p) => {
        const enabled = entitlements ? Boolean(entitlements.modules[p.key]) : true;
        return (
          <Link
            key={p.key}
            href={buildSchoolRoute(school.slug, p.subPath)}
            onClick={() => setActiveFlyout(null)}
            className="flex w-full items-center justify-between rounded-[8px] border-l-2 border-transparent px-2.5 py-1.5 text-left text-[#475569] hover:border-[#7A38E5]/70 hover:bg-white/85 hover:text-[#4666E5] dark:text-[#94A3B8] dark:hover:border-[#1FA2FF] dark:hover:bg-[#162036] dark:hover:text-[#D9CEFF]"
          >
            <span>{p.label}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
                enabled
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              }`}
            >
              {enabled ? "Live" : "Locked"}
            </span>
          </Link>
        );
      });
    }

    return (
      <div
        id={`rail-flyout-${activeFlyout.key}`}
        role="region"
        aria-label={title}
        style={
          activeFlyout.bottomPx !== undefined
            ? { bottom: `${activeFlyout.bottomPx}px` }
            : { top: `${activeFlyout.topPx ?? 72}px` }
        }
        className="hidden lg:block fixed left-[84px] z-50 w-56 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-[16px] border border-[#E2E8F0]/95 surface-glass-chrome p-2.5 shadow-[0_20px_48px_rgba(15, 23, 42,0.18)] dark:border-[#334155] dark:shadow-[0_22px_50px_rgba(2, 6, 23,0.7)]"
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-2 pb-1.5 mb-1.5 dark:border-[#1E293B]">
          <span className="text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {title}
          </span>
          <button
            type="button"
            onClick={() => setActiveFlyout(null)}
            aria-label="Close submenu flyout"
            className="rounded-md p-0.5 text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="space-y-0.5 text-[11px] font-medium">{content}</div>
      </div>
    );
  };

  return (
    <div className="relative min-h-screen bg-transparent text-[#1E293B] flex flex-col font-sans overflow-x-clip dark:text-[#E2E8F0] transition-colors duration-200">
      <AtmosphericBackground />
      {/* =========================================================================
          1. TOP APP HEADER / BAR (Aurora Glass Enterprise, single-tenant)
          ========================================================================= */}
      <header className="sticky top-0 z-40 h-14 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md px-3 sm:px-5 flex items-center shadow-[0_2px_12px_rgba(15,23,42,0.04)] dark:border-[#2E2A69] dark:bg-[#111827]/95 dark:shadow-[0_4px_18px_rgba(2,6,23,0.45)]">
        <div className="flex w-full items-center justify-between gap-2 sm:gap-3">
          {/* Left: Mobile Drawer Toggle, Desktop Mini-Rail Toggle, Brand Crest & School Selector Pill */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
            <button
              id="mobile-sidebar-toggle-btn"
              type="button"
              onClick={() => setMobileSidebarOpen((prev) => !prev)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0F172A] shadow-2xs transition hover:border-[#8B5CF6] hover:bg-[#F5F3FF] lg:hidden cursor-pointer dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6] dark:hover:bg-[#2E2A69]/60"
              aria-label={mobileSidebarOpen ? "Hide menu bar" : "Open menu bar"}
              aria-expanded={mobileSidebarOpen}
              aria-controls="school-sidebar"
            >
              {mobileSidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <button
              id="desktop-sidebar-toggle-btn"
              type="button"
              onClick={() => {
                setDesktopSidebarOpen((prev) => !prev);
                setActiveFlyout(null);
              }}
              className="hidden lg:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#8B5CF6] hover:bg-[#F5F3FF] hover:text-[#6D28D9] cursor-pointer dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#E2E8F0] dark:hover:border-[#8B5CF6] dark:hover:bg-[#2E2A69]/60 dark:hover:text-[#A78BFA]"
              aria-label={desktopSidebarOpen ? "Collapse menu bar to icon rail" : "Expand menu bar"}
              aria-expanded={desktopSidebarOpen}
              aria-controls="school-sidebar"
              title={desktopSidebarOpen ? "Collapse to icon rail" : "Expand menu bar"}
            >
              {desktopSidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <Link
              href={dashboardHref}
              className="flex items-center gap-2.5 min-w-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-lg"
              title={`${school.name} · ScholoNix`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#7C3AED] to-[#3B82F6] text-white shadow-[0_3px_10px_rgba(124,58,237,0.3)]">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block text-sm font-extrabold tracking-tight text-[#0F172A] truncate dark:text-[#F8FAFC]">
                  ScholoNix
                </span>
                <span className="hidden sm:block text-[10px] font-semibold text-[#6D28D9] truncate dark:text-[#A78BFA]">
                  School Management SaaS
                </span>
              </span>
            </Link>

            {/* School Selector Pill */}
            <div className="hidden xl:flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 dark:border-[#2E2A69] dark:bg-[#1E1B4B]/70">
              <Building2 className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" aria-hidden="true" />
              <span className="max-w-[160px] truncate text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {school.name}
              </span>
              {academicSessionLabel ? (
                <span className="rounded-md bg-[#EDE9FE] px-1.5 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-[#2E2A69] dark:text-[#A78BFA]">
                  {academicSessionLabel}
                </span>
              ) : null}
            </div>
          </div>

          {/* Middle: Compact Pill Search Bar (Ctrl + K) */}
          <div className="flex-1 max-w-md hidden md:block">
            <button
              type="button"
              onClick={handleOpenSearch}
              aria-label="Search school workspace"
              className="flex w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#64748B] transition hover:border-[#8B5CF6] hover:bg-white cursor-pointer dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#94A3B8] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1E1B4B]/60"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Search className="h-3.5 w-3.5 shrink-0 text-[#6D28D9] dark:text-[#A78BFA]" aria-hidden="true" />
                <span className="truncate">Search students, staff, classes, modules...</span>
              </div>
              <kbd className="shrink-0 rounded-md border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#475569] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#E2E8F0]">
                Ctrl + K
              </kbd>
            </button>
          </div>

          {/* Right: Mobile Search Trigger, Help, Theme Toggle, Bell & User Pill */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleOpenSearch}
              aria-label="Search school workspace"
              className="inline-flex md:hidden h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#8B5CF6] hover:text-[#6D28D9] cursor-pointer dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#E2E8F0]"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <Link
              href={helpHref}
              aria-label="Help Center"
              title="Help Center"
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#8B5CF6] hover:text-[#6D28D9] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#CBD5E1] dark:hover:border-[#8B5CF6] dark:hover:text-[#A78BFA]"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </Link>

            <ThemeToggle />

            <SchoolShellNotificationsPopover
              schoolSlug={school.slug}
              initialNoticeCount={noticeCount}
            />

            {/* User Profile Pill & Dropdown */}
            <div ref={userMenuRef} className="relative">
              <button
                id="user-menu-dropdown-btn"
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 rounded-full border border-[#E3E6F4] bg-white/95 p-0.5 pr-2 transition hover:border-[#7A38E5] shadow-2xs cursor-pointer dark:border-[#334155] dark:bg-[#161A36] dark:hover:border-[#1FA2FF]"
                aria-expanded={userMenuOpen}
                aria-controls="user-menu-popover"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-[#7A38E5] to-[#1FA2FF] text-[11px] font-bold text-white">
                  {user.avatarInitials}
                </div>
                <div className="hidden text-left sm:block">
                  <p className="text-[11px] font-bold leading-tight text-[#0F172A] dark:text-[#F8FAFC]">{user.name}</p>
                  <p className="text-[9.5px] leading-tight text-[#64748B] capitalize dark:text-[#94A3B8]">{user.displayRole}</p>
                </div>
                <ChevronDown
                  className={`h-3 w-3 text-[#475569] transition-transform duration-200 dark:text-[#94A3B8] ${
                    userMenuOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {userMenuOpen && (
                <div
                  id="user-menu-popover"
                  role="menu"
                  aria-label="User account menu"
                  className="absolute right-0 mt-2.5 w-64 rounded-[18px] border border-[#E2E8F0]/95 surface-glass-chrome p-2 shadow-[0_20px_48px_rgba(15, 23, 42,0.18)] z-50 dark:border-[#334155] dark:shadow-[0_22px_50px_rgba(2, 6, 23,0.65)]"
                >
                  <div className="px-3 py-2.5 border-b border-[#E2E8F0] dark:border-[#1E293B]">
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{user.name}</p>
                    <p className="text-[11px] text-[#64748B] truncate dark:text-[#94A3B8]">
                      {user.email || user.displayRole}
                    </p>
                    <span className="inline-block mt-1.5 rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-bold text-[#7A38E5] max-w-full truncate dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                      {school.name}
                    </span>
                  </div>
                  <div className="py-1 space-y-0.5">
                    <Link
                      href={profileHref}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#E2E8F0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>School Profile</span>
                    </Link>
                    <Link
                      href={buildSchoolRoute(school.slug, "settings?tab=security")}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#E2E8F0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Security &amp; Password</span>
                    </Link>
                    <Link
                      href={buildSchoolRoute(school.slug, "settings?tab=roles")}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#E2E8F0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Roles &amp; Access Control</span>
                    </Link>
                    <Link
                      href={helpHref}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#E2E8F0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Help Center</span>
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => openSupportModal("support")}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Contact Support</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => openSupportModal("feedback")}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                      <span>Give Feedback</span>
                    </button>
                  </div>
                  <div className="border-t border-[#E2E8F0] pt-1 dark:border-[#1E293B]">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer dark:text-red-400 dark:hover:bg-red-950/50"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* =========================================================================
          2. LAYOUT: COMPACT SIDEBAR / COLLAPSIBLE 68px ICON RAIL + MAIN WORKSPACE
          ========================================================================= */}
      <div className="flex flex-1">
        <aside
          ref={sidebarRef}
          id="school-sidebar"
          aria-label="School navigation menu"
          className={`fixed top-14 left-0 bottom-0 z-30 h-[calc(100dvh-3.5rem)] w-[240px] border-r border-[#E2E8F0] bg-white/95 backdrop-blur-md transform transition-[width,transform,visibility] duration-300 ease-in-out dark:border-[#2E2A69] dark:bg-[#111827] lg:translate-x-0 lg:visible lg:pointer-events-auto ${
            mobileSidebarOpen
              ? "translate-x-0 visible pointer-events-auto"
              : "-translate-x-full invisible pointer-events-none"
          } ${desktopSidebarOpen ? "lg:w-[240px]" : "lg:w-[68px]"}`}
        >
          <div
            className={`h-full overflow-y-auto overscroll-contain school-menu-scrollbar py-2.5 flex flex-col justify-between ${
              isMiniRail ? "lg:px-1.5 px-2.5" : "px-2.5"
            }`}
          >
            <div className="space-y-2">
              {/* Top-of-Sidebar School Identity Card (matches reference design) */}
              {!isMiniRail ? (
                <Link
                  id="active-school-badge"
                  href={dashboardHref}
                  onClick={() => setMobileSidebarOpen(false)}
                  title={school.name}
                  className="flex items-center gap-2 rounded-[10px] border border-[#E3E6F4] bg-gradient-to-r from-[#F6F2FF] to-[#F3F6FF] p-2 transition hover:border-[#7A38E5] dark:border-[#334155] dark:from-[#181B38] dark:to-[#131C3A]"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#F6F2FF] to-[#DBEAFE] text-[#4666E5] border border-[#E4D8FD] dark:border-[#342F68] dark:from-[#231A4A] dark:to-[#172554] dark:text-[#C4B5FD]">
                    <Building2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {school.name}
                    </p>
                    <p className="truncate text-[9.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      {academicSessionLabel
                        ? `Session: ${academicSessionLabel}`
                        : `${school.affiliationBoard} · ${school.code}`}
                    </p>
                  </div>
                </Link>
              ) : (
                <Link
                  id="active-school-badge"
                  href={dashboardHref}
                  title={school.name}
                  className="hidden lg:flex mx-auto h-9 w-9 items-center justify-center rounded-lg border border-[#E4D8FD] bg-[#F6F2FF]/80 text-[#4666E5] dark:border-[#342F68] dark:bg-[#1D1840] dark:text-[#C4B5FD]"
                >
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}

              <nav aria-label="Primary school navigation" className="space-y-0.5">
                {/* SECTION 1: OVERVIEW */}
                <Link
                  href={dashboardHref}
                  title={isMiniRail ? "Dashboard" : undefined}
                  onMouseEnter={() => prefetchIfIdle(dashboardHref, activeNav === "dashboard")}
                  onFocus={() => prefetchIfIdle(dashboardHref, activeNav === "dashboard")}
                  onClick={() => {
                    setMobileSidebarOpen(false);
                    setActiveFlyout(null);
                    setOpenMenuGroup(null);
                    if (activeNav !== "dashboard") setNavigatingNav("dashboard");
                  }}
                  className={`flex items-center rounded-[10px] text-[11.5px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                    isMiniRail
                      ? "lg:mx-auto lg:h-9 lg:w-9 lg:justify-center lg:px-0 gap-2.5 px-2.5 py-1.5"
                      : "gap-2.5 px-2.5 py-1.5"
                  } ${
                    activeNav === "dashboard" || navigatingNav === "dashboard"
                      ? ACTIVE_PILL_CLS
                      : IDLE_PILL_CLS
                  }`}
                >
                  <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className={isMiniRail ? "lg:hidden" : ""}>Dashboard</span>
                </Link>

              {/* SECTION 2: ADMISSIONS & GROWTH */}
              {renderSectionLabel("Admissions & Growth")}
              <div>
                <button
                  id="admissions-dropdown-btn"
                  type="button"
                  title={isMiniRail ? "Admissions" : undefined}
                  onClick={(e) => {
                    if (isMiniRail) {
                      openOrToggleFlyout("admissions", e.currentTarget);
                    } else {
                      toggleMenuGroup("admissions");
                    }
                  }}
                  aria-expanded={isMiniRail ? activeFlyout?.key === "admissions" : admissionsOpen}
                  aria-controls={isMiniRail ? "rail-flyout-admissions" : "admissions-submenu"}
                  className={`flex items-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                    isMiniRail
                      ? "lg:mx-auto lg:h-9 lg:w-9 lg:justify-center lg:px-0 w-full justify-between px-2.5 py-1.5"
                      : "w-full justify-between px-2.5 py-1.5"
                  } ${
                    activeNav === "admissions"
                      ? ACTIVE_PILL_CLS
                      : admissionsOpen && !isMiniRail
                        ? OPEN_GROUP_CLS
                        : IDLE_PILL_CLS
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {React.createElement(ACCORDION_ICONS.admissions, {
                      className: "h-3.5 w-3.5 shrink-0",
                      "aria-hidden": true,
                    })}
                    <span className={isMiniRail ? "lg:hidden" : ""}>Admissions</span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                      isMiniRail ? "lg:hidden" : ""
                    } ${
                      admissionsOpen
                        ? `rotate-180 ${activeNav === "admissions" ? "text-white" : "text-[#7A38E5] dark:text-[#29D8F5]"}`
                        : `rotate-0 ${activeNav === "admissions" ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"}`
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {!isMiniRail && admissionsOpen && (
                  <div id="admissions-submenu" className={SUBMENU_CONTAINER_CLS}>
                    {renderAdmissionsSubLinks()}
                  </div>
                )}
              </div>

              {/* SECTION 3: ACADEMICS & PEOPLE */}
              {renderSectionLabel("Academics & Recognition")}
              <div>
                {isMiniRail ? (
                  <button
                    id="academics-dropdown-btn"
                    type="button"
                    title="Academics"
                    onClick={(e) => openOrToggleFlyout("academics", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "academics"}
                    aria-controls="rail-flyout-academics"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                      activeNav === "academics" ? ACTIVE_PILL_CLS : IDLE_PILL_CLS
                    }`}
                  >
                    {React.createElement(ACCORDION_ICONS.academics, {
                      className: "h-3.5 w-3.5 shrink-0",
                      "aria-hidden": true,
                    })}
                  </button>
                ) : (
                  <div
                    className={`flex w-full items-center justify-between rounded-[10px] text-[11.5px] font-semibold transition ${
                      activeNav === "academics"
                        ? ACTIVE_PILL_CLS
                        : academicsOpen
                          ? OPEN_GROUP_CLS
                          : IDLE_PILL_CLS
                    }`}
                  >
                    <Link
                      href={buildSchoolRoute(school.slug, "academics")}
                                onMouseEnter={() => {
                        if (inAcademicsHub && onPrefetchAcademicsNav) {
                          onPrefetchAcademicsNav("academics");
                        } else {
                          prefetchIfIdle(buildSchoolRoute(school.slug, "academics"), activeNav === "academics");
                        }
                      }}
                      onClick={(e) => {
                        setMobileSidebarOpen(false);
                        setOpenMenuGroup("academics");
                        if (
                          inAcademicsHub &&
                          onSelectAcademicSection &&
                          !e.metaKey &&
                          !e.ctrlKey &&
                          !e.shiftKey &&
                          !e.altKey &&
                          e.button === 0
                        ) {
                          e.preventDefault();
                          onSelectAcademicSection("overview");
                        } else if (activeNav !== "academics") {
                          setNavigatingNav("academics");
                        }
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.academics, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span>Academics</span>
                    </Link>
                    <button
                      id="academics-dropdown-btn"
                      type="button"
                      onClick={() => toggleMenuGroup("academics")}
                      aria-expanded={academicsOpen}
                      aria-controls="academics-submenu"
                      aria-label="Toggle Academics menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          academicsOpen
                            ? `rotate-180 ${activeNav === "academics" ? "text-white" : "text-[#7A38E5] dark:text-[#29D8F5]"}`
                            : `rotate-0 ${activeNav === "academics" ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"}`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
                {!isMiniRail && academicsOpen && (
                  <div id="academics-submenu" className={SUBMENU_CONTAINER_CLS}>
                    {renderAcademicsSubLinks()}
                  </div>
                )}
              </div>

              {/* Centralized Students & Parents Expandable Split Row */}
              <div>
                {isMiniRail ? (
                  <button
                    type="button"
                    title="Students & Parents"
                    onClick={(e) => openOrToggleFlyout("students", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "students"}
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                      activeNav === "students" || activeNav === "parents"
                        ? ACTIVE_PILL_CLS
                        : IDLE_PILL_CLS
                    }`}
                  >
                    {React.createElement(ACCORDION_ICONS.students, { className: "h-4 w-4", "aria-hidden": true })}
                  </button>
                ) : (
                  <div
                    className={`flex items-center justify-between rounded-[10px] text-[11.5px] font-semibold transition ${
                      activeNav === "students" || activeNav === "parents"
                        ? ACTIVE_PILL_CLS
                        : studentsOpen
                          ? OPEN_GROUP_CLS
                          : IDLE_PILL_CLS
                    }`}
                  >
                    <Link
                      href={buildSchoolRoute(school.slug, "students/list")}
                                onMouseEnter={() => {
                        if (inAcademicsHub && onPrefetchAcademicsNav) {
                          onPrefetchAcademicsNav("students");
                        } else {
                          prefetchIfIdle(buildSchoolRoute(school.slug, "students/list"), activeNav === "students");
                        }
                      }}
                      onClick={(e) => {
                        setMobileSidebarOpen(false);
                        setOpenMenuGroup("students");
                        if (
                          inAcademicsHub &&
                          onSelectAcademicsNav &&
                          !e.metaKey &&
                          !e.ctrlKey &&
                          !e.shiftKey &&
                          !e.altKey &&
                          e.button === 0
                        ) {
                          e.preventDefault();
                          onSelectAcademicsNav("students");
                        } else if (activeNav !== "students") {
                          setNavigatingNav("students");
                        }
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.students, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span>Students</span>
                    </Link>
                    <button
                      id="students-dropdown-btn"
                      type="button"
                      onClick={() => toggleMenuGroup("students")}
                      aria-expanded={studentsOpen}
                      aria-controls="students-submenu"
                      aria-label="Toggle Students menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          studentsOpen
                            ? `rotate-180 ${activeNav === "students" || activeNav === "parents" ? "text-white" : "text-[#7A38E5] dark:text-[#29D8F5]"}`
                            : `rotate-0 ${activeNav === "students" || activeNav === "parents" ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"}`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
                {!isMiniRail && studentsOpen && (
                  <div id="students-submenu" className={SUBMENU_CONTAINER_CLS}>
                    {renderStudentsSubLinks()}
                  </div>
                )}
              </div>

              {/* Attendance Expandable Split Row */}
              <div>
                {isMiniRail ? (
                  <button
                    id="attendance-dropdown-btn"
                    type="button"
                    title="Attendance"
                    onClick={(e) => openOrToggleFlyout("attendance", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "attendance"}
                    aria-controls="rail-flyout-attendance"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                      activeNav === "attendance" || navigatingNav === "attendance"
                        ? ACTIVE_PILL_CLS
                        : IDLE_PILL_CLS
                    }`}
                  >
                    {React.createElement(ACCORDION_ICONS.attendance, {
                      className: "h-3.5 w-3.5 shrink-0",
                      "aria-hidden": true,
                    })}
                  </button>
                ) : (
                  <div
                    className={`flex w-full items-center justify-between rounded-[10px] text-[11.5px] font-semibold transition ${
                      activeNav === "attendance" || navigatingNav === "attendance"
                        ? ACTIVE_PILL_CLS
                        : attendanceOpen
                          ? OPEN_GROUP_CLS
                          : IDLE_PILL_CLS
                    }`}
                  >
                    <Link
                      href={buildSchoolRoute(school.slug, "attendance")}
                      onMouseEnter={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "attendance"),
                          activeNav === "attendance",
                        )
                      }
                      onFocus={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "attendance"),
                          activeNav === "attendance",
                        )
                      }
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        setOpenMenuGroup("attendance");
                        if (activeNav !== "attendance") setNavigatingNav("attendance");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.attendance, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span>Attendance</span>
                    </Link>
                    <button
                      id="attendance-dropdown-btn"
                      type="button"
                      onClick={() => toggleMenuGroup("attendance")}
                      aria-expanded={attendanceOpen}
                      aria-controls="attendance-submenu"
                      aria-label="Toggle Attendance menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          attendanceOpen
                            ? `rotate-180 ${activeNav === "attendance" ? "text-white" : "text-[#7A38E5] dark:text-[#29D8F5]"}`
                            : `rotate-0 ${activeNav === "attendance" ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"}`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
                {!isMiniRail && attendanceOpen && (
                  <div id="attendance-submenu" className={SUBMENU_CONTAINER_CLS}>
                    {renderAttendanceSubLinks()}
                  </div>
                )}
              </div>

              {/* Examinations & Results Expandable Split Row */}
              <div>
                {isMiniRail ? (
                  <button
                    id="exams-dropdown-btn"
                    type="button"
                    title="Examinations"
                    onClick={(e) => openOrToggleFlyout("exams", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "exams"}
                    aria-controls="rail-flyout-exams"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                      activeNav === "exams" || navigatingNav === "exams"
                        ? ACTIVE_PILL_CLS
                        : IDLE_PILL_CLS
                    }`}
                  >
                    {React.createElement(ACCORDION_ICONS.exams, {
                      className: "h-4 w-4 shrink-0",
                      "aria-hidden": true,
                    })}
                  </button>
                ) : (
                  <div
                    className={`flex w-full items-center justify-between rounded-[10px] text-[11.5px] font-semibold transition ${
                      activeNav === "exams" || navigatingNav === "exams"
                        ? ACTIVE_PILL_CLS
                        : examsOpen
                          ? OPEN_GROUP_CLS
                          : IDLE_PILL_CLS
                    }`}
                  >
                    <Link
                      href={buildSchoolRoute(school.slug, "exams")}
                                onMouseEnter={() => prefetchIfIdle(buildSchoolRoute(school.slug, "exams"), false)}
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        setOpenMenuGroup("exams");
                        if (activeNav !== "exams") setNavigatingNav("exams");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.exams, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span className="truncate">Examinations</span>
                    </Link>
                    <button
                      id="exams-dropdown-btn"
                      type="button"
                      onClick={() => toggleMenuGroup("exams")}
                      aria-expanded={examsOpen}
                      aria-controls="exams-submenu"
                      aria-label="Toggle Examinations menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          examsOpen
                            ? `rotate-180 ${activeNav === "exams" ? "text-white" : "text-[#7A38E5] dark:text-[#29D8F5]"}`
                            : `rotate-0 ${activeNav === "exams" ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"}`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
                {!isMiniRail && examsOpen && (
                  <div id="exams-submenu" className={SUBMENU_CONTAINER_CLS}>
                    {renderExamsSubLinks()}
                  </div>
                )}
              </div>

              {/* Fees & Payments Expandable Split Row (opens upward on top) */}
              <div>
                {!isMiniRail && feesOpen && (
                  <div id="fees-submenu" className={SUBMENU_UP_CONTAINER_CLS}>
                    {renderFeesSubLinks()}
                  </div>
                )}
                {isMiniRail ? (
                  <button
                    id="fees-dropdown-btn"
                    type="button"
                    title="Fees & Payments"
                    onClick={(e) => openOrToggleFlyout("fees", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "fees"}
                    aria-controls="rail-flyout-fees"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                      activeNav === "fees" || navigatingNav === "fees"
                        ? ACTIVE_PILL_CLS
                        : IDLE_PILL_CLS
                    }`}
                  >
                    {React.createElement(ACCORDION_ICONS.fees, {
                      className: "h-4 w-4 shrink-0",
                      "aria-hidden": true,
                    })}
                  </button>
                ) : (
                  <div
                    className={`flex w-full items-center justify-between rounded-[10px] text-[11.5px] font-semibold transition ${
                      activeNav === "fees" || navigatingNav === "fees"
                        ? ACTIVE_PILL_CLS
                        : feesOpen
                          ? OPEN_GROUP_CLS
                          : IDLE_PILL_CLS
                    }`}
                  >
                    <Link
                      href={buildSchoolRoute(school.slug, "fees")}
                                onMouseEnter={() => prefetchIfIdle(buildSchoolRoute(school.slug, "fees"), false)}
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        setOpenMenuGroup("fees");
                        if (activeNav !== "fees") setNavigatingNav("fees");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.fees, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span className="truncate">Fees &amp; Payments</span>
                    </Link>
                    <button
                      id="fees-dropdown-btn"
                      type="button"
                      onClick={() => toggleMenuGroup("fees")}
                      aria-expanded={feesOpen}
                      aria-controls="fees-submenu"
                      aria-label="Toggle Fees & Payments menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          feesOpen
                            ? `rotate-180 ${activeNav === "fees" ? "text-white" : "text-[#7A38E5] dark:text-[#29D8F5]"}`
                            : `rotate-0 ${activeNav === "fees" ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"}`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
              </div>

              {/* Study Materials Expandable Split Row (opens upward on top) */}
              <div>
                {!isMiniRail && resourcesOpen && (
                  <div id="resources-submenu" className={SUBMENU_UP_CONTAINER_CLS}>
                    {renderResourcesSubLinks()}
                  </div>
                )}
                {isMiniRail ? (
                  <button
                    id="resources-dropdown-btn"
                    type="button"
                    title="Study Materials"
                    onClick={(e) => openOrToggleFlyout("resources", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "resources"}
                    aria-controls="rail-flyout-resources"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                      activeNav === "resources" || navigatingNav === "resources"
                        ? ACTIVE_PILL_CLS
                        : IDLE_PILL_CLS
                    }`}
                  >
                    {React.createElement(ACCORDION_ICONS.resources, {
                      className: "h-3.5 w-3.5 shrink-0",
                      "aria-hidden": true,
                    })}
                  </button>
                ) : (
                  <div
                    className={`flex w-full items-center justify-between rounded-[10px] text-[11.5px] font-semibold transition ${
                      activeNav === "resources" || navigatingNav === "resources"
                        ? ACTIVE_PILL_CLS
                        : resourcesOpen
                          ? OPEN_GROUP_CLS
                          : IDLE_PILL_CLS
                    }`}
                  >
                    <Link
                      href={buildSchoolRoute(school.slug, "resources")}
                                onMouseEnter={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "resources"),
                          activeNav === "resources",
                        )
                      }
                      onFocus={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "resources"),
                          activeNav === "resources",
                        )
                      }
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        setOpenMenuGroup("resources");
                        if (activeNav !== "resources") setNavigatingNav("resources");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.resources, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span>Study Materials</span>
                    </Link>
                    <button
                      id="resources-dropdown-btn"
                      type="button"
                      onClick={() => toggleMenuGroup("resources")}
                      aria-expanded={resourcesOpen}
                      aria-controls="resources-submenu"
                      aria-label="Toggle Study Materials menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          resourcesOpen
                            ? `rotate-180 ${activeNav === "resources" ? "text-white" : "text-[#7A38E5] dark:text-[#29D8F5]"}`
                            : `rotate-0 ${activeNav === "resources" ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"}`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
              </div>

              {SHELL_DIRECT_GROUPS.academicsExtras.map(renderDirectNavItem)}

              {/* Teachers & Staff Expandable Split Row (opens upward on top) */}
              <div>
                {!isMiniRail && staffOpen && (
                  <div id="staff-submenu" className={SUBMENU_UP_CONTAINER_CLS}>
                    {renderStaffSubLinks()}
                  </div>
                )}
                {isMiniRail ? (
                  <button
                    id="staff-dropdown-btn"
                    type="button"
                    title="Teachers & Staff"
                    onClick={(e) => openOrToggleFlyout("staff", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "staff"}
                    aria-controls="rail-flyout-staff"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                      activeNav === "staff" ||
                      activeNav === "teachers" ||
                      activeSubNav === "add-teacher" ||
                      navigatingNav === "staff"
                        ? ACTIVE_PILL_CLS
                        : IDLE_PILL_CLS
                    }`}
                  >
                    {React.createElement(ACCORDION_ICONS.staff, {
                      className: "h-3.5 w-3.5 shrink-0",
                      "aria-hidden": true,
                    })}
                  </button>
                ) : (
                  <div
                    className={`flex w-full items-center justify-between rounded-[10px] text-[11.5px] font-semibold transition ${
                      activeNav === "staff" ||
                      activeNav === "teachers" ||
                      activeSubNav === "add-teacher" ||
                      navigatingNav === "staff"
                        ? ACTIVE_PILL_CLS
                        : staffOpen
                          ? OPEN_GROUP_CLS
                          : IDLE_PILL_CLS
                    }`}
                  >
                    <Link
                      href={buildSchoolRoute(school.slug, "staff")}
                      onMouseEnter={() =>
                        prefetchIfIdle(buildSchoolRoute(school.slug, "staff"), activeNav === "staff")
                      }
                      onFocus={() =>
                        prefetchIfIdle(buildSchoolRoute(school.slug, "staff"), activeNav === "staff")
                      }
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        setOpenMenuGroup("staff");
                        if (activeNav !== "staff") setNavigatingNav("staff");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.staff, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span>Teachers &amp; Staff</span>
                    </Link>
                    <button
                      id="staff-dropdown-btn"
                      type="button"
                      onClick={() => toggleMenuGroup("staff")}
                      aria-expanded={staffOpen}
                      aria-controls="staff-submenu"
                      aria-label="Toggle Teachers & Staff menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          staffOpen
                            ? `rotate-180 ${
                                activeNav === "staff" ||
                                activeNav === "teachers" ||
                                activeSubNav === "add-teacher"
                                  ? "text-white"
                                  : "text-[#7A38E5] dark:text-[#29D8F5]"
                              }`
                            : `rotate-0 ${
                                activeNav === "staff" ||
                                activeNav === "teachers" ||
                                activeSubNav === "add-teacher"
                                  ? "text-white"
                                  : "text-[#64748B] dark:text-[#94A3B8]"
                              }`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
              </div>

              {/* SECTION 4: CAMPUS OPERATIONS */}
              {renderSectionLabel("Campus Operations")}
              {isModuleEnabled("library") && (
              <div>
                {!isMiniRail && libraryOpen && (
                  <div id="library-submenu" className={SUBMENU_UP_CONTAINER_CLS}>
                    {renderLibrarySubLinks()}
                  </div>
                )}
                {isMiniRail ? (
                  <button
                    id="library-dropdown-btn"
                    type="button"
                    title="Library"
                    onClick={(e) => openOrToggleFlyout("library", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "library"}
                    aria-controls="rail-flyout-library"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                      activeNav === "library" || navigatingNav === "library"
                        ? ACTIVE_PILL_CLS
                        : IDLE_PILL_CLS
                    }`}
                  >
                    {React.createElement(ACCORDION_ICONS.library, {
                      className: "h-3.5 w-3.5 shrink-0",
                      "aria-hidden": true,
                    })}
                  </button>
                ) : (
                  <div
                    className={`flex w-full items-center justify-between rounded-[10px] text-[11.5px] font-semibold transition ${
                      activeNav === "library" || navigatingNav === "library"
                        ? ACTIVE_PILL_CLS
                        : libraryOpen
                          ? OPEN_GROUP_CLS
                          : IDLE_PILL_CLS
                    }`}
                  >
                    <Link
                      href={buildSchoolRoute(school.slug, "library")}
                                onMouseEnter={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "library"),
                          activeNav === "library",
                        )
                      }
                      onFocus={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "library"),
                          activeNav === "library",
                        )
                      }
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        setOpenMenuGroup("library");
                        if (activeNav !== "library") setNavigatingNav("library");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.library, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span>Library</span>
                    </Link>
                    <button
                      id="library-dropdown-btn"
                      type="button"
                      onClick={() => toggleMenuGroup("library")}
                      aria-expanded={libraryOpen}
                      aria-controls="library-submenu"
                      aria-label="Toggle Library menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          libraryOpen
                            ? `rotate-180 ${activeNav === "library" ? "text-white" : "text-[#7A38E5] dark:text-[#29D8F5]"}`
                            : `rotate-0 ${activeNav === "library" ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"}`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
              </div>
              )}
              {isModuleEnabled("transportLiveGps") && (
              <div>
                {!isMiniRail && transportOpen && (
                  <div id="transport-submenu" className={SUBMENU_UP_CONTAINER_CLS}>
                    {renderTransportSubLinks()}
                  </div>
                )}
                {isMiniRail ? (
                  <button
                    id="transport-dropdown-btn"
                    type="button"
                    title="Transport"
                    onClick={(e) => openOrToggleFlyout("transport", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "transport"}
                    aria-controls="rail-flyout-transport"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                      activeNav === "transport" || navigatingNav === "transport"
                        ? ACTIVE_PILL_CLS
                        : IDLE_PILL_CLS
                    }`}
                  >
                    {React.createElement(ACCORDION_ICONS.transport, {
                      className: "h-3.5 w-3.5 shrink-0",
                      "aria-hidden": true,
                    })}
                  </button>
                ) : (
                  <div
                    className={`flex w-full items-center justify-between rounded-[10px] text-[11.5px] font-semibold transition ${
                      activeNav === "transport" || navigatingNav === "transport"
                        ? ACTIVE_PILL_CLS
                        : transportOpen
                          ? OPEN_GROUP_CLS
                          : IDLE_PILL_CLS
                    }`}
                  >
                    <Link
                      href={buildSchoolRoute(school.slug, "transport")}
                                onMouseEnter={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "transport"),
                          activeNav === "transport",
                        )
                      }
                      onFocus={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "transport"),
                          activeNav === "transport",
                        )
                      }
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        setOpenMenuGroup("transport");
                        if (activeNav !== "transport") setNavigatingNav("transport");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.transport, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span>Transport</span>
                    </Link>
                    <button
                      id="transport-dropdown-btn"
                      type="button"
                      onClick={() => toggleMenuGroup("transport")}
                      aria-expanded={transportOpen}
                      aria-controls="transport-submenu"
                      aria-label="Toggle Transport menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          transportOpen
                            ? `rotate-180 ${activeNav === "transport" ? "text-white" : "text-[#7A38E5] dark:text-[#29D8F5]"}`
                            : `rotate-0 ${activeNav === "transport" ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"}`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
              </div>
              )}
              {isModuleEnabled("communications") && (
              <div>
                {!isMiniRail && communicationsOpen && (
                  <div id="communications-submenu" className={SUBMENU_UP_CONTAINER_CLS}>
                    {renderCommunicationsSubLinks()}
                  </div>
                )}
                {isMiniRail ? (
                  <button
                    id="communications-dropdown-btn"
                    type="button"
                    title="Communication"
                    onClick={(e) => openOrToggleFlyout("communications", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "communications"}
                    aria-controls="rail-flyout-communications"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                      activeNav === "communications" || navigatingNav === "communications"
                        ? ACTIVE_PILL_CLS
                        : IDLE_PILL_CLS
                    }`}
                  >
                    {React.createElement(ACCORDION_ICONS.communications, {
                      className: "h-3.5 w-3.5 shrink-0",
                      "aria-hidden": true,
                    })}
                  </button>
                ) : (
                  <div
                    className={`flex w-full items-center justify-between rounded-[10px] text-[11.5px] font-semibold transition ${
                      activeNav === "communications" || navigatingNav === "communications"
                        ? ACTIVE_PILL_CLS
                        : communicationsOpen
                          ? OPEN_GROUP_CLS
                          : IDLE_PILL_CLS
                    }`}
                  >
                    <Link
                      href={buildSchoolRoute(school.slug, "communications")}
                                onMouseEnter={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "communications"),
                          activeNav === "communications",
                        )
                      }
                      onFocus={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "communications"),
                          activeNav === "communications",
                        )
                      }
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        setOpenMenuGroup("communications");
                        if (activeNav !== "communications") setNavigatingNav("communications");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.communications, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span>Communication</span>
                    </Link>
                    <button
                      id="communications-dropdown-btn"
                      type="button"
                      onClick={() => toggleMenuGroup("communications")}
                      aria-expanded={communicationsOpen}
                      aria-controls="communications-submenu"
                      aria-label="Toggle Communication menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          communicationsOpen
                            ? `rotate-180 ${activeNav === "communications" ? "text-white" : "text-[#7A38E5] dark:text-[#29D8F5]"}`
                            : `rotate-0 ${activeNav === "communications" ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"}`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
              </div>
              )}
              {SHELL_DIRECT_GROUPS.operations.map(renderDirectNavItem)}

              {/* SECTION 5: REPORTS, SETTINGS & GOVERNANCE */}
              {renderSectionLabel("Governance & Settings")}
              {SHELL_DIRECT_GROUPS.governance.map(renderDirectNavItem)}

              <div>
                {!isMiniRail && settingsOpen && (
                  <div id="settings-submenu" className={SUBMENU_UP_CONTAINER_CLS}>
                    {renderSettingsSubLinks()}
                  </div>
                )}
                {isMiniRail ? (
                  <button
                    id="settings-dropdown-btn"
                    type="button"
                    title="Settings & Security"
                    onClick={(e) => openOrToggleFlyout("settings", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "settings"}
                    aria-controls="rail-flyout-settings"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                      activeNav === "settings" || navigatingNav === "settings"
                        ? ACTIVE_PILL_CLS
                        : IDLE_PILL_CLS
                    }`}
                  >
                    {React.createElement(ACCORDION_ICONS.settings, {
                      className: "h-3.5 w-3.5 shrink-0",
                      "aria-hidden": true,
                    })}
                  </button>
                ) : (
                  <div
                    className={`flex w-full items-center justify-between rounded-[10px] text-[11.5px] font-semibold transition ${
                      activeNav === "settings" || navigatingNav === "settings"
                        ? ACTIVE_PILL_CLS
                        : settingsOpen
                          ? OPEN_GROUP_CLS
                          : IDLE_PILL_CLS
                    }`}
                  >
                    <Link
                      href={buildSchoolRoute(school.slug, "settings")}
                      onMouseEnter={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "settings"),
                          activeNav === "settings",
                        )
                      }
                      onFocus={() =>
                        prefetchIfIdle(
                          buildSchoolRoute(school.slug, "settings"),
                          activeNav === "settings",
                        )
                      }
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        setOpenMenuGroup("settings");
                        if (activeNav !== "settings") setNavigatingNav("settings");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.settings, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span>Settings</span>
                    </Link>
                    <button
                      id="settings-dropdown-btn"
                      type="button"
                      onClick={() => toggleMenuGroup("settings")}
                      aria-expanded={settingsOpen}
                      aria-controls="settings-submenu"
                      aria-label="Toggle Settings menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          settingsOpen
                            ? `rotate-180 ${activeNav === "settings" ? "text-white" : "text-[#7A38E5] dark:text-[#29D8F5]"}`
                            : `rotate-0 ${activeNav === "settings" ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"}`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
              </div>

              {SHELL_DIRECT_GROUPS.institutional.map(renderDirectNavItem)}

              {/* SECTION 6: TENANT PORTALS */}
              {renderSectionLabel("Tenant Portals")}
              {isMiniRail ? (
                <button
                  id="portals-rail-btn"
                  type="button"
                  title="Tenant Portals"
                  onClick={(e) => openOrToggleFlyout("portals", e.currentTarget)}
                  aria-expanded={activeFlyout?.key === "portals"}
                  aria-controls="rail-flyout-portals"
                  className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
                    activeFlyout?.key === "portals" ? OPEN_GROUP_CLS : IDLE_PILL_CLS
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
              ) : (
                <div className="space-y-0.5">
                  {PORTAL_LINKS.map((p) => {
                    const enabled = entitlements ? Boolean(entitlements.modules[p.key]) : true;
                    const PortalIcon =
                      p.key === "portalTeacher"
                        ? BookOpen
                        : p.key === "portalParent"
                          ? Users
                          : GraduationCap;
                    return (
                      <Link
                        key={p.key}
                        href={buildSchoolRoute(school.slug, p.subPath)}
                        onClick={() => setMobileSidebarOpen(false)}
                        className="flex w-full items-center justify-between rounded-[8px] px-2.5 py-1 text-left text-[11px] font-semibold text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] transition dark:text-[#94A3B8] dark:hover:bg-[#162036] dark:hover:text-[#D9CEFF]"
                      >
                        <span className="flex items-center gap-2.5">
                          <PortalIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{p.label}</span>
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
                            enabled
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {enabled ? "Live" : "Locked"}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </nav>
            </div>

            {/* Sidebar Bottom Plan / Workspace Card */}
            {!isMiniRail ? (
              <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#2E2A69] dark:bg-[#1E1B4B]/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {entitlements?.planName || "Workspace Plan"}
                  </span>
                  <span className="rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[9.5px] font-bold text-[#6D28D9] dark:bg-[#2E2A69] dark:text-[#A78BFA]">
                    {school.affiliationBoard}
                  </span>
                </div>
                <p className="mt-1 truncate text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  Code: {school.code}{school.uniqueId ? ` · ${school.uniqueId}` : ""}
                </p>
                <Link
                  href={buildSchoolRoute(school.slug, "settings?tab=billing")}
                  onClick={() => setMobileSidebarOpen(false)}
                  className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs transition hover:opacity-95"
                >
                  <span>Manage Plan</span>
                  <span aria-hidden="true">&rarr;</span>
                </Link>
              </div>
            ) : (
              <div
                className="hidden lg:flex mt-3 flex-col items-center gap-1.5"
                title={`${school.name} (${school.code})`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[9px] font-extrabold text-[#6D28D9] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#A78BFA]">
                  {school.affiliationBoard.slice(0, 4)}
                </span>
              </div>
            )}
          </div>
          {renderFlyoutPanel()}
        </aside>

        {/* Mobile Backdrop */}
        {mobileSidebarOpen && (
          <div
            className="fixed inset-0 top-14 z-20 bg-black/30 backdrop-blur-xs lg:hidden dark:bg-black/60"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}

        {/* Main Workspace Content */}
        <div
          className={`flex-1 min-w-0 transition-[padding] duration-300 ease-in-out ${
            desktopSidebarOpen ? "lg:pl-[240px]" : "lg:pl-[68px]"
          }`}
        >
          <main className="min-w-0 overflow-x-hidden p-2.5 sm:p-4 lg:p-4 space-y-3 sm:space-y-3.5 max-w-[1440px] mx-auto w-full flex flex-col justify-between">
            <div className="space-y-3">{children}</div>
          </main>
        </div>
      </div>

      {/* =========================================================================
          IN-PORTAL SUPPORT & FEEDBACK MODAL (Never leaves school workspace)
          ========================================================================= */}
      {portalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="portal-support-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 dark:bg-black/65"
        >
          <div className="w-full max-w-md rounded-[20px] border border-[#E2E8F0]/95 surface-glass-chrome p-4 shadow-[0_24px_64px_rgba(15, 23, 42,0.22)] dark:border-[#334155] dark:shadow-[0_24px_64px_rgba(2, 6, 23,0.65)]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 mb-4 dark:border-[#1E293B]">
              <div>
                <h3 id="portal-support-modal-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {portalModal === "support" ? "Contact School Support" : "Share Product Feedback"}
                </h3>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Submitting as {user.name} · {school.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPortalModal(null)}
                aria-label="Close dialog"
                className="rounded-full p-1 text-[#64748B] hover:bg-[#F6F2FF] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1F2447] dark:hover:text-[#F8FAFC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {submitFeedbackMsg && (
              <div
                className={`mb-4 flex items-start gap-2 rounded-[12px] border p-3 text-xs font-medium ${
                  submitFeedbackMsg.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300"
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{submitFeedbackMsg.text}</span>
              </div>
            )}

            <form onSubmit={handleSubmitPortalForm} className="space-y-3.5">
              {portalModal === "support" ? (
                <div>
                  <label className="block text-xs font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]">
                    Subject <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={150}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Fee receipt setup question"
                    className="w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:placeholder:text-[#64748B]"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]">Category</label>
                    <select
                      value={feedbackCategory}
                      onChange={(e) =>
                        setFeedbackCategory(
                          e.target.value as
                            | "General Experience"
                            | "Feature Request"
                            | "Bug Report"
                            | "Design & Usability"
                            | "Administration & Billing",
                        )
                      }
                      className="w-full rounded-[10px] border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                    >
                      <option value="General Experience">General Experience</option>
                      <option value="Feature Request">Feature Request</option>
                      <option value="Bug Report">Bug Report</option>
                      <option value="Design & Usability">Design &amp; Usability</option>
                      <option value="Administration & Billing">Administration &amp; Billing</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]">Rating</label>
                    <select
                      value={rating}
                      onChange={(e) => setRating(Number(e.target.value))}
                      className="w-full rounded-[10px] border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                    >
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n} / 5
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]">
                  {portalModal === "support" ? "How can we help?" : "Your Feedback"}{" "}
                  <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  minLength={portalModal === "support" ? 10 : 5}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your request or feedback..."
                  className="w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:placeholder:text-[#64748B]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPortalModal(null)}
                  className="rounded-[10px] border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer dark:border-[#334155] dark:text-[#E2E8F0] dark:hover:bg-[#1D2245]"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-[0_8px_20px_rgba(122, 56, 229,0.28)] hover:brightness-110 disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>{isSubmitting ? "Submitting..." : "Submit"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <GlobalSearchModal
        open={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        schoolSlug={school.slug}
        schoolName={school.name}
      />
    </div>
  );
}
