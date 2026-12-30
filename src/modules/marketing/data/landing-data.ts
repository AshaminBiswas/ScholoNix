export type LandingRoleId = "admin" | "teacher" | "parent" | "driver";

export type CorporateRoleTabId =
  | "owners"
  | "principals"
  | "teachers"
  | "admins"
  | "parents"
  | "students";

export type ProductTourModuleId =
  | "dashboard"
  | "admissions"
  | "attendance"
  | "fees"
  | "materials"
  | "communication";

export interface TrustBoardItem {
  label: string;
  sublabel: string;
}

export interface PlatformCapabilityStat {
  value: string;
  label: string;
  detail: string;
}

export interface ComparisonPoint {
  oldWay: string;
  scholoNixWay: string;
}

export interface RoleShowcaseItem {
  id: LandingRoleId;
  tabLabel: string;
  eyebrow: string;
  headline: string;
  description: string;
  benefits: string[];
  ctaLabel: string;
  ctaHref: "/register?step=1" | "/contact?intent=demo" | "/features";
  mockupTitle: string;
  mockupBadge: string;
  mockupMetrics: Array<{ label: string; value: string; tone: "violet" | "sky" | "emerald" | "amber" }>;
  mockupHighlights: Array<{ title: string; meta: string; status: string }>;
}

export interface CorporateRoleSolution {
  id: CorporateRoleTabId;
  tabLabel: string;
  badge: string;
  heading: string;
  description: string;
  bullets: string[];
  overlayTitle: string;
  overlaySub: string;
  metricCards: Array<{ label: string; value: string; accent: "purple" | "blue" | "emerald" | "cyan" }>;
  activityRows: Array<{ title: string; meta: string; tag: string }>;
}

export interface ProductTourModule {
  id: ProductTourModuleId;
  label: string;
  shortDesc: string;
  title: string;
  subtitle: string;
  metric: string;
  metricDesc: string;
  benefits: string[];
  rows: Array<{ label: string; value: string; badge: string; tone: "success" | "info" | "warning" | "purple" }>;
}

export interface BentoModuleItem {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  tags: string[];
  span: "wide" | "standard";
  accent: "violet" | "sky" | "emerald" | "amber" | "indigo" | "teal";
  variant: "report-cards" | "calling-chat" | "fees" | "admissions" | "academics" | "transport";
}

export interface SecurityPillarItem {
  id: string;
  title: string;
  description: string;
  badge: string;
}

export interface OnboardingStepItem {
  step: string;
  timeline: string;
  title: string;
  description: string;
}

export interface LandingFaqItem {
  id: string;
  question: string;
  answer: string;
}

export const BOARD_READINESS: TrustBoardItem[] = [
  { label: "CBSE", sublabel: "Scholastic & Co-Scholastic" },
  { label: "ICSE / ISC", sublabel: "Term & Subject Grading" },
  { label: "IB & Cambridge", sublabel: "Rubrics & Multi-Term" },
  { label: "State Boards", sublabel: "Custom Grade Schemes" },
];

export const PLATFORM_CAPABILITIES: PlatformCapabilityStat[] = [
  {
    value: "4",
    label: "Dedicated Portals",
    detail: "Admin, Teacher, Parent/Student & Company Control",
  },
  {
    value: "12",
    label: "Report Card Themes",
    detail: "Customizable studio, scheduled publish & bulk class PDF",
  },
  {
    value: "4",
    label: "Mobile App Languages",
    detail: "English, Hindi, Bengali & Arabic (RTL)",
  },
  {
    value: "100 MB",
    label: "Secure File Uploads",
    detail: "Private Cloudflare R2 with magic-byte validation",
  },
];

