import type { LucideIcon } from "lucide-react";
import {
  Award,
  BarChart3,
  BookMarked,
  BookOpen,
  Building2,
  Clock,
  CreditCard,
  FileCheck2,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  Megaphone,
  Settings,
  Sparkles,
  UserPlus,
  Users,
  Bus,
} from "lucide-react";
import type { AcademicNavSection } from "@/modules/academics/types";
import type { AdmissionsTab } from "@/modules/school/admissions/types";
import type { StudentNavSection } from "@/modules/students/types";

export type SchoolShellNavKey =
  | "dashboard"
  | "admissions"
  | "academics"
  | "teachers"
  | "students"
  | "parents"
  | "attendance"
  | "exams"
  | "fees"
  | "communications"
  | "resources"
  | "leaderboard"
  | "documents"
  | "library"
  | "transport"
  | "reports"
  | "settings"
  | "staff"
  | "profile"
  | "help";

export type SchoolShellSubNavKey =
  | "staff-directory"
  | "add-teacher"
  | "staff-assignments"
  | "staff-timetable"
  | "staff-departments"
  | "staff-designations"
  | "staff-accounts"
  | "teachers"
  | "staff-attendance"
  | "staff-leaves"
  | "staff-payroll"
  | "staff-organization"
  | "staff-growth"
  | "staff-profile";

export type AccordionGroupId = "admissions" | "academics" | "students" | "attendance" | "exams" | "fees" | "staff" | "resources" | "library" | "transport" | "communications" | "settings";

export interface AdmissionsSubItemConfig {
  label: string;
  tab: AdmissionsTab;
}

export const ADMISSIONS_SUB_ITEMS: readonly AdmissionsSubItemConfig[] = [
  { label: "Admission Enquiries", tab: "enquiries" },
  { label: "New Admission", tab: "new-admission" },
  { label: "Student Archive & History", tab: "archive" },
  { label: "Admission Settings", tab: "settings" },
];

export interface AcademicsSubItemConfig {
  label: string;
  section: AcademicNavSection;
  subPath: string;
}

export const ACADEMICS_SUB_ITEMS: readonly AcademicsSubItemConfig[] = [
  { label: "Academic Year & Terms", section: "years", subPath: "academics/years" },
  { label: "Classes & Sections", section: "classes", subPath: "academics/classes" },
  { label: "Subjects & Groups", section: "subjects", subPath: "academics/subjects" },
  { label: "Teacher Assignments", section: "assignments", subPath: "academics/assignments" },
  { label: "Timetable", section: "timetable", subPath: "academics/timetable" },
  { label: "Academic Calendar", section: "calendar", subPath: "academics/calendar" },
  { label: "School Events", section: "events", subPath: "academics/events" },
];

export const STUDENTS_SUB_ITEMS: ReadonlyArray<{
  label: string;
  navKey: "students" | "parents";
  section?: StudentNavSection;
  subPath: string;
  requiresPromote?: boolean;
  requiresTransfer?: boolean;
}> = [
  { label: "Student Directory", navKey: "students", section: "list", subPath: "students/list" },
  { label: "Student Promotions", navKey: "students", section: "promotion", subPath: "students/promotion", requiresPromote: true },
  { label: "All Parents", navKey: "parents", subPath: "parents" },
];

export const ACADEMICS_PEOPLE_ITEMS: ReadonlyArray<{
  navKey: "students" | "parents";
  label: string;
  subPath: string;
  icon: LucideIcon;
}> = [
  { navKey: "students", label: "Students", subPath: "students", icon: Users },
  { navKey: "parents", label: "Parents", subPath: "parents", icon: Users },
];

export const ATTENDANCE_SUB_ITEMS = [
  { label: "Attendance Dashboard", subPath: "attendance/dashboard" },
  { label: "Daily Attendance", subPath: "attendance" },
  { label: "Attendance Register", subPath: "attendance/sessions" },
  { label: "Correction Requests", subPath: "attendance/corrections" },
  { label: "Student Leaves", subPath: "attendance/leaves" },
  { label: "Monthly Reports", subPath: "attendance/reports" },
  { label: "Attendance Calendar", subPath: "attendance/calendar" },
  { label: "Attendance Settings", subPath: "attendance/settings" },
] as const;

export const EXAMS_SUB_ITEMS = [
  { label: "Overview", subPath: "exams" },
  { label: "Exams", subPath: "exams?tab=manage" },
  { label: "Timetable", subPath: "exams?tab=timetable" },
  { label: "Marks Entry", subPath: "exams?tab=marks" },
  { label: "Results & Publish", subPath: "exams?tab=results" },
  { label: "Report Cards", subPath: "exams?tab=report-cards" },
  { label: "Result Themes (12)", subPath: "exams?tab=themes" },
  { label: "Grading Scale", subPath: "exams?tab=grading" },
  { label: "Result History", subPath: "exams?tab=history" },
  { label: "Settings", subPath: "exams?tab=settings" },
] as const;

export const FEES_SUB_ITEMS = [
  { label: "Fees Dashboard", subPath: "fees" },
  { label: "Fee Heads", subPath: "fees?tab=heads" },
  { label: "Fee Categories", subPath: "fees?tab=categories" },
  { label: "Fee Structure", subPath: "fees?tab=structures" },
  { label: "Fee Assignment", subPath: "fees?tab=assignment" },
  { label: "Fee Collection", subPath: "fees?tab=collect" },
  { label: "Fee Receipts", subPath: "fees?tab=receipts" },
  { label: "Due & Outstanding", subPath: "fees?tab=dues" },
  { label: "Fee Concessions", subPath: "fees?tab=concessions" },
  { label: "Student Fee Ledger", subPath: "fees?tab=ledgers" },
  { label: "Activity Fee", subPath: "fees?tab=activity" },
  { label: "Fee Reports", subPath: "fees?tab=reports" },
  { label: "Settings", subPath: "fees?tab=settings" },
] as const;

