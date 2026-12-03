"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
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
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import {
  ACCORDION_ICONS,
  ACADEMICS_PEOPLE_ITEMS,
  ACADEMICS_SUB_ITEMS,
  ADMISSIONS_SUB_ITEMS,
  ATTENDANCE_SUB_ITEMS,
  PORTAL_LINKS,
  SETTINGS_SUB_ITEMS,
  SHELL_DIRECT_GROUPS,
  STAFF_SUB_ITEMS,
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

interface SchoolWorkspaceShellProps {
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
  children: React.ReactNode;
}

type FlyoutKey = AccordionGroupId | "portals";

interface FlyoutPosition {
  key: FlyoutKey;
  topPx: number;
}

const ACTIVE_PILL_CLS =
  "bg-gradient-to-r from-[#7C3AED] via-[#663CF6] to-[#4F27E8] text-white shadow-[0_6px_18px_rgba(102,60,246,0.28)]";

const OPEN_GROUP_CLS =
  "bg-gradient-to-r from-[#F3ECFF] to-[#EBF3FE] text-[#5B2EDB] dark:from-[#1F1A45] dark:to-[#182246] dark:text-[#C4B5FD]";

const IDLE_PILL_CLS =
  "text-[#4D5072] hover:bg-gradient-to-r hover:from-[#F4EEFE] hover:to-[#EEF5FE] hover:text-[#5B2EDB] dark:text-[#B4BDD9] dark:hover:bg-gradient-to-r dark:hover:from-[#1D1942] dark:hover:to-[#172144] dark:hover:text-[#D9CEFF]";

const SUBMENU_CONTAINER_CLS =
  "mt-1 ml-3.5 space-y-0.5 rounded-[12px] border border-[#DDD5FA]/90 surface-strip-lavender p-1.5 text-[11px] font-medium text-[#4D5072] dark:border-[#2E2A5E] dark:text-[#B4BDD9]";

const SUBLINK_ACTIVE_CLS =
  "border-[#7C3AED] bg-white/95 font-bold text-[#5B2EDB] shadow-[0_4px_12px_rgba(102,60,246,0.12)] dark:border-[#8B5CF6] dark:bg-[#221D4C] dark:text-[#E2D9FF]";

const SUBLINK_IDLE_CLS =
  "border-transparent text-[#4D5072] hover:border-[#7C3AED]/70 hover:bg-white/85 hover:text-[#5B2EDB] dark:text-[#B4BDD9] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1E2245] dark:hover:text-[#D9CEFF]";

export function SchoolWorkspaceShell({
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
  entitlements,
  academicSessionLabel,
  noticeCount = 0,
  onOpenSearch,
  children,
}: SchoolWorkspaceShellProps) {
  const router = useRouter();
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const inAcademicsHub =
    activeNav === "academics" ||
    activeNav === "teachers" ||
    activeNav === "students" ||
    activeNav === "parents";

  const [admissionsOpen, setAdmissionsOpen] = useState(activeNav === "admissions");
  const [academicsOpen, setAcademicsOpen] = useState(inAcademicsHub);
  const [attendanceOpen, setAttendanceOpen] = useState(activeNav === "attendance");
  const [staffOpen, setStaffOpen] = useState(
    activeNav === "staff" || activeSubNav === "add-teacher",
  );
  const [settingsOpen, setSettingsOpen] = useState(activeNav === "settings");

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
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || "Unable to send support inquiry.");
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
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || "Unable to submit feedback.");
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
        className={`text-[9.5px] font-bold uppercase tracking-wider text-[#76799C] dark:text-[#8E96C0] ${
          isMiniRail ? "lg:hidden" : ""
        }`}
      >
        {title}
      </p>
      {isMiniRail && (
        <div className="hidden lg:block h-px w-full bg-[#DFE3F5]/90 dark:bg-[#252A4D]" />
      )}
    </div>
  );

  const renderDirectNavItem = (item: DirectNavItemConfig) => {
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
          if (activeNav !== item.navKey) setNavigatingNav(item.navKey);
        }}
        className={`group relative flex items-center rounded-[10px] text-[11.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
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
              active ? "text-white" : "text-[#CAD0EB] dark:text-[#4C5582]"
            }`}
            aria-hidden="true"
          />
        ) : null}
        {isMiniRail && showNoticeBadge && (
          <span className="hidden lg:block absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#141731]" />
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
            prefetch={false}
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
            className={`flex w-full items-center gap-2 rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isSubActive
                  ? "bg-[#663CF6] dark:bg-[#A78BFA]"
                  : "bg-[#CAD0EB] dark:bg-[#4C5582]"
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{subItem.label}</span>
          </Link>
        );
      })}
    </>
  );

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
            prefetch={false}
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
            className={`flex w-full items-center gap-2 rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isSubActive
                  ? "bg-[#663CF6] dark:bg-[#A78BFA]"
                  : "bg-[#CAD0EB] dark:bg-[#4C5582]"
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
        return (
          <Link
            key={subItem.subPath}
            href={href}
            prefetch={false}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onClick={() => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              setNavigatingNav("attendance");
            }}
            className={`flex w-full items-center rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${SUBLINK_IDLE_CLS}`}
          >
            {subItem.label}
          </Link>
        );
      })}
    </>
  );

  const renderStaffSubLinks = () => (
    <>
      {STAFF_SUB_ITEMS.map((subItem) => {
        const isSubActive =
          activeSubNav === subItem.key ||
          (activeNav === "staff" && !activeSubNav && subItem.key === "staff-directory");
        const href = buildSchoolRoute(school.slug, subItem.subPath);
        return (
          <Link
            key={subItem.key}
            href={href}
            prefetch={false}
            aria-current={isSubActive ? "page" : undefined}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onFocus={() => prefetchIfIdle(href, false)}
            onClick={() => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
            }}
            className={`flex w-full items-center justify-between rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
              isSubActive ? SUBLINK_ACTIVE_CLS : SUBLINK_IDLE_CLS
            }`}
          >
            <span>{subItem.label}</span>
            {"badge" in subItem && subItem.badge && (
              <span className="rounded-full bg-[#EDE7FF] px-1.5 py-0.5 text-[9px] font-extrabold text-[#663CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                {subItem.badge}
              </span>
            )}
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
            prefetch={false}
            onMouseEnter={() => prefetchIfIdle(href, false)}
            onClick={() => {
              setMobileSidebarOpen(false);
              setActiveFlyout(null);
              setNavigatingNav("settings");
            }}
            className={`flex w-full items-center rounded-[8px] border-l-2 px-2.5 py-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${SUBLINK_IDLE_CLS}`}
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
      title = "Academics & People";
      content = renderAcademicsSubLinks();
    } else if (activeFlyout.key === "attendance") {
      title = "Attendance & Calendar";
      content = renderAttendanceSubLinks();
    } else if (activeFlyout.key === "staff") {
      title = "Staff & HR Directory";
      content = renderStaffSubLinks();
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
            className="flex w-full items-center justify-between rounded-[8px] border-l-2 border-transparent px-2.5 py-1.5 text-left text-[#4D5072] hover:border-[#7C3AED]/70 hover:bg-white/85 hover:text-[#5B2EDB] dark:text-[#B4BDD9] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1E2245] dark:hover:text-[#D9CEFF]"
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
        style={{ top: `${activeFlyout.topPx}px` }}
        className="hidden lg:block fixed left-[84px] z-50 w-56 rounded-[16px] border border-[#D6DBF0]/95 surface-glass-chrome p-2.5 shadow-[0_20px_48px_rgba(24,18,77,0.18)] dark:border-[#2E345B] dark:shadow-[0_22px_50px_rgba(3,5,18,0.7)]"
      >
        <div className="flex items-center justify-between border-b border-[#DFE3F5] px-2 pb-1.5 mb-1.5 dark:border-[#232746]">
          <span className="text-[11px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {title}
          </span>
          <button
            type="button"
            onClick={() => setActiveFlyout(null)}
            aria-label="Close submenu flyout"
            className="rounded-md p-0.5 text-[#76799C] hover:text-[#08093B] dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="space-y-0.5 text-[11px] font-medium">{content}</div>
      </div>
    );
  };

  return (
    <div className="relative min-h-screen bg-transparent text-[#1B1D45] flex flex-col font-sans overflow-x-clip dark:text-[#DCE1F9] transition-colors duration-200">
      <AtmosphericBackground />
      {/* =========================================================================
          1. TOP APP HEADER / BAR (Aurora Glass Enterprise, single-tenant)
          ========================================================================= */}
      <header className="sticky top-0 z-40 h-12 border-b border-[#E3E6F4]/90 surface-glass-chrome px-2.5 sm:px-4 flex items-center shadow-[0_2px_12px_rgba(24,18,77,0.04)] dark:border-[#272B4D] dark:shadow-[0_4px_18px_rgba(3,5,18,0.45)]">
        <div className="flex w-full items-center justify-between gap-2 sm:gap-3">
          {/* Left: Mobile Drawer Toggle, Desktop Mini-Rail Toggle & ScholoNix Brand Crest */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 lg:w-[210px] shrink-0">
            <button
              id="mobile-sidebar-toggle-btn"
              type="button"
              onClick={() => setMobileSidebarOpen((prev) => !prev)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D6DBF0]/90 bg-white/85 text-[#08093B] shadow-2xs transition hover:border-[#7C3AED] hover:bg-[#FAF8FE] lg:hidden cursor-pointer dark:border-[#2E345B] dark:bg-[#161A36]/85 dark:text-[#F3F5FF] dark:hover:border-[#8B5CF6] dark:hover:bg-[#201D47]"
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
              className="hidden lg:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E3E6F4] bg-white/80 text-[#4D5072] transition hover:border-[#7C3AED] hover:bg-[#FAF8FE] hover:text-[#663CF6] cursor-pointer dark:border-[#2E345B] dark:bg-[#161A36]/85 dark:text-[#C5CCF0] dark:hover:border-[#8B5CF6] dark:hover:bg-[#201D47] dark:hover:text-[#C4B5FD]"
              aria-label={desktopSidebarOpen ? "Collapse menu bar to icon rail" : "Expand menu bar"}
              aria-expanded={desktopSidebarOpen}
              aria-controls="school-sidebar"
              title={desktopSidebarOpen ? "Collapse to icon rail" : "Expand menu bar"}
            >
              {desktopSidebarOpen ? (
                <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <Link
              href={dashboardHref}
              className="flex items-center gap-2 min-w-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] rounded-lg"
              title={`${school.name} · ScholoNix`}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#7C3AED] via-[#663CF6] to-[#4F27E8] text-white shadow-[0_3px_10px_rgba(102,60,246,0.28)]">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block text-xs font-extrabold tracking-tight text-[#08093B] truncate dark:text-[#F3F5FF]">
                  ScholoNix
                </span>
                <span className="hidden sm:block text-[9px] font-semibold text-[#663CF6] truncate dark:text-[#A78BFA]">
                  School Management SaaS
                </span>
              </span>
            </Link>
          </div>

          {/* Middle: Compact Pill Search Bar (Ctrl + K) or Dashboard Pill */}
          <div className="flex-1 max-w-md hidden md:block">
            {onOpenSearch ? (
              <button
                type="button"
                onClick={onOpenSearch}
                className="flex w-full items-center justify-between rounded-full border border-[#D6DBF0] bg-[#F7F8FD] px-3 py-1 text-[11.5px] text-[#76799C] transition hover:border-[#7C3AED] hover:bg-white cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#9DA6CC] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1A1E3E]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Search className="h-3.5 w-3.5 shrink-0 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
                  <span className="truncate">Search students, staff, fees, notices, etc...</span>
                </div>
                <kbd className="shrink-0 rounded-md border border-[#D6DBF0] bg-white px-1.5 py-0.5 text-[9.5px] font-mono font-semibold text-[#4D5072] dark:border-[#2E345B] dark:bg-[#0E1026] dark:text-[#C5CCF0]">
                  Ctrl + K
                </kbd>
              </button>
            ) : (
              <Link
                href={dashboardHref}
                className="flex w-full items-center justify-between rounded-full border border-[#D6DBF0] bg-[#F7F8FD] px-3 py-1 text-[11.5px] text-[#76799C] transition hover:border-[#7C3AED] hover:bg-white dark:border-[#30365C] dark:bg-[#141731] dark:text-[#9DA6CC] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1A1E3E]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <LayoutDashboard className="h-3.5 w-3.5 shrink-0 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
                  <span className="truncate">Back to {school.name} Dashboard</span>
                </div>
              </Link>
            )}
          </div>

          {/* Right: Mobile Search Trigger, Theme Toggle, Bell, Help & User Pill */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search school workspace"
                className="inline-flex md:hidden h-8 w-8 items-center justify-center rounded-full border border-[#E3E6F4] bg-white text-[#4D5072] transition hover:border-[#7C3AED] hover:text-[#663CF6] dark:border-[#2E345B] dark:bg-[#161A36] dark:text-[#C5CCF0]"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            <ThemeToggle />

            <SchoolShellNotificationsPopover
              schoolSlug={school.slug}
              initialNoticeCount={noticeCount}
            />

            <Link
              href={helpHref}
              aria-label="Help Center"
              title="Help Center"
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E3E6F4] bg-white/90 text-[#4D5072] transition hover:border-[#7C3AED] hover:text-[#663CF6] dark:border-[#2E345B] dark:bg-[#161A36] dark:text-[#C5CCF0] dark:hover:border-[#8B5CF6] dark:hover:text-[#D9CEFF]"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </Link>

            {/* User Profile Pill & Dropdown */}
            <div ref={userMenuRef} className="relative">
              <button
                id="user-menu-dropdown-btn"
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 rounded-full border border-[#E3E6F4] bg-white/95 p-0.5 pr-2 transition hover:border-[#7C3AED] shadow-2xs cursor-pointer dark:border-[#2E345B] dark:bg-[#161A36] dark:hover:border-[#8B5CF6]"
                aria-expanded={userMenuOpen}
                aria-controls="user-menu-popover"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-[#663CF6] to-[#8B5CF6] text-[11px] font-bold text-white">
                  {user.avatarInitials}
                </div>
                <div className="hidden text-left sm:block">
                  <p className="text-[11px] font-bold leading-tight text-[#08093B] dark:text-[#F3F5FF]">{user.name}</p>
                  <p className="text-[9.5px] leading-tight text-[#76799C] capitalize dark:text-[#9DA6CC]">{user.displayRole}</p>
                </div>
                <ChevronDown
                  className={`h-3 w-3 text-[#4D5072] transition-transform duration-200 dark:text-[#9DA6CC] ${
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
                  className="absolute right-0 mt-2.5 w-64 rounded-[18px] border border-[#D6DBF0]/95 surface-glass-chrome p-2 shadow-[0_20px_48px_rgba(24,18,77,0.18)] z-50 dark:border-[#2E345B] dark:shadow-[0_22px_50px_rgba(3,5,18,0.65)]"
                >
                  <div className="px-3 py-2.5 border-b border-[#DFE3F5] dark:border-[#232746]">
                    <p className="text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">{user.name}</p>
                    <p className="text-[11px] text-[#76799C] truncate dark:text-[#9DA6CC]">
                      {user.email || user.displayRole}
                    </p>
                    <span className="inline-block mt-1.5 rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-bold text-[#663CF6] max-w-full truncate dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                      {school.name}
                    </span>
                  </div>
                  <div className="py-1 space-y-0.5">
                    <Link
                      href={profileHref}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#4D5072] hover:bg-[#F6F5FD] hover:text-[#663CF6] dark:text-[#C5CCF0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>School Profile</span>
                    </Link>
                    <Link
                      href={buildSchoolRoute(school.slug, "settings?tab=security")}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#4D5072] hover:bg-[#F6F5FD] hover:text-[#663CF6] dark:text-[#C5CCF0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Security &amp; Password</span>
                    </Link>
                    <Link
                      href={buildSchoolRoute(school.slug, "settings?tab=roles")}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#4D5072] hover:bg-[#F6F5FD] hover:text-[#663CF6] dark:text-[#C5CCF0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Roles &amp; Access Control</span>
                    </Link>
                    <Link
                      href={helpHref}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#4D5072] hover:bg-[#F6F5FD] hover:text-[#663CF6] dark:text-[#C5CCF0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Help Center</span>
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => openSupportModal("support")}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#4D5072] hover:bg-[#F6F5FD] hover:text-[#663CF6] cursor-pointer dark:text-[#C5CCF0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Contact Support</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => openSupportModal("feedback")}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-xs font-medium text-[#4D5072] hover:bg-[#F6F5FD] hover:text-[#663CF6] cursor-pointer dark:text-[#C5CCF0] dark:hover:bg-[#1E2244] dark:hover:text-[#D9CEFF]"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
                      <span>Give Feedback</span>
                    </button>
                  </div>
                  <div className="border-t border-[#DFE3F5] pt-1 dark:border-[#232746]">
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
          className={`fixed top-12 left-0 bottom-0 z-30 h-[calc(100dvh-3rem)] w-[236px] border-r border-[#E3E6F4]/90 surface-glass-chrome transform transition-[width,transform,visibility] duration-300 ease-in-out dark:border-[#272B4D] lg:translate-x-0 lg:visible lg:pointer-events-auto ${
            mobileSidebarOpen
              ? "translate-x-0 visible pointer-events-auto"
              : "-translate-x-full invisible pointer-events-none"
          } ${desktopSidebarOpen ? "lg:w-[224px]" : "lg:w-[68px]"}`}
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
                  className="flex items-center gap-2 rounded-[10px] border border-[#E3E6F4] bg-gradient-to-r from-[#FAF8FF] to-[#F3F6FF] p-2 transition hover:border-[#9B76FF] dark:border-[#2E345B] dark:from-[#181B38] dark:to-[#131C3A]"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#EDE7FF] to-[#DBEAFE] text-[#5B35F5] border border-[#DDD6FE] dark:border-[#342F68] dark:from-[#231A4A] dark:to-[#172554] dark:text-[#C4B5FD]">
                    <Building2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                      {school.name}
                    </p>
                    <p className="truncate text-[9.5px] font-medium text-[#76799C] dark:text-[#9DA6CC]">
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
                  className="hidden lg:flex mx-auto h-9 w-9 items-center justify-center rounded-lg border border-[#DDD6FE] bg-[#EDE7FF]/80 text-[#5B35F5] dark:border-[#342F68] dark:bg-[#1D1840] dark:text-[#C4B5FD]"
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
                    if (activeNav !== "dashboard") setNavigatingNav("dashboard");
                  }}
                  className={`flex items-center rounded-[10px] text-[11.5px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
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
                      setAdmissionsOpen((prev) => !prev);
                    }
                  }}
                  aria-expanded={isMiniRail ? activeFlyout?.key === "admissions" : admissionsOpen}
                  aria-controls={isMiniRail ? "rail-flyout-admissions" : "admissions-submenu"}
                  className={`flex items-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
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
                        ? `rotate-180 ${activeNav === "admissions" ? "text-white" : "text-[#663CF6] dark:text-[#A78BFA]"}`
                        : `rotate-0 ${activeNav === "admissions" ? "text-white" : "text-[#76799C] dark:text-[#9DA6CC]"}`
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
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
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
                      prefetch={false}
                      onMouseEnter={() => {
                        if (inAcademicsHub && onPrefetchAcademicsNav) {
                          onPrefetchAcademicsNav("academics");
                        } else {
                          prefetchIfIdle(buildSchoolRoute(school.slug, "academics"), activeNav === "academics");
                        }
                      }}
                      onClick={(e) => {
                        setMobileSidebarOpen(false);
                        setAcademicsOpen(true);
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
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] rounded-l-[10px]"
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
                      onClick={() => setAcademicsOpen((prev) => !prev)}
                      aria-expanded={academicsOpen}
                      aria-controls="academics-submenu"
                      aria-label="Toggle Academics menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          academicsOpen
                            ? `rotate-180 ${activeNav === "academics" ? "text-white" : "text-[#663CF6] dark:text-[#A78BFA]"}`
                            : `rotate-0 ${activeNav === "academics" ? "text-white" : "text-[#76799C] dark:text-[#9DA6CC]"}`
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

              {ACADEMICS_PEOPLE_ITEMS.map((item) => {
                const Icon = item.icon;
                const href = buildSchoolRoute(school.slug, item.subPath);
                const active = activeNav === item.navKey || navigatingNav === item.navKey;
                return (
                  <Link
                    key={item.navKey}
                    href={href}
                    prefetch={false}
                    title={isMiniRail ? item.label : undefined}
                    onMouseEnter={() => {
                      if (inAcademicsHub && onPrefetchAcademicsNav) {
                        onPrefetchAcademicsNav(item.navKey);
                      } else {
                        prefetchIfIdle(href, active);
                      }
                    }}
                    onFocus={() => {
                      if (inAcademicsHub && onPrefetchAcademicsNav) {
                        onPrefetchAcademicsNav(item.navKey);
                      } else {
                        prefetchIfIdle(href, active);
                      }
                    }}
                    onClick={(e) => {
                      setMobileSidebarOpen(false);
                      setActiveFlyout(null);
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
                        onSelectAcademicsNav(item.navKey);
                      } else if (!inAcademicsHub) {
                        setNavigatingNav(item.navKey);
                      }
                    }}
                    className={`group relative flex items-center rounded-[10px] text-[11.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
                      isMiniRail
                        ? "lg:mx-auto lg:h-9 lg:w-9 lg:justify-center lg:px-0 px-2.5 py-1.5 justify-between"
                        : "justify-between px-2.5 py-1.5"
                    } ${active ? ACTIVE_PILL_CLS : IDLE_PILL_CLS}`}
                  >
                    <div className={`flex items-center ${isMiniRail ? "lg:justify-center gap-2.5" : "gap-2.5 min-w-0"}`}>
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className={`truncate ${isMiniRail ? "lg:hidden" : ""}`}>{item.label}</span>
                    </div>
                    {!isMiniRail && (
                      <ChevronRight
                        className={`h-3 w-3 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                          active ? "text-white" : "text-[#CAD0EB] dark:text-[#4C5582]"
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </Link>
                );
              })}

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
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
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
                        setAttendanceOpen(true);
                        if (activeNav !== "attendance") setNavigatingNav("attendance");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] rounded-l-[10px]"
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
                      onClick={() => setAttendanceOpen((prev) => !prev)}
                      aria-expanded={attendanceOpen}
                      aria-controls="attendance-submenu"
                      aria-label="Toggle Attendance menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          attendanceOpen
                            ? `rotate-180 ${activeNav === "attendance" ? "text-white" : "text-[#663CF6] dark:text-[#A78BFA]"}`
                            : `rotate-0 ${activeNav === "attendance" ? "text-white" : "text-[#76799C] dark:text-[#9DA6CC]"}`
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

              {SHELL_DIRECT_GROUPS.academicsExtras.map(renderDirectNavItem)}

              {/* Staff Expandable Split Row */}
              <div>
                {isMiniRail ? (
                  <button
                    id="staff-dropdown-btn"
                    type="button"
                    title="Staff & HR"
                    onClick={(e) => openOrToggleFlyout("staff", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "staff"}
                    aria-controls="rail-flyout-staff"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
                      activeNav === "staff" ||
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
                        setStaffOpen(true);
                        if (activeNav !== "staff") setNavigatingNav("staff");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] rounded-l-[10px]"
                    >
                      {React.createElement(ACCORDION_ICONS.staff, {
                        className: "h-3.5 w-3.5 shrink-0",
                        "aria-hidden": true,
                      })}
                      <span>Staff</span>
                    </Link>
                    <button
                      id="staff-dropdown-btn"
                      type="button"
                      onClick={() => setStaffOpen((prev) => !prev)}
                      aria-expanded={staffOpen}
                      aria-controls="staff-submenu"
                      aria-label="Toggle Staff menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          staffOpen
                            ? `rotate-180 ${
                                activeNav === "staff" || activeSubNav === "add-teacher"
                                  ? "text-white"
                                  : "text-[#663CF6] dark:text-[#A78BFA]"
                              }`
                            : `rotate-0 ${
                                activeNav === "staff" || activeSubNav === "add-teacher"
                                  ? "text-white"
                                  : "text-[#76799C] dark:text-[#9DA6CC]"
                              }`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}

                {!isMiniRail && staffOpen && (
                  <div id="staff-submenu" className={SUBMENU_CONTAINER_CLS}>
                    {renderStaffSubLinks()}
                  </div>
                )}
              </div>

              {/* SECTION 4: CAMPUS OPERATIONS */}
              {renderSectionLabel("Campus Operations")}
              {SHELL_DIRECT_GROUPS.operations.map(renderDirectNavItem)}

              {/* SECTION 5: REPORTS, SETTINGS & GOVERNANCE */}
              {renderSectionLabel("Governance & Settings")}
              {SHELL_DIRECT_GROUPS.governance.map(renderDirectNavItem)}

              <div>
                {isMiniRail ? (
                  <button
                    id="settings-dropdown-btn"
                    type="button"
                    title="Settings & Security"
                    onClick={(e) => openOrToggleFlyout("settings", e.currentTarget)}
                    aria-expanded={activeFlyout?.key === "settings"}
                    aria-controls="rail-flyout-settings"
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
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
                        setSettingsOpen(true);
                        if (activeNav !== "settings") setNavigatingNav("settings");
                      }}
                      className="flex flex-1 items-center gap-2.5 px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] rounded-l-[10px]"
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
                      onClick={() => setSettingsOpen((prev) => !prev)}
                      aria-expanded={settingsOpen}
                      aria-controls="settings-submenu"
                      aria-label="Toggle Settings menu"
                      className="mr-1.5 flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6]"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                          settingsOpen
                            ? `rotate-180 ${activeNav === "settings" ? "text-white" : "text-[#663CF6] dark:text-[#A78BFA]"}`
                            : `rotate-0 ${activeNav === "settings" ? "text-white" : "text-[#76799C] dark:text-[#9DA6CC]"}`
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
                {!isMiniRail && settingsOpen && (
                  <div id="settings-submenu" className={SUBMENU_CONTAINER_CLS}>
                    {renderSettingsSubLinks()}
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
                  className={`mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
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
                        className="flex w-full items-center justify-between rounded-[8px] px-2.5 py-1 text-left text-[11px] font-semibold text-[#4D5072] hover:bg-[#FAF8FE] hover:text-[#663CF6] transition dark:text-[#B4BDD9] dark:hover:bg-[#191D3D] dark:hover:text-[#D9CEFF]"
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

            {/* Sidebar Bottom Footer Strip */}
            {!isMiniRail ? (
              <div className="mt-3 rounded-[10px] border border-[#E3E6F4] bg-[#F7F8FD]/90 px-2.5 py-2 text-center dark:border-[#2B3058] dark:bg-[#141731]/80">
                <p className="text-[9.5px] font-bold text-[#663CF6] dark:text-[#A78BFA]">
                  {school.affiliationBoard} · {school.code}
                </p>
                {school.uniqueId && (
                  <p className="mt-0.5 text-[9.5px] font-mono font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                    ID: {school.uniqueId}
                  </p>
                )}
              </div>
            ) : (
              <div
                className="hidden lg:flex mt-3 flex-col items-center gap-1.5"
                title={`${school.name} (${school.code})`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DDD6FE] bg-[#EDE7FF]/80 text-[9px] font-extrabold text-[#5B35F5] dark:border-[#342F68] dark:bg-[#1D1840] dark:text-[#C4B5FD]">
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
            className="fixed inset-0 top-12 z-20 bg-black/30 backdrop-blur-xs lg:hidden dark:bg-black/60"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}

        {/* Main Workspace Content */}
        <div
          className={`flex-1 min-w-0 transition-[padding] duration-300 ease-in-out ${
            desktopSidebarOpen ? "lg:pl-[224px]" : "lg:pl-[68px]"
          }`}
        >
          <main className="min-w-0 overflow-x-hidden p-2.5 sm:p-4 lg:p-5 space-y-3 sm:space-y-3.5 max-w-[1440px] mx-auto w-full flex flex-col justify-between">
            <div className="space-y-3">{children}</div>

            {/* Shared In-Portal Footer */}
            <div className="pt-1">
              <footer className="border-t border-[#DFE3F5] pt-3 pb-2 text-[11px] text-[#76799C] flex flex-col sm:flex-row items-center justify-between gap-2 dark:border-[#232746] dark:text-[#9DA6CC]">
                <p>
                  &copy; {new Date().getFullYear()} ScholoNix · {school.name} Workspace
                </p>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => openSupportModal("support")}
                    className="hover:text-[#663CF6] dark:hover:text-[#C4B5FD] cursor-pointer"
                  >
                    Support
                  </button>
                  <button
                    type="button"
                    onClick={() => openSupportModal("feedback")}
                    className="hover:text-[#663CF6] dark:hover:text-[#C4B5FD] cursor-pointer"
                  >
                    Feedback
                  </button>
                  <Link href={helpHref} className="hover:text-[#663CF6] dark:hover:text-[#C4B5FD]">
                    Help Center
                  </Link>
                </div>
              </footer>
            </div>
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
          <div className="w-full max-w-md rounded-[20px] border border-[#D6DBF0]/95 surface-glass-chrome p-6 shadow-[0_24px_64px_rgba(24,18,77,0.22)] dark:border-[#2E345B] dark:shadow-[0_24px_64px_rgba(3,5,18,0.65)]">
            <div className="flex items-center justify-between border-b border-[#DFE3F5] pb-3 mb-4 dark:border-[#232746]">
              <div>
                <h3 id="portal-support-modal-title" className="text-base font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  {portalModal === "support" ? "Contact School Support" : "Share Product Feedback"}
                </h3>
                <p className="text-[11px] text-[#76799C] dark:text-[#9DA6CC]">
                  Submitting as {user.name} · {school.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPortalModal(null)}
                aria-label="Close dialog"
                className="rounded-full p-1 text-[#76799C] hover:bg-[#FAF8FE] hover:text-[#08093B] cursor-pointer dark:text-[#9DA6CC] dark:hover:bg-[#1F2447] dark:hover:text-[#F3F5FF]"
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
                  <label className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]">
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
                    className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs text-[#08093B] focus:border-[#663CF6] focus:outline-none dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#DCE1F9] dark:placeholder:text-[#7A83AD]"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]">Category</label>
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
                      className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-2.5 py-2 text-xs text-[#08093B] focus:border-[#663CF6] focus:outline-none dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#DCE1F9]"
                    >
                      <option value="General Experience">General Experience</option>
                      <option value="Feature Request">Feature Request</option>
                      <option value="Bug Report">Bug Report</option>
                      <option value="Design & Usability">Design &amp; Usability</option>
                      <option value="Administration & Billing">Administration &amp; Billing</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]">Rating</label>
                    <select
                      value={rating}
                      onChange={(e) => setRating(Number(e.target.value))}
                      className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-2.5 py-2 text-xs text-[#08093B] focus:border-[#663CF6] focus:outline-none dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#DCE1F9]"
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
                <label className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]">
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
                  className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs text-[#08093B] focus:border-[#663CF6] focus:outline-none dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#DCE1F9] dark:placeholder:text-[#7A83AD]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPortalModal(null)}
                  className="rounded-[10px] border border-[#CAD0EB] px-4 py-2 text-xs font-bold text-[#4D5072] hover:bg-[#F8FAFC] cursor-pointer dark:border-[#30365C] dark:text-[#C5CCF0] dark:hover:bg-[#1D2245]"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#7C3AED] via-[#663CF6] to-[#4F27E8] px-4 py-2 text-xs font-bold text-white shadow-[0_8px_20px_rgba(102,60,246,0.28)] hover:brightness-110 disabled:opacity-60 cursor-pointer"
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
    </div>
  );
}