export const OLD_VS_NEW_POINTS: ComparisonPoint[] = [
  {
    oldWay: "Manual spreadsheets for marks and days spent formatting report cards",
    scholoNixWay:
      "Marks entry triggers background PDF generation across 12 customizable themes with one-click bulk class export",
  },
  {
    oldWay: "Delayed paper receipts and error-prone fee reconciliation",
    scholoNixWay:
      "Transactional fee ledger with exact arithmetic and instant CDN-delivered PDF receipts",
  },
  {
    oldWay: "Unmoderated chat groups exposing staff numbers with zero audit trail",
    scholoNixWay:
      "Built-in P2P & teacher-only group calling with Bluetooth audio and encrypted 100 MB chat",
  },
  {
    oldWay: "English-only portals that confuse non-English speaking families",
    scholoNixWay:
      "Native Campus and Teacher/Driver mobile apps in English, Hindi, Bengali & Arabic (RTL)",
  },
  {
    oldWay: "Shared database tables risking cross-school data exposure",
    scholoNixWay:
      "Strict tenant isolation enforced via PostgreSQL Row-Level Security (RLS) and signed R2 URLs",
  },
];

export const PRODUCT_TOUR_MODULES: ProductTourModule[] = [
  {
    id: "dashboard",
    label: "School Dashboard",
    shortDesc: "Real-time overview of students, staff, attendance, and fee collection.",
    title: "School Dashboard Overview",
    subtitle: "Unified visibility across all campus departments",
    metric: "1,248",
    metricDesc: "Active students across 32 sections (Demo)",
    benefits: [
      "Live student, staff, and attendance summary",
      "Instant fee collection & pending dues snapshot",
      "Zero spreadsheet reconciliation required",
    ],
    rows: [
      { label: "Today's Attendance", value: "96.4%", badge: "Live", tone: "success" },
      { label: "Pending Admissions", value: "37", badge: "12 Review", tone: "info" },
      { label: "Monthly Collection", value: "₹4,85,000", badge: "Demo", tone: "purple" },
    ],
  },
  {
    id: "admissions",
    label: "Admissions",
    shortDesc: "Structured enquiry-to-enrollment pipeline with status tracking.",
    title: "Admissions Pipeline",
    subtitle: "Track enquiries, applications, and student onboarding",
    metric: "37",
    metricDesc: "Active applications in review (Demo)",
    benefits: [
      "Structured enquiry-to-enrollment stages",
      "Document verification status tracking",
      "One-click student profile creation",
    ],
    rows: [
      { label: "Ananya Verma · Class 6", value: "Science", badge: "Approved", tone: "success" },
      { label: "Rohan Kulkarni · Class 9", value: "CBSE", badge: "Review", tone: "info" },
      { label: "Meera Nair · Class 4", value: "Primary", badge: "Docs Pending", tone: "warning" },
    ],
  },
  {
    id: "attendance",
    label: "Attendance",
    shortDesc: "Fast daily roll call and class-wise attendance analytics.",
    title: "Daily Attendance Management",
    subtitle: "Class-wise roll call and participation insights",
    metric: "96.4%",
    metricDesc: "Illustrative daily campus attendance",
    benefits: [
      "Fast class-wise daily marking",
      "Student and staff attendance history",
      "Identify irregular attendance early",
    ],
    rows: [
      { label: "Class 10-A", value: "39 / 40", badge: "08:30 AM", tone: "success" },
      { label: "Class 8-B", value: "36 / 38", badge: "08:35 AM", tone: "success" },
      { label: "Class 5-C", value: "34 / 35", badge: "08:40 AM", tone: "info" },
    ],
  },
  {
    id: "fees",
    label: "Fees & Payments",
    shortDesc: "Automated fee schedules, dues tracking, and digital receipts.",
    title: "Fees & Payments Ledger",
    subtitle: "Online fee collection, pending dues, and receipts",
    metric: "₹4,85,000",
    metricDesc: "Illustrative monthly collection",
    benefits: [
      "Flexible term and class fee structures",
      "Pending dues tracking per student",
      "Instant downloadable PDF payment receipts",
    ],
    rows: [
      { label: "Term 2 Tuition · Class 8-A", value: "₹18,500", badge: "Paid", tone: "success" },
      { label: "Transport Fee · Class 5-B", value: "₹6,200", badge: "Paid", tone: "success" },
      { label: "Annual Lab Fee · Class 11-A", value: "₹4,500", badge: "Due", tone: "warning" },
    ],
  },
  {
    id: "materials",
    label: "Study Materials",
    shortDesc: "Class-wise PDFs, worksheets, and YouTube learning resources.",
    title: "Study Materials & Video Resources",
    subtitle: "Organize notes, worksheets, and curated lessons",
    metric: "140+",
    metricDesc: "Organized subject resources (Demo)",
    benefits: [
      "Upload PDFs, worksheets & presentations",
      "Embed curated YouTube learning videos",
      "Filter cleanly by class and subject",
    ],
    rows: [
      { label: "Quadratic Equations.pdf", value: "Class 10 Math", badge: "PDF", tone: "purple" },
      { label: "Photosynthesis Lab Video", value: "Class 8 Bio", badge: "Video", tone: "info" },
      { label: "Grammar Practice Set", value: "Class 6 Eng", badge: "Worksheet", tone: "success" },
    ],
  },
  {
    id: "communication",
    label: "Communication",
    shortDesc: "School notices with parent delivery and read acknowledgements.",
    title: "School Communication & Calling",
    subtitle: "Broadcast announcements, 100 MB chat, and calling",
    metric: "92%",
    metricDesc: "Parent notice acknowledgement rate (Demo)",
    benefits: [
      "Send school-wide or class-specific notices",
      "Track parent read acknowledgements",
      "Built-in P2P & teacher-only group calls",
    ],
    rows: [
      { label: "PTM Schedule Notice", value: "1,148 / 1,248", badge: "92% Read", tone: "info" },
      { label: "Grade 8 Physics Call", value: "Teacher Host", badge: "Active", tone: "success" },
      { label: "Circular #SN-204.pdf", value: "All Parents", badge: "Sent", tone: "purple" },
    ],
  },
];

