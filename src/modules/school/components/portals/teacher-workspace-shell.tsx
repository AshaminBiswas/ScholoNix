"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Bell,
  BookMarked,
  Building2,
  Calendar,
  CalendarDays,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import type { PortalNotificationItem, TeacherRosterStudentItem } from "@/modules/school/portals";

export type TeacherWorkspaceSection =
  | "overview"
  | "daily-classes"
  | "weekly-classes"
  | "classes"
  | "homework"
  | "attendance"
  | "exam-schedule"
  | "mock-exams"
  | "question-bank"
  | "question-papers"
  | "submissions"
  | "evaluation"
  | "marks"
  | "leave"
  | "notices";

interface TeacherWorkspaceShellProps {
  school: {
    id: string;
    name: string;
    slug: string;
    uniqueId?: string | null;
    code?: string | null;
    affiliationBoard?: string | null;
  };
  user: {
    id: string;
    name: string;
    role: string;
    email?: string | null;
    phone?: string | null;
  };
  teacherName?: string | null;
  teacherDesignation?: string | null;
  teacherCode?: string | null;
  academicSessionLabel?: string | null;
  planName: string;
  entitlements?: EffectiveTenantEntitlements;
  activeSection: TeacherWorkspaceSection;
  onSelectSection: (section: TeacherWorkspaceSection) => void;
  notifications?: PortalNotificationItem[];
  onMarkNotificationsRead?: () => void;
  pendingStudentLeavesCount?: number;
  requiresVerification?: boolean;
  onOpenVerification?: () => void;
  rosterStudents?: TeacherRosterStudentItem[];
  onSelectStudentFromSearch?: (studentName: string) => void;
  children: React.ReactNode;
}

const ACTIVE_PILL_CLS =
  "bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white shadow-[0_6px_18px_rgba(109,40,217,0.32)]";

const IDLE_PILL_CLS =
  "text-[#475569] hover:bg-[#F5F3FF] hover:text-[#6D28D9] dark:text-[#94A3B8] dark:hover:bg-[#1E1B4B]/70 dark:hover:text-[#F8FAFC]";

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "TC";
}

interface TeacherNavItem {
  id: TeacherWorkspaceSection;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  badge: number;
}

interface TeacherNavGroup {
  label: string;
  items: TeacherNavItem[];
}