export const STAFF_SUB_ITEMS: ReadonlyArray<{
  label: string;
  key: SchoolShellSubNavKey;
  subPath: string;
  tab?: string;
  badge?: string;
}> = [
  { label: "Directory", key: "staff-directory", subPath: "staff", tab: "overview" },
  { label: "Add New", key: "add-teacher", subPath: "teachers/new" },
  { label: "Class & Subject Allocation", key: "staff-assignments", subPath: "staff?tab=assignments", tab: "assignments" },
  { label: "Timetable", key: "staff-timetable", subPath: "staff?tab=timetable", tab: "timetable" },
  { label: "Staff Accounts", key: "staff-accounts", subPath: "staff?tab=accounts", tab: "accounts" },
];

export const SETTINGS_SUB_ITEMS = [
  { label: "School Profile & Logo", subPath: "settings?tab=profile" },
  { label: "Academic Defaults", subPath: "settings?tab=academic" },
  { label: "Grading Scale", subPath: "settings?tab=grading" },
  { label: "Roles & Users (RBAC)", subPath: "settings?tab=roles" },
  { label: "Security & Audit Log", subPath: "settings?tab=security" },
] as const;

export const RESOURCES_SUB_ITEMS = [
  { label: "All Materials", subPath: "resources" },
  { label: "YouTube Links", subPath: "resources?tab=youtube" },
  { label: "Resource Folders", subPath: "resources?tab=folders" },
  { label: "Upload History", subPath: "resources?tab=history" },
  { label: "Storage & Usage", subPath: "resources?tab=storage" },
] as const;

export const LIBRARY_SUB_ITEMS = [
  { label: "Dashboard", subPath: "library" },
  { label: "Book Catalogue", subPath: "library?tab=catalogue" },
  { label: "Categories", subPath: "library?tab=categories" },
  { label: "Members", subPath: "library?tab=members" },
  { label: "Issue & Return", subPath: "library?tab=issue-return" },
  { label: "Circulation Register", subPath: "library?tab=register" },
] as const;

export const TRANSPORT_SUB_ITEMS = [
  { label: "Transport Dashboard", subPath: "transport" },
  { label: "Vehicles", subPath: "transport?tab=vehicles" },
  { label: "Drivers", subPath: "transport?tab=drivers" },
  { label: "Routes & Stops", subPath: "transport?tab=routes" },
  { label: "Student Transport Allocation", subPath: "transport?tab=allocations" },
  { label: "Trip Management", subPath: "transport?tab=trips" },
  { label: "Live Bus Tracking", subPath: "transport?tab=live-tracking" },
  { label: "Trip History", subPath: "transport?tab=records" },
  { label: "Transport Reports", subPath: "transport?tab=reports" },
] as const;

export const COMMUNICATIONS_SUB_ITEMS = [
  { label: "Notice & Communication", subPath: "communications" },
  { label: "Live Chat & DMs", subPath: "communications?tab=chat" },
  { label: "Video Classes", subPath: "communications?tab=video" },
  { label: "Announcements", subPath: "communications?tab=announcements" },
  { label: "In-app Notifications", subPath: "communications?tab=notifications" },
  { label: "Acknowledgements", subPath: "communications?tab=acknowledgements" },
  { label: "Communication History", subPath: "communications?tab=history" },
] as const;

export interface DirectNavItemConfig {
  navKey: SchoolShellNavKey;
  label: string;
  subPath: string;
  icon: LucideIcon;
  tone?: "violet" | "sky" | "emerald" | "amber";
}

export const SHELL_DIRECT_GROUPS = {
  academicsExtras: [
    { navKey: "leaderboard", label: "Leaderboard", subPath: "leaderboard", icon: Sparkles, tone: "amber" },
  ] satisfies readonly DirectNavItemConfig[],
  operations: [
    { navKey: "documents", label: "Documents & Certs", subPath: "documents", icon: FileCheck2, tone: "sky" },
  ] satisfies readonly DirectNavItemConfig[],
  governance: [
    { navKey: "reports", label: "Reports", subPath: "reports", icon: BarChart3, tone: "sky" },
  ] satisfies readonly DirectNavItemConfig[],
  institutional: [
    { navKey: "profile", label: "School Profile", subPath: "profile", icon: Building2, tone: "violet" },
    { navKey: "help", label: "Help Center", subPath: "help", icon: HelpCircle, tone: "sky" },
  ] satisfies readonly DirectNavItemConfig[],
};

export const ACCORDION_ICONS: Record<AccordionGroupId | "dashboard", LucideIcon> = {
  dashboard: LayoutDashboard,
  admissions: UserPlus,
  academics: GraduationCap,
  students: Users,
  attendance: Clock,
  exams: Award,
  fees: CreditCard,
  staff: Users,
  resources: BookOpen,
  library: BookMarked,
  transport: Bus,
  communications: Megaphone,
  settings: Settings,
};

export const PORTAL_LINKS = [
  { label: "Teacher Portal", subPath: "teacher", key: "portalTeacher" as const },
  { label: "Parent Portal", subPath: "parent", key: "portalParent" as const },
  { label: "Student Portal", subPath: "student", key: "portalStudent" as const },
] as const;