export const CORPORATE_ROLE_SOLUTIONS: CorporateRoleSolution[] = [
  {
    id: "owners",
    tabLabel: "School Owners",
    badge: "For School Owners",
    heading: "Complete Financial & Operational Visibility",
    description:
      "Monitor school-wide fee collections, admissions growth, and operational reports from anywhere without waiting for manual spreadsheets.",
    bullets: [
      "School performance overview",
      "Financial visibility",
      "Operational reporting",
      "Management insights",
    ],
    overlayTitle: "Executive Campus View",
    overlaySub: "Real-time academic & fee insights",
    metricCards: [
      { label: "Active Students", value: "1,248", accent: "purple" },
      { label: "Fee Collected", value: "₹4.85L", accent: "emerald" },
      { label: "Attendance", value: "96.4%", accent: "blue" },
      { label: "New Enquiries", value: "37", accent: "cyan" },
    ],
    activityRows: [
      { title: "Monthly Collection Report", meta: "Term 2 Fee Ledger · Ready", tag: "Verified" },
      { title: "Admissions Conversion", meta: "37 active applications", tag: "Live" },
    ],
  },
  {
    id: "principals",
    tabLabel: "Principals",
    badge: "For Principals",
    heading: "Lead Academics & Campus Operations Effortlessly",
    description:
      "Track daily attendance, monitor academic progress, coordinate staff, and oversee parent communication from one dashboard.",
    bullets: [
      "Academic monitoring",
      "Attendance overview",
      "Staff coordination",
      "School communication",
    ],
    overlayTitle: "Principal Command Center",
    overlaySub: "Daily attendance & staff oversight",
    metricCards: [
      { label: "Classes Marked", value: "31 / 32", accent: "emerald" },
      { label: "Staff Present", value: "82 / 86", accent: "blue" },
      { label: "Report Themes", value: "12", accent: "purple" },
      { label: "Pending Notices", value: "2", accent: "cyan" },
    ],
    activityRows: [
      { title: "Term 2 Marks Verification", meta: "Grades 6–10 · In Progress", tag: "Review" },
      { title: "PTM Announcement", meta: "Sent to Classes 1–12", tag: "92% Read" },
    ],
  },
  {
    id: "teachers",
    tabLabel: "Teachers",
    badge: "For Teachers",
    heading: "Spend More Time Teaching, Less on Paperwork",
    description:
      "Mark class attendance in seconds, upload PDFs and YouTube study resources, enter marks, and host class group calls.",
    bullets: [
      "Attendance marking",
      "Study material sharing",
      "Academic records",
      "Classroom communication",
    ],
    overlayTitle: "Teacher Workspace",
    overlaySub: "Roll call, marks & class calls in one hub",
    metricCards: [
      { label: "Today's Periods", value: "6", accent: "blue" },
      { label: "Roll Call", value: "39 / 40", accent: "emerald" },
      { label: "Materials Shared", value: "24", accent: "purple" },
      { label: "Unread Chats", value: "3", accent: "cyan" },
    ],
    activityRows: [
      { title: "Class 10-A Attendance", meta: "Marked at 08:30 AM", tag: "Done" },
      { title: "Physics Ch-4 Worksheet.pdf", meta: "Shared with 40 students", tag: "Live" },
    ],
  },
  {
    id: "admins",
    tabLabel: "Administrators",
    badge: "For Administrators",
    heading: "Streamline Admissions, Records & Fee Desks",
    description:
      "Manage student admissions, maintain clean student records, collect fees with automatic PDF receipts, and organize school documents.",
    bullets: [
      "Admissions pipeline",
      "Student records",
      "Fee management",
      "Document management",
    ],
    overlayTitle: "Admin Office Hub",
    overlaySub: "Receipts, admissions & records",
    metricCards: [
      { label: "Receipts Today", value: "42", accent: "emerald" },
      { label: "Docs Verified", value: "29", accent: "purple" },
      { label: "Pending Dues", value: "₹5.48L", accent: "blue" },
      { label: "Active Staff", value: "86", accent: "cyan" },
    ],
    activityRows: [
      { title: "Receipt #SN-2041 Generated", meta: "Auto PDF delivered to parent", tag: "Paid" },
      { title: "Class 6 Admission Docs", meta: "Awaiting transfer certificate", tag: "Pending" },
    ],
  },
  {
    id: "parents",
    tabLabel: "Parents",
    badge: "For Parents",
    heading: "Stay Connected to Your Child's School Journey",
    description:
      "Receive timely school notices, check student attendance, download fee receipts and report cards, and message teachers securely.",
    bullets: [
      "Student attendance",
      "Fee-related information",
      "School notices",
      "Academic updates",
    ],
    overlayTitle: "ScholoNix Campus App",
    overlaySub: "English, Hindi, Bengali & Arabic (RTL)",
    metricCards: [
      { label: "Attendance", value: "97.1%", accent: "emerald" },
      { label: "Fee Status", value: "Paid", accent: "blue" },
      { label: "Report Card", value: "Ready", accent: "purple" },
      { label: "School Notices", value: "2 New", accent: "cyan" },
    ],
    activityRows: [
      { title: "Fee Receipt PDF", meta: "Term 2 · Instant download", tag: "Ready" },
      { title: "PTM Schedule Notice", meta: "Tap to acknowledge receipt", tag: "Unread" },
    ],
  },
  {
    id: "students",
    tabLabel: "Students",
    badge: "For Students",
    heading: "All Learning Resources & Schedules in One Place",
    description:
      "Access class-wise study materials, YouTube learning resources, timetables, report cards, and examination updates anytime.",
    bullets: [
      "Study resources",
      "Academic updates",
      "Timetables",
      "Examination information",
    ],
    overlayTitle: "Student Learning Portal",
    overlaySub: "Notes, videos & exam schedules",
    metricCards: [
      { label: "Next Exam", value: "May 14", accent: "purple" },
      { label: "Study Notes", value: "18", accent: "blue" },
      { label: "Attendance", value: "96.8%", accent: "emerald" },
      { label: "Video Lessons", value: "12", accent: "cyan" },
    ],
    activityRows: [
      { title: "Quadratic Equations.pdf", meta: "Class 10 Mathematics", tag: "New" },
      { title: "Term 1 Report Card", meta: "PDF ready in Exams tab", tag: "Published" },
    ],
  },
];

