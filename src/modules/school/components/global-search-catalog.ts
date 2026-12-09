import {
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
} from "./school-shell-nav-config";

export interface GlobalSearchNavItem {
  id: string;
  title: string;
  module: string;
  subPath: string;
  keywords: string;
  featured?: boolean;
}

const EXTRA_KEYWORDS: Record<string, string> = {
  admissions: "admission form enquiry new student archive id card",
  academics: "academic year term class section subject teacher allocation timetable calendar event",
  students: "student directory profile photo edit promotion transfer parents guardians",
  attendance: "daily attendance register correction monthly report calendar",
  exams: "exam timetable marks entry grading scale report card admit card hall ticket publish result",
  fees: "fee head category structure assignment collection receipt due outstanding concession ledger",
  staff: "teacher employee directory add teacher payroll leave attendance allocation",
  resources: "study material notes youtube video folder upload storage",
  library: "book catalogue issue return circulation member",
  transport: "bus vehicle route stop student allocation live tracking",
  communications: "notice announcement chat dm video class notification",
  settings: "school profile logo academic defaults grading scale rbac roles permissions audit security",
};

export function buildGlobalSearchNavCatalog(): GlobalSearchNavItem[] {
  const items: GlobalSearchNavItem[] = [
    {
      id: "nav-dashboard",
      title: "School Dashboard",
      module: "Overview",
      subPath: "",
      keywords: "home overview summary kpi analytics notices quick actions",
      featured: true,
    },
    ...ADMISSIONS_SUB_ITEMS.map((item) => ({
      id: `nav-admissions-${item.tab}`,
      title: item.label,
      module: "Admissions",
      subPath: item.tab === "overview" ? "admissions" : `admissions?tab=${item.tab}`,
      keywords: `${item.label} ${EXTRA_KEYWORDS.admissions}`,
      featured: item.tab === "new-admission" || item.tab === "id-cards",
    })),
    ...ACADEMICS_SUB_ITEMS.map((item) => ({
      id: `nav-academics-${item.section}`,
      title: item.label,
      module: "Academics",
      subPath: item.subPath,
      keywords: `${item.label} ${EXTRA_KEYWORDS.academics}`,
      featured: item.section === "classes" || item.section === "timetable",
    })),
    ...STUDENTS_SUB_ITEMS.map((item) => ({
      id: `nav-students-${item.subPath}`,
      title: item.label,
      module: "Students & Parents",
      subPath: item.subPath,
      keywords: `${item.label} ${EXTRA_KEYWORDS.students}`,
      featured: item.subPath === "students/list",
    })),
    ...ATTENDANCE_SUB_ITEMS.map((item) => ({
      id: `nav-attendance-${item.subPath}`,
      title: item.label,
      module: "Attendance",
      subPath: item.subPath,
      keywords: `${item.label} ${EXTRA_KEYWORDS.attendance}`,
      featured: item.subPath === "attendance",
    })),
    ...EXAMS_SUB_ITEMS.map((item) => ({
      id: `nav-exams-${item.subPath}`,
      title: item.label,
      module: "Examinations",
      subPath: item.subPath,
      keywords: `${item.label} ${EXTRA_KEYWORDS.exams}`,
      featured: item.subPath === "exams" || item.subPath === "exams?tab=marks",
    })),
    ...FEES_SUB_ITEMS.map((item) => ({
      id: `nav-fees-${item.subPath}`,
      title: item.label,
      module: "Fees & Finance",
      subPath: item.subPath,
      keywords: `${item.label} ${EXTRA_KEYWORDS.fees}`,
      featured: item.subPath === "fees?tab=collect",
    })),
    ...STAFF_SUB_ITEMS.map((item) => ({
      id: `nav-staff-${item.key}`,
      title: item.label,
      module: "Staff & HR",
      subPath: item.subPath,
      keywords: `${item.label} ${EXTRA_KEYWORDS.staff}`,
      featured: item.key === "staff-directory",
    })),
    ...RESOURCES_SUB_ITEMS.map((item) => ({
      id: `nav-resources-${item.subPath}`,
      title: item.label,
      module: "Resources",
      subPath: item.subPath,
      keywords: `${item.label} ${EXTRA_KEYWORDS.resources}`,
    })),
    ...LIBRARY_SUB_ITEMS.map((item) => ({
      id: `nav-library-${item.subPath}`,
      title: item.label,
      module: "Library",
      subPath: item.subPath,
      keywords: `${item.label} ${EXTRA_KEYWORDS.library}`,
    })),
    ...TRANSPORT_SUB_ITEMS.map((item) => ({
      id: `nav-transport-${item.subPath}`,
      title: item.label,
      module: "Transport",
      subPath: item.subPath,
      keywords: `${item.label} ${EXTRA_KEYWORDS.transport}`,
    })),
    ...COMMUNICATIONS_SUB_ITEMS.map((item) => ({
      id: `nav-comms-${item.subPath}`,
      title: item.label,
      module: "Communications",
      subPath: item.subPath,
      keywords: `${item.label} ${EXTRA_KEYWORDS.communications}`,
    })),
    ...SETTINGS_SUB_ITEMS.map((item) => ({
      id: `nav-settings-${item.subPath}`,
      title: item.label,
      module: "Settings",
      subPath: item.subPath,
      keywords: `${item.label} ${EXTRA_KEYWORDS.settings}`,
      featured: item.subPath === "settings?tab=profile",
    })),
    ...SHELL_DIRECT_GROUPS.academicsExtras.map((item) => ({
      id: `nav-direct-${item.navKey}`,
      title: item.label,
      module: "Academics",
      subPath: item.subPath,
      keywords: `${item.label} rank points toppers`,
    })),
    ...SHELL_DIRECT_GROUPS.operations.map((item) => ({
      id: `nav-direct-${item.navKey}`,
      title: item.label,
      module: "Operations",
      subPath: item.subPath,
      keywords: `${item.label} bonafide transfer certificate tc`,
    })),
    ...SHELL_DIRECT_GROUPS.governance.map((item) => ({
      id: `nav-direct-${item.navKey}`,
      title: item.label,
      module: "Analytics",
      subPath: item.subPath,
      keywords: `${item.label} analytics export csv pdf`,
    })),
    ...SHELL_DIRECT_GROUPS.institutional.map((item) => ({
      id: `nav-direct-${item.navKey}`,
      title: item.label,
      module: "School",
      subPath: item.subPath,
      keywords: `${item.label} logo support docs`,
    })),
    ...PORTAL_LINKS.map((item) => ({
      id: `nav-portal-${item.key}`,
      title: item.label,
      module: "Portals",
      subPath: item.subPath,
      keywords: `${item.label} switch portal view`,
    })),
  ];

  return items;
}