export function TeacherWorkspaceShell({
  school,
  user,
  teacherName,
  teacherDesignation,
  teacherCode,
  academicSessionLabel,
  planName,
  entitlements,
  activeSection,
  onSelectSection,
  notifications = [],
  onMarkNotificationsRead,
  pendingStudentLeavesCount = 0,
  requiresVerification = false,
  onOpenVerification,
  rosterStudents = [],
  onSelectStudentFromSearch,
  children,
}: TeacherWorkspaceShellProps) {
  const router = useRouter();
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");
  const [supportSending, setSupportSending] = useState(false);
  const [supportFeedback, setSupportFeedback] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const userMenuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const isLeadership =
    user.role === "SCHOOL_ADMIN" ||
    user.role === "PRINCIPAL" ||
    user.role === "PLATFORM_SUPER_ADMIN";

  const displayName = teacherName?.trim() || user.name;
  const displaySubtitle = teacherDesignation?.trim() || (isLeadership ? "Admin Preview" : "Teacher");
  const initials = getInitials(displayName);
  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;
  const isMiniRail = !desktopSidebarOpen && !mobileSidebarOpen;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setUserMenuOpen(false);
        setNotifOpen(false);
        setSupportModalOpen(false);
        setMobileSidebarOpen(false);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, []);

  const navGroups = useMemo<TeacherNavGroup[]>(
    () => [
      {
        label: "Overview",
        items: [
          {
            id: "overview" as const,
            label: "Dashboard",
            hint: "KPIs, schedule & quick actions",
            icon: LayoutDashboard,
            badge: 0,
          },
        ],
      },
      {
        label: "Classes & Teaching",
        items: [
          {
            id: "daily-classes" as const,
            label: "Daily Classes",
            hint: "Today's periods & session logs",
            icon: Clock,
            badge: 0,
          },
          {
            id: "weekly-classes" as const,
            label: "Weekly Classes",
            hint: "Mon-Sat timetable & workload",
            icon: CalendarDays,
            badge: 0,
          },
          {
            id: "classes" as const,
            label: "Classes & Roster",
            hint: "Allocations, students & remarks",
            icon: Users,
            badge: 0,
          },
          {
            id: "homework" as const,
            label: "Homework",
            hint: "Assign & track class homework",
            icon: BookMarked,
            badge: 0,
          },
        ],
      },
      {
        label: "Attendance",
        items: [
          {
            id: "attendance" as const,
            label: "Mark Attendance",
            hint: "Daily class attendance register",
            icon: ClipboardCheck,
            badge: 0,
          },
        ],
      },
      {
        label: "Exams & Assessments",
        items: [
          {
            id: "exam-schedule" as const,
            label: "Exam Schedule",
            hint: "Timetable, halls & student sync",
            icon: Calendar,
            badge: 0,
          },
          {
            id: "mock-exams" as const,
            label: "Conduct & Mock Exams",
            hint: "Exam wizard, eligibility & marks",
            icon: FileSpreadsheet,
            badge: 0,
          },
          {
            id: "question-bank" as const,
            label: "Question Bank",
            hint: "Reusable questions & favorites",
            icon: Layers,
            badge: 0,
          },
          {
            id: "question-papers" as const,
            label: "Question Papers & Sets",
            hint: "Term papers & practice sets",
            icon: FileText,
            badge: 0,
          },
          {
            id: "submissions" as const,
            label: "Exam Submissions",
            hint: "Submission tracking, reminders & reports",
            icon: Send,
            badge: 0,
          },
          {
            id: "evaluation" as const,
            label: "Evaluation & Results",
            hint: "Grade answers, summary & publish",
            icon: CheckCircle2,
            badge: 0,
          },
          {
            id: "marks" as const,
            label: "Marks Entry",
            hint: "Official term exam marks",
            icon: Award,
            badge: 0,
          },
        ],
      },
      {
        label: "Leave & Notices",
        items: [
          {
            id: "leave" as const,
            label: "Leave Requests",
            hint: "Student leave approvals & self leave",
            icon: Calendar,
            badge: pendingStudentLeavesCount,
          },
          {
            id: "notices" as const,
            label: "Notices & Calendar",
            hint: "Circulars, events & guardians",
            icon: Bell,
            badge: unreadNotifCount,
          },
        ],
      },
    ],
    [pendingStudentLeavesCount, unreadNotifCount],
  );

  const externalModuleLinks = useMemo(() => {
    const links: Array<{
      label: string;
      href: string;
      icon: React.ComponentType<{ className?: string }>;
      enabled: boolean;
    }> = [
      {
        label: "Study Resources",
        href: `/${school.slug}/resources`,
        icon: FolderOpen,
        enabled: entitlements ? entitlements.modules.resources !== false : true,
      },
      {
        label: "Leaderboard",
        href: `/${school.slug}/leaderboard`,
        icon: Trophy,
        enabled: entitlements ? entitlements.modules.leaderboard !== false : true,
      },
      {
        label: "Communications",
        href: `/${school.slug}/communications`,
        icon: MessageSquare,
        enabled: entitlements ? entitlements.modules.communications !== false : true,
      },
    ];
    return links.filter((l) => l.enabled);
  }, [entitlements, school.slug]);

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredNavItems = useMemo(() => {
    const all = navGroups.flatMap((g) => g.items);
    if (!normalizedSearch) return all.slice(0, 6);
    return all.filter(
      (i) =>
        i.label.toLowerCase().includes(normalizedSearch) ||
        i.hint.toLowerCase().includes(normalizedSearch),
    );
  }, [navGroups, normalizedSearch]);

  const filteredStudents = useMemo(() => {
    if (!normalizedSearch) return rosterStudents.slice(0, 4);
    return rosterStudents
      .filter((s) =>
        `${s.studentName} ${s.admissionNumber} ${s.className} ${s.sectionName}`
          .toLowerCase()
          .includes(normalizedSearch),
      )
      .slice(0, 6);
  }, [normalizedSearch, rosterStudents]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push(`/${school.slug}/login` as Route);
      router.refresh();
    }
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupportFeedback(null);
    setSupportSending(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: displayName,
          email: user.email || "noreply@scholonix.com",
          phone: user.phone || "",
          schoolName: school.name,
          role: "TEACHER",
          subject: supportSubject.trim() || "Teacher Portal Support Request",
          message: supportMessage.trim(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || "Unable to send support message right now.");
      }
      setSupportSubject("");
      setSupportMessage("");
      setSupportFeedback({ ok: true, text: json.message || "Support request sent!" });
    } catch (err) {
      setSupportFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to submit support request.",
      });
    } finally {
      setSupportSending(false);
    }
  };

  const renderSectionLabel = (title: string) => (
    <div className={`pt-2.5 pb-0.5 ${isMiniRail ? "lg:px-1.5" : "px-2.5"}`}>
      <p
        className={`text-[9.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#8E96C0] ${
          isMiniRail ? "lg:hidden" : ""
        }`}
      >
        {title}
      </p>
      {isMiniRail && (
        <div className="hidden lg:block h-px w-full bg-[#E2E8F0]/90 dark:bg-[#2E2A69]" />
      )}
    </div>
  );

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F24] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col font-sans overflow-x-clip transition-colors duration-200">
      <AtmosphericBackground />

      {/* Sticky Top App Header (Matches SchoolWorkspaceShell) */}
      <header className="sticky top-0 z-40 h-14 border-b border-[#E2E8F0]/90 bg-white/95 backdrop-blur-md px-3 sm:px-5 flex items-center shadow-[0_2px_12px_rgba(15,23,42,0.04)] dark:border-[#2E2A69] dark:bg-[#111827]/95 dark:shadow-[0_4px_18px_rgba(2,6,23,0.45)]">
        <div className="flex w-full items-center justify-between gap-2 sm:gap-3">
          {/* Left: Mobile Drawer Toggle, Desktop Mini-Rail Toggle, School & Session Pill */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
            <button
              id="teacher-mobile-sidebar-toggle-btn"
              type="button"
              onClick={() => setMobileSidebarOpen((prev) => !prev)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0F172A] shadow-2xs transition hover:border-[#8B5CF6] hover:bg-[#F5F3FF] lg:hidden cursor-pointer dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#F8FAFC]"
              aria-label={mobileSidebarOpen ? "Hide menu bar" : "Open menu bar"}
              aria-expanded={mobileSidebarOpen}
              aria-controls="teacher-sidebar"
            >
              {mobileSidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <button
              id="teacher-desktop-sidebar-toggle-btn"
              type="button"
              onClick={() => setDesktopSidebarOpen((prev) => !prev)}
              className="hidden lg:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#8B5CF6] hover:bg-[#F5F3FF] hover:text-[#6D28D9] cursor-pointer dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#E2E8F0] dark:hover:text-[#A78BFA]"
              aria-label={desktopSidebarOpen ? "Collapse menu bar to icon rail" : "Expand menu bar"}
              aria-expanded={desktopSidebarOpen}
              aria-controls="teacher-sidebar"
              title={desktopSidebarOpen ? "Collapse to icon rail" : "Expand menu bar"}
            >
              {desktopSidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <div className="flex items-center gap-2 lg:hidden">
              <BrandLogo imgClassName="h-7 w-auto" asLink={false} />
            </div>

            <div className="hidden xl:flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 dark:border-[#2E2A69] dark:bg-[#1E1B4B]/70">
              <Building2 className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" aria-hidden="true" />
              <span className="max-w-[170px] truncate text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {school.name}
              </span>
              {academicSessionLabel ? (
                <span className="rounded-md bg-[#EDE9FE] px-1.5 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-[#2E2A69] dark:text-[#A78BFA]">
                  {academicSessionLabel}
                </span>
              ) : null}
            </div>
          </div>

          {/* Center: Ctrl+K Workspace Search */}
          <div className="flex-1 max-w-md hidden md:block">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search teacher workspace"
              className="flex w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#64748B] transition hover:border-[#8B5CF6] hover:bg-white cursor-pointer dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#94A3B8] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1E1B4B]/60"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Search className="h-3.5 w-3.5 shrink-0 text-[#6D28D9] dark:text-[#A78BFA]" aria-hidden="true" />
                <span className="truncate">
                  Search students, classes, mock exams, question papers...
                </span>
              </div>
              <kbd className="shrink-0 rounded-md border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#475569] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#E2E8F0]">
                Ctrl + K
              </kbd>
            </button>
          </div>

          {/* Right: Mobile Search, Help, ThemeToggle, Notifications Popover, User Profile Dropdown */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search teacher workspace"
              className="inline-flex md:hidden h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#8B5CF6] hover:text-[#6D28D9] cursor-pointer dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#E2E8F0]"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <Link
              href={`/${school.slug}/help` as Route}
              aria-label="Help Center"
              title="Help Center"
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#8B5CF6] hover:text-[#6D28D9] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#CBD5E1] dark:hover:text-[#A78BFA]"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </Link>

            <ThemeToggle />

            {/* Notifications Popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#8B5CF6] hover:text-[#6D28D9] cursor-pointer dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#CBD5E1] dark:hover:text-[#A78BFA]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#EF4444] px-1 text-[9px] font-extrabold text-white">
                    {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2.5 w-80 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-2xl z-50 dark:border-[#2E2A69] dark:bg-[#111827]">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2 dark:border-[#2E2A69]">
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Notifications ({unreadNotifCount} unread)
                    </p>
                    {unreadNotifCount > 0 && onMarkNotificationsRead && (
                      <button
                        type="button"
                        onClick={onMarkNotificationsRead}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                      >
                        <CheckCheck className="h-3 w-3" />
                        Mark read
                      </button>
                    )}
                  </div>
                  <div className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                        You&apos;re all caught up.
                      </p>
                    ) : (
                      notifications.slice(0, 6).map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-xl border p-2.5 text-xs ${
                            n.isRead
                              ? "border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#2E2A69] dark:bg-[#0B0F24]/60"
                              : "border-[#8B5CF6]/40 bg-[#F5F3FF] dark:border-[#8B5CF6]/40 dark:bg-[#1E1B4B]"
                          }`}
                        >
                          <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{n.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                            {n.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onSelectSection("notices");
                    }}
                    className="mt-2.5 w-full rounded-xl bg-[#F1F5F9] py-1.5 text-center text-[11px] font-bold text-[#6D28D9] hover:bg-[#EDE9FE] dark:bg-[#1E1B4B] dark:text-[#A78BFA] dark:hover:bg-[#2E2A69]"
                  >
                    View all notices &amp; calendar
                  </button>
                </div>
              )}
            </div>

            {/* User Profile Pill & Menu */}
            <div ref={userMenuRef} className="relative">
              <button
                id="teacher-user-menu-btn"
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white p-0.5 pr-2 transition hover:border-[#8B5CF6] shadow-2xs cursor-pointer dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:hover:border-[#8B5CF6]"
                aria-expanded={userMenuOpen}
                aria-controls="teacher-user-menu-popover"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-[#6D28D9] to-[#0EA5E9] text-[11px] font-bold text-white">
                  {initials}
                </div>
                <div className="hidden text-left sm:block">
                  <p className="text-[11px] font-bold leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    {displayName}
                  </p>
                  <p className="text-[9.5px] leading-tight text-[#64748B] dark:text-[#94A3B8]">
                    {displaySubtitle}
                  </p>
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
                  id="teacher-user-menu-popover"
                  role="menu"
                  aria-label="Teacher account menu"
                  className="absolute right-0 mt-2.5 w-64 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-2xl z-50 dark:border-[#2E2A69] dark:bg-[#111827]"
                >
                  <div className="border-b border-[#E2E8F0] px-3 py-2.5 dark:border-[#2E2A69]">
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {displayName}
                    </p>
                    <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {user.email || user.phone || displaySubtitle}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-[#1E1B4B] dark:text-[#A78BFA]">
                        {school.name}
                      </span>
                      {teacherCode && (
                        <span className="rounded-full border border-[#E2E8F0] px-2 py-0.5 font-mono text-[10px] font-bold text-[#475569] dark:border-[#2E2A69] dark:text-[#CBD5E1]">
                          {teacherCode}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-0.5 py-1">
                    {isLeadership && (
                      <Link
                        href={`/${school.slug}` as Route}
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#F5F3FF] dark:text-[#A78BFA] dark:hover:bg-[#1E1B4B]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Back to School Admin</span>
                      </Link>
                    )}

                    {onOpenVerification && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onOpenVerification();
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left text-xs font-medium text-[#475569] hover:bg-[#F5F3FF] hover:text-[#6D28D9] dark:text-[#E2E8F0] dark:hover:bg-[#1E1B4B]"
                      >
                        <span className="flex items-center gap-2.5">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Contact Verification</span>
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
                            requiresVerification
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          }`}
                        >
                          {requiresVerification ? "Pending" : "Verified"}
                        </span>
                      </button>
                    )}

                    <Link
                      href="/forgot-password"
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F5F3FF] hover:text-[#6D28D9] dark:text-[#E2E8F0] dark:hover:bg-[#1E1B4B]"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reset Password</span>
                    </Link>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setSupportFeedback(null);
                        setSupportModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-xs font-medium text-[#475569] hover:bg-[#F5F3FF] hover:text-[#6D28D9] dark:text-[#E2E8F0] dark:hover:bg-[#1E1B4B]"
                    >
                      <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Contact School Support</span>
                    </button>

                    <div className="my-1 border-t border-[#E2E8F0] dark:border-[#2E2A69]" />

                    <button
                      type="button"
                      role="menuitem"
                      disabled={signingOut}
                      onClick={() => void handleSignOut()}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Body Grid: Fixed Sidebar + Main Content */}
      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <aside
          id="teacher-sidebar"
          aria-label="Teacher Workspace Sidebar"
          className={`fixed top-14 bottom-0 left-0 z-30 flex flex-col border-r border-[#E2E8F0] bg-white/95 backdrop-blur-md transition-all duration-300 dark:border-[#2E2A69] dark:bg-[#111827]/95 ${
            mobileSidebarOpen ? "translate-x-0 w-[240px]" : "-translate-x-full lg:translate-x-0"
          } ${desktopSidebarOpen ? "lg:w-[240px]" : "lg:w-[68px]"}`}
        >
          <div className="flex flex-1 flex-col justify-between overflow-y-auto px-2.5 py-3">
            <div className="space-y-1">
              {/* Brand & Active School Card */}
              {!isMiniRail ? (
                <div className="mb-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#2E2A69] dark:bg-[#1E1B4B]/70">
                  <BrandLogo imgClassName="h-6 w-auto" asLink={false} />
                  <p className="mt-2 truncate text-[11.5px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {school.name}
                  </p>
                  <p className="truncate text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Teacher Portal{school.uniqueId ? ` · ${school.uniqueId}` : ""}
                  </p>
                </div>
              ) : (
                <div
                  title={`${school.name} · Teacher Portal`}
                  className="hidden lg:flex mx-auto mb-2 h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F5F3FF] text-[#6D28D9] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#A78BFA]"
                >
                  <GraduationCap className="h-4 w-4" aria-hidden="true" />
                </div>
              )}

              {/* Navigation Sections */}
              <nav aria-label="Primary teacher navigation" className="space-y-0.5">
                {navGroups.map((group, idx) => (
                  <div key={group.label}>
                    {idx > 0 && renderSectionLabel(group.label)}
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = activeSection === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            title={isMiniRail ? item.label : undefined}
                            aria-current={active ? "page" : undefined}
                            onClick={() => {
                              onSelectSection(item.id);
                              setMobileSidebarOpen(false);
                            }}
                            className={`flex w-full items-center rounded-[10px] text-[11.5px] font-semibold transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                              isMiniRail
                                ? "lg:mx-auto lg:h-9 lg:w-9 lg:justify-center lg:px-0 gap-2.5 px-2.5 py-2"
                                : "justify-between gap-2 px-2.5 py-2"
                            } ${active ? ACTIVE_PILL_CLS : IDLE_PILL_CLS}`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className={`truncate ${isMiniRail ? "lg:hidden" : ""}`}>
                                {item.label}
                              </span>
                            </span>
                            {!isMiniRail && item.badge > 0 && (
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold ${
                                  active
                                    ? "bg-white/25 text-white"
                                    : "bg-[#EDE9FE] text-[#6D28D9] dark:bg-[#2E2A69] dark:text-[#A78BFA]"
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                {externalModuleLinks.length > 0 && (
                  <>
                    {renderSectionLabel("School Modules")}
                    <div className="space-y-0.5">
                      {externalModuleLinks.map((mod) => {
                        const Icon = mod.icon;
                        return (
                          <Link
                            key={mod.href}
                            href={mod.href as Route}
                            title={isMiniRail ? mod.label : undefined}
                            onClick={() => setMobileSidebarOpen(false)}
                            className={`flex items-center rounded-[10px] text-[11.5px] font-semibold transition ${
                              isMiniRail
                                ? "lg:mx-auto lg:h-9 lg:w-9 lg:justify-center lg:px-0 gap-2.5 px-2.5 py-2"
                                : "gap-2.5 px-2.5 py-2"
                            } ${IDLE_PILL_CLS}`}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className={`truncate ${isMiniRail ? "lg:hidden" : ""}`}>
                              {mod.label}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </>
                )}
              </nav>
            </div>

            {/* Bottom Workspace Status Card (Matches SchoolWorkspaceShell) */}
            {!isMiniRail ? (
              <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#2E2A69] dark:bg-[#1E1B4B]/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {planName} Plan
                  </span>
                  {school.affiliationBoard && (
                    <span className="rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[9.5px] font-bold text-[#6D28D9] dark:bg-[#2E2A69] dark:text-[#A78BFA]">
                      {school.affiliationBoard}
                    </span>
                  )}
                </div>
                <p className="mt-1 truncate text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  {school.code ? `Code: ${school.code}` : school.slug}
                  {school.uniqueId ? ` · ${school.uniqueId}` : ""}
                </p>

                {isLeadership ? (
                  <Link
                    href={`/${school.slug}` as Route}
                    className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs transition hover:opacity-95"
                  >
                    <ArrowLeft className="h-3 w-3" />
                    <span>School Admin Panel</span>
                  </Link>
                ) : onOpenVerification ? (
                  <button
                    type="button"
                    onClick={onOpenVerification}
                    className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold shadow-xs transition ${
                      requiresVerification
                        ? "bg-gradient-to-r from-[#F59E0B] to-[#D97706] text-white"
                        : "border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#8B5CF6] dark:border-[#2E2A69] dark:bg-[#111827] dark:text-[#F8FAFC]"
                    }`}
                  >
                    {requiresVerification ? (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                    )}
                    <span>{requiresVerification ? "Verify Contacts" : "Account Verified"}</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <div
                className="hidden lg:flex mt-3 flex-col items-center gap-1.5"
                title={`${school.name} (${planName})`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[9px] font-extrabold text-[#6D28D9] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#A78BFA]">
                  {(school.affiliationBoard || "EDU").slice(0, 4)}
                </span>
              </div>
            )}
          </div>
        </aside>

        {/* Mobile Drawer Backdrop */}
        {mobileSidebarOpen && (
          <div
            className="fixed inset-0 top-14 z-20 bg-black/35 backdrop-blur-xs lg:hidden dark:bg-black/60"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}

        {/* Main Workspace Canvas */}
        <div
          className={`flex-1 min-w-0 transition-[padding] duration-300 ease-in-out ${
            desktopSidebarOpen ? "lg:pl-[240px]" : "lg:pl-[68px]"
          }`}
        >
          <main className="min-w-0 overflow-x-hidden p-3 sm:p-4 lg:p-5 space-y-4 max-w-[1440px] mx-auto w-full">
            {children}
          </main>
        </div>
      </div>

      {/* Global Teacher Search Modal (Ctrl + K) */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search teacher workspace"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 backdrop-blur-xs p-4 pt-12 dark:bg-black/65"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#2E2A69] dark:bg-[#111827]">
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3 dark:border-[#2E2A69]">
              <Search className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA] shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Jump to Daily Classes, Mock Exams, Question Papers, or Students..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-xs sm:text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="rounded border border-[#E2E8F0] px-1.5 py-0.5 text-[10px] font-bold text-[#64748B] dark:border-[#2E2A69] dark:text-[#94A3B8]"
              >
                ESC
              </button>
            </div>

            <div className="mt-3 max-h-80 space-y-3 overflow-y-auto text-xs">
              <div>
                <p className="px-2 py-1 text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  Teacher Workspace Sections
                </p>
                {filteredNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectSection(item.id);
                        setSearchOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left hover:bg-[#F5F3FF] dark:hover:bg-[#1E1B4B]"
                    >
                      <span className="flex items-center gap-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        <Icon className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
                        <span>{item.label}</span>
                      </span>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {item.hint}
                      </span>
                    </button>
                  );
                })}
              </div>

              {filteredStudents.length > 0 && (
                <div>
                  <p className="px-2 py-1 text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                    Assigned Students ({filteredStudents.length})
                  </p>
                  {filteredStudents.map((st) => (
                    <button
                      key={st.studentId}
                      type="button"
                      onClick={() => {
                        onSelectStudentFromSearch?.(st.studentName);
                        onSelectSection("classes");
                        setSearchOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left hover:bg-[#F5F3FF] dark:hover:bg-[#1E1B4B]"
                    >
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {st.studentName}
                      </span>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {st.className} - {st.sectionName} · {st.admissionNumber}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* In-Portal Support Modal */}
      {supportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="teacher-support-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 dark:bg-black/65"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#2E2A69] dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#2E2A69]">
              <div>
                <h3
                  id="teacher-support-modal-title"
                  className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Contact School Support
                </h3>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Submitting as {displayName} · {school.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSupportModalOpen(false)}
                aria-label="Close support dialog"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E1B4B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSupportSubmit} className="mt-4 space-y-3">
              {supportFeedback && (
                <div
                  className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-semibold ${
                    supportFeedback.ok
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                  }`}
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{supportFeedback.text}</span>
                </div>
              )}
              <div>
                <label
                  htmlFor="teacher-support-subject"
                  className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Subject
                </label>
                <input
                  id="teacher-support-subject"
                  type="text"
                  required
                  value={supportSubject}
                  onChange={(e) => setSupportSubject(e.target.value)}
                  placeholder="e.g., Timetable or class allocation update"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#F8FAFC]"
                />
              </div>
              <div>
                <label
                  htmlFor="teacher-support-message"
                  className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Message
                </label>
                <textarea
                  id="teacher-support-message"
                  rows={3}
                  required
                  value={supportMessage}
                  onChange={(e) => setSupportMessage(e.target.value)}
                  placeholder="Describe your request..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#8B5CF6] focus:outline-none dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSupportModalOpen(false)}
                  className="rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-xs font-bold text-[#475569] dark:border-[#2E2A69] dark:text-[#CBD5E1]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={supportSending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{supportSending ? "Sending..." : "Send Request"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