export const ROLE_SHOWCASES: RoleShowcaseItem[] = [
  {
    id: "admin",
    tabLabel: "School Admins",
    eyebrow: "Executive & Operations Console",
    headline: "Full Campus Oversight Without Spreadsheet Chaos",
    description:
      "Track admissions, daily attendance, fee collections, report card publishing, and audit logs from one unified command center.",
    benefits: [
      "Role-based permissions for principals, accountants, teachers, and staff",
      "One-click bulk class report card PDFs across 12 customizable themes",
      "Real-time fee ledger with automated receipt PDFs delivered via CDN",
      "Tamper-resistant audit logs on sensitive financial and student actions",
    ],
    ctaLabel: "Start Free School Trial",
    ctaHref: "/register?step=1",
    mockupTitle: "Principal Command View",
    mockupBadge: "Sample View",
    mockupMetrics: [
      { label: "Attendance", value: "96.4%", tone: "emerald" },
      { label: "Fee Collected", value: "₹4.85L", tone: "violet" },
      { label: "Open Enquiries", value: "37", tone: "sky" },
    ],
    mockupHighlights: [
      { title: "Term 2 Report Cards", meta: "12 themes ready · Scheduled publish", status: "Ready" },
      { title: "Fee Receipt #SN-2041", meta: "Auto-generated PDF · Cached on CDN", status: "Delivered" },
      { title: "Grade 8 Parent Notice", meta: "Encrypted R2 attachment (PDF)", status: "Published" },
    ],
  },
  {
    id: "teacher",
    tabLabel: "Teachers",
    eyebrow: "Classroom & Exams Workspace",
    headline: "Teacher Exams & Class Hub",
    description:
      "Take roll call in seconds, enter marks once to generate report cards automatically, and run teacher-only group voice/video calls.",
    benefits: [
      "Fast marks entry with automatic grade calculation and background PDF rendering",
      "Download full-class report card bundles or print individually",
      "Share PDFs, ZIPs, slides, and voice notes up to 100 MB in class chats",
      "Initiate P2C class group calls with Bluetooth audio support",
    ],
    ctaLabel: "See Teacher Features",
    ctaHref: "/features",
    mockupTitle: "Teacher Exams & Class Hub",
    mockupBadge: "Sample View",
    mockupMetrics: [
      { label: "Classes Today", value: "6", tone: "sky" },
      { label: "Marks Entered", value: "92%", tone: "emerald" },
      { label: "Class Group", value: "Active", tone: "violet" },
    ],
    mockupHighlights: [
      { title: "Class 10-A Science Marks", meta: "Report cards rendering in background", status: "Processing" },
      { title: "Homework Pack.zip", meta: "14.2 MB · Validated R2 storage", status: "Shared" },
      { title: "Parent-Teacher Voice Call", meta: "HD Audio · Bluetooth routed", status: "Completed" },
    ],
  },
  {
    id: "parent",
    tabLabel: "Parents & Students",
    eyebrow: "Multilingual Campus App",
    headline: "ScholoNix Campus App",
    description:
      "Stay informed in English, Hindi, Bengali, or Arabic (RTL) with instant report cards, fee receipt PDFs, live calls, and homework.",
    benefits: [
      "Full multilingual interface: English, Hindi, Bengali & Arabic (RTL)",
      "Download published report cards and verified fee receipts anytime",
      "Join teacher-started class calls or message teachers with voice notes",
      "Track daily attendance alerts, exam dates, and live bus updates",
    ],
    ctaLabel: "Explore Campus App",
    ctaHref: "/features",
    mockupTitle: "ScholoNix Campus App",
    mockupBadge: "EN · HI · BN · AR",
    mockupMetrics: [
      { label: "Attendance", value: "97.1%", tone: "emerald" },
      { label: "Fee Status", value: "Paid", tone: "sky" },
      { label: "Report Card", value: "PDF Ready", tone: "violet" },
    ],
    mockupHighlights: [
      { title: "Term 1 Report Card", meta: "Modern Indigo Theme · Tap to download", status: "Published" },
      { title: "Tuition Fee Receipt", meta: "Verified online payment PDF", status: "Available" },
      { title: "Bus Route #4 Update", meta: "Active trip tracking enabled", status: "Live" },
    ],
  },
  {
    id: "driver",
    tabLabel: "Transport & Staff",
    eyebrow: "Dedicated Driver Safety App",
    headline: "Route Coordination Built for Road Safety",
    description:
      "Dedicated driver mobile experience with active-trip GPS updates, safe audio-only parent calling, and zero distractions.",
    benefits: [
      "Audio-only calling policy enforced automatically for driver safety",
      "Bluetooth hands-free call routing on supported Android devices",
      "Trip-scoped messaging with parents only during active bus routes",
      "Simple English, Hindi, Bengali & Arabic (RTL) mobile interface",
    ],
    ctaLabel: "Book Transport Demo",
    ctaHref: "/contact?intent=demo",
    mockupTitle: "Driver Route Companion",
    mockupBadge: "Safety Mode",
    mockupMetrics: [
      { label: "Route Status", value: "Active", tone: "emerald" },
      { label: "Stops Left", value: "4", tone: "amber" },
      { label: "Call Mode", value: "Audio Only", tone: "sky" },
    ],
    mockupHighlights: [
      { title: "Morning Route #4", meta: "Live location streaming active", status: "On Time" },
      { title: "Stop 6 Parent Call", meta: "Audio call via Bluetooth headset", status: "Allowed" },
      { title: "Trip Chat Window", meta: "Auto-locked after trip ends", status: "Safe" },
    ],
  },
];

export const BENTO_MODULES: BentoModuleItem[] = [
  {
    id: "exams-reports",
    eyebrow: "Examination Studio",
    title: "12-Theme Customizable Report Cards",
    description:
      "Auto-populate school logos, branding, and student records. Marks entry triggers background PDF generation, scheduled publishing, print view, and bulk class downloads.",
    tags: ["12 Themes", "Auto Background PDF", "Bulk Class ZIP", "Scheduled Publish"],
    span: "wide",
    accent: "violet",
    variant: "report-cards",
  },
  {
    id: "comms-calling",
    eyebrow: "Real-Time Comms",
    title: "Encrypted Calling, Voice Notes & 100 MB Files",
    description:
      "Built-in P2P calling, teacher-only group video/audio calls, Bluetooth audio routing, and private R2 storage for PDFs, Office docs, ZIPs, and voice notes.",
    tags: ["P2P & Group Calls", "Bluetooth Audio", "100 MB R2 Vault", "Magic-Byte Scan"],
    span: "wide",
    accent: "sky",
    variant: "calling-chat",
  },
  {
    id: "fees-finance",
    eyebrow: "Fees & Finance",
    title: "Transactional Fee Ledger & Auto Receipt PDFs",
    description:
      "Exact arithmetic, fee plans, concessions, due reminders, and automatic PDF receipts cached for instant download from web and mobile apps.",
    tags: ["Auto Receipt PDF", "Due Tracking", "Audit Logs"],
    span: "standard",
    accent: "emerald",
    variant: "fees",
  },
  {
    id: "admissions",
    eyebrow: "Growth",
    title: "Admissions Pipeline",
    description:
      "Capture enquiries, track follow-ups, verify documents, and convert applicants into enrolled student records without re-typing data.",
    tags: ["Enquiries", "Follow-ups", "One-Click Enroll"],
    span: "standard",
    accent: "indigo",
    variant: "admissions",
  },
  {
    id: "academics-attendance",
    eyebrow: "Daily Operations",
    title: "Academics, Attendance & Timetables",
    description:
      "Manage academic years, classes, sections, conflict-aware timetables, student/staff attendance, and parent absence notifications.",
    tags: ["Attendance", "Timetable", "Curriculum"],
    span: "standard",
    accent: "amber",
    variant: "academics",
  },
  {
    id: "transport-ops",
    eyebrow: "Campus Safety",
    title: "Live Bus Tracking & Driver App",
    description:
      "Dedicated driver app, route allocations, stop management, and safety-first audio-only communication scoped to active trips.",
    tags: ["Live GPS", "Audio-Only Safety", "Route Alerts"],
    span: "standard",
    accent: "teal",
    variant: "transport",
  },
];

export const SECURITY_PILLARS: SecurityPillarItem[] = [
  {
    id: "rls",
    title: "Role-Based Permissions",
    description:
      "Principals, teachers, accountants, and parents see only the records and workflows required for their assigned role.",
    badge: "RBAC",
  },
  {
    id: "auth",
    title: "Secure Authentication",
    description:
      "Protected login flows, short-lived session handling, and verified access boundaries for staff, students, and families.",
    badge: "Protected",
  },
  {
    id: "isolation",
    title: "School-Level Isolation",
    description:
      "Every institution operates inside a dedicated school data boundary enforced across database queries, APIs, and files.",
    badge: "Tenant Scoped",
  },
  {
    id: "cloud",
    title: "Cloud Infrastructure",
    description:
      "Access your school workspace reliably from campus or home with private file storage and zero local server maintenance.",
    badge: "Cloud Ready",
  },
];

export const ONBOARDING_STEPS: OnboardingStepItem[] = [
  {
    step: "STEP 01",
    timeline: "Account",
    title: "Create Your School Account",
    description: "Register your institution and complete your school profile.",
  },
  {
    step: "STEP 02",
    timeline: "Configure",
    title: "Set Up Your School",
    description: "Configure classes, academic sessions, staff and student details.",
  },
  {
    step: "STEP 03",
    timeline: "Go Live",
    title: "Manage Everything Together",
    description: "Start managing your daily school operations from one platform.",
  },
];

export const LANDING_FAQS: LandingFaqItem[] = [
  {
    id: "what-is-scholonix",
    question: "1. What is ScholoNix?",
    answer:
      "ScholoNix is a cloud-based school management SaaS and Education ERP platform that brings admissions, student records, attendance, academics, exams, fees, staff, and parent communication into one workspace.",
  },
  {
    id: "who-can-use",
    question: "2. Who can use ScholoNix?",
    answer:
      "Private schools, CBSE, ICSE, IB, and State Board institutions, coaching institutes, and multi-branch educational groups—with role-based access for owners, principals, teachers, administrators, parents, and students.",
  },
  {
    id: "how-to-register",
    question: "3. How do I register my school?",
    answer:
      "Click Get Started, complete your school registration details, and follow the guided setup to add your academic session, classes, staff, and students.",
  },
  {
    id: "pricing-work",
    question: "4. How does ScholoNix pricing work?",
    answer:
      "Pricing plans are displayed transparently with monthly and annual options directly on this page and the Pricing page. Contact sales for multi-branch or custom institutional requirements.",
  },
  {
    id: "classes-sections",
    question: "5. Can I manage multiple classes and sections?",
    answer:
      "Yes. Configure all classes, sections, subjects, timetables, and academic sessions under Academic Management.",
  },
  {
    id: "study-materials",
    question: "6. Can teachers upload study materials?",
    answer:
      "Yes. Teachers can share PDF documents, worksheets, Office files, presentations, and curated YouTube learning resources organized by class and subject.",
  },
  {
    id: "track-attendance",
    question: "7. Can I track student attendance?",
    answer:
      "Yes. Daily student and staff attendance can be recorded per class and reviewed in real time with attendance reports and history.",
  },
  {
    id: "fee-management",
    question: "8. How does fee management work?",
    answer:
      "Schools can configure fee structures, record payments, monitor pending dues, and automatically generate downloadable digital PDF fee receipts.",
  },
  {
    id: "parent-notices",
    question: "9. Can I send notices to parents?",
    answer:
      "Yes. Publish school-wide or class-specific announcements, share attachments up to 100 MB, and monitor parent read acknowledgements.",
  },
  {
    id: "data-protection",
    question: "10. How is school information protected?",
    answer:
      "ScholoNix enforces role-based permissions, secure authentication, strict school-level data isolation, and private storage with magic-byte upload validation.",
  },
  {
    id: "mobile-access",
    question: "11. Can I access ScholoNix from my mobile device?",
    answer:
      "Yes. ScholoNix works across responsive desktop, tablet, and mobile browsers plus dedicated Campus and Driver mobile apps in English, Hindi, Bengali, and Arabic (RTL).",
  },
  {
    id: "request-demo",
    question: "12. How can I request a product demonstration?",
    answer:
      "Click Book a Demo to open the enquiry form and schedule a guided walkthrough tailored to your school.",
  },
];
