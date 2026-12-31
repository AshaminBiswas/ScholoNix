export type BlueprintPreviewVariant =
  | "pipeline"
  | "themes"
  | "ledger"
  | "statuses"
  | "languages"
  | "id-card"
  | "question-types"
  | "matrix";

export interface BlueprintMetric {
  value: string;
  label: string;
  note: string;
}

export interface BlueprintWorkspace {
  surface: "Admin Web" | "Campus App" | "Driver App" | "Parent View" | "Student View" | "Teacher View";
  screen: string;
  action: string;
}

export interface ThemeSwatchItem {
  name: string;
  accent: string;
  band: string;
  tag: string;
}

export interface LanguagePreviewCard {
  code: string;
  nativeName: string;
  direction: "LTR" | "RTL";
  sample: string;
  apps: string;
}

export interface FeatureModuleBlueprint {
  slug: string;
  trustPills: [string, string, string];
  oldWayLabel: string;
  oldWayStory: string;
  goodWayLabel: string;
  highlightsEyebrow: string;
  highlightsTitle: string;
  highlightsSubtitle: string;
  capabilityTags: [string, string, string, string];
  capabilitySnapshots: [string, string, string, string];
  workflowEyebrow: string;
  workflowHeading: string;
  workflowSubtitle: string;
  rolesEyebrow: string;
  rolesHeading: string;
  rolesSubtitle: string;
  walkthroughTitle: string;
  walkthroughSubtitle: string;
  ctaHeading: string;
  ctaSubtext: string;
  moduleEyebrow: string;
  moduleHeading: string;
  moduleSubtitle: string;
  previewVariant: BlueprintPreviewVariant;
  metrics: [BlueprintMetric, BlueprintMetric, BlueprintMetric, BlueprintMetric];
  chipsTitle: string;
  chips: string[];
  workspaces: BlueprintWorkspace[];
  pipelineStages?: string[];
  themeSwatches?: ThemeSwatchItem[];
  languageCards?: LanguagePreviewCard[];
  specNote?: string;
}

/**
 * Codebase-verified module blueprints rendered exclusively on `/features/[slug]`
 * server pages (never imported into the `/` landing carousel bundle so `/` stays ultra-light).
 * Every enum, count, size limit, and theme name matches actual ScholoNix SaaS source code.
 */
export const FEATURE_MODULE_BLUEPRINTS: Record<string, FeatureModuleBlueprint> = {
  admissions: {
    slug: "admissions",
    trustPills: ["Enquiry to Roll No.", "Guardian Links", "Document Check"],
    oldWayLabel: "Walk-in diaries & duplicate forms",
    oldWayStory:
      "Counsellors note phone enquiries in a paper register, collect birth certificates in physical folders, and re-type the same child's name, parent phone, and address once admission is confirmed.",
    goodWayLabel: "Inside ScholoNix Admissions & Enrolment",
    highlightsEyebrow: "Enrollment desk",
    highlightsTitle: "From first parent enquiry to confirmed section seat",
    highlightsSubtitle:
      "Every applicant moves through clean stages with guardian contacts, document checks, and section capacity visible to office staff and leadership.",
    capabilityTags: ["Lead Queue", "Verification", "One-Click Enroll", "Seat View"],
    capabilitySnapshots: [
      "Filter callbacks by class applied for, enquiry status, and follow-up date.",
      "Track Birth Certificate, Transfer Certificate, address proof, and student photo per applicant.",
      "Convert approved applicants directly into enrolled student profiles with households intact.",
      "Compare pending admission offers against real section headcount before confirming seats.",
    ],
    workflowEyebrow: "Admission cycle",
    workflowHeading: "Onboard new families without typing the same data twice",
    workflowSubtitle:
      "Built for busy April and mid-session intake counters so office clerks never lose track of a walk-in call.",
    rolesEyebrow: "Intake team roles",
    rolesHeading: "Clear admission handoffs across desk, principal, and accounts",
    rolesSubtitle:
      "Counsellors handle enquiries, principals approve seats, and fee clerks start invoicing the moment a student is enrolled.",
    walkthroughTitle: "Planning your next admission drive?",
    walkthroughSubtitle:
      "See how an enquiry becomes an enrolled student profile, household link, and fee ledger in one live walkthrough.",
    ctaHeading: "Run a calmer admission season with ScholoNix",
    ctaSubtext:
      "Bring enquiries, document checklists, and class seat availability under one school-isolated roof.",
    moduleEyebrow: "Live SIS architecture",
    moduleHeading: "Connected directly to student dossiers, households & fee plans",
    moduleSubtitle:
      "Approved applicants inherit the exact student record structure used for attendance, promotion rules, transfers, and alumni archives.",
    previewVariant: "pipeline",
    pipelineStages: [
      "Walk-in / Phone Enquiry",
      "Document Verification",
      "Principal Approval",
      "Class & Section Assigned",
      "Active Student Dossier",
    ],
    metrics: [
      { value: "5 Stages", label: "Applicant pipeline", note: "Enquiry to active roll no." },
      { value: "Household", label: "Guardian linking", note: "Shared sibling family profiles" },
      { value: "Bulk CSV", label: "Migration import", note: "Bring legacy lists quickly" },
      { value: "RLS", label: "Tenant isolation", note: "Private applicant files per school" },
    ],
    chipsTitle: "Student lifecycle tabs unlocked after enrollment",
    chips: [
      "Profile Overview",
      "Parent & Guardian Household",
      "Documents Vault",
      "Academic Record",
      "Attendance History",
      "Fee Ledger",
      "Examinations",
      "Transfer & Alumni Archive",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Students → Enrolment", action: "Log enquiry, verify docs, assign class" },
      { surface: "Admin Web", screen: "Parents → Households", action: "Link siblings under one guardian profile" },
      { surface: "Admin Web", screen: "Students → Promotion", action: "Advance classes or archive alumni cleanly" },
    ],
  },

  attendance: {
    slug: "attendance",
    trustPills: ["3 Policy Modes", "7 Mark Statuses", "Correction Audit"],
    oldWayLabel: "Paper roll-call registers & month-end totals",
    oldWayStory:
      "Teachers spend class time marking ticks on paper, half-day updates get lost on sticky notes, and office staff recount every page at month end before report cards can print.",
    goodWayLabel: "Inside ScholoNix Attendance",
    highlightsEyebrow: "Roll-call engine",
    highlightsTitle: "Daily and period-wise attendance built for real classrooms",
    highlightsSubtitle:
      "Choose whether teachers mark once at morning assembly, every single period, or both—with correction requests and leave records kept auditable.",
    capabilityTags: ["Fast Roll Call", "Student & Staff", "Correction Trail", "Gate Ready"],
    capabilitySnapshots: [
      "Mark only exceptions (Absent, Late, Half-day) instead of tapping every present student.",
      "Track classroom student attendance, staff presence, and approved leaves side by side.",
      "Every post-save edit goes through a tracked correction request with actor & timestamp.",
      "Pair active student codes with optional gate card-scanning workflows during onboarding.",
    ],
    workflowEyebrow: "Daily routine",
    workflowHeading: "From morning bell to monthly percentages automatically",
    workflowSubtitle:
      "Synced between the web portal, Campus App, and Teacher screens so absentee follow-ups start on time.",
    rolesEyebrow: "Campus attendance roles",
    rolesHeading: "Everyone sees the attendance slice that belongs to them",
    rolesSubtitle:
      "Class teachers mark their assigned section, principals monitor school-wide gaps, and parents check only their own child.",
    walkthroughTitle: "Want to test daily vs. every-class roll call?",
    walkthroughSubtitle:
      "Walk through morning marking, leave requests, and monthly report exports with a sample class roster.",
    ctaHeading: "Replace paper attendance registers this term",
    ctaSubtext:
      "Let ScholoNix calculate monthly attendance percentages and carry them straight into report cards.",
    moduleEyebrow: "Attendance policy engine",
    moduleHeading: "Configured for daily assembly, period-by-period, or dual mode",
    moduleSubtitle:
      "All 7 attendance mark statuses, leave queues, calendar holidays, and correction logs share one school-scoped snapshot.",
    previewVariant: "statuses",
    metrics: [
      { value: "3 Modes", label: "Policy options", note: "DAILY_START, EVERY_CLASS, BOTH" },
      { value: "7 Marks", label: "Entry statuses", note: "Present to Excused & Holiday" },
      { value: "Audited", label: "Corrections queue", note: "Approval trail on edits" },
      { value: "Auto %", label: "Report card sync", note: "Feeds term PDF summaries" },
    ],
    chipsTitle: "Exact attendance statuses tracked inside ScholoNix",
    chips: [
      "Present",
      "Absent",
      "Late",
      "Half Day",
      "Excused",
      "Approved Leave",
      "Holiday",
      "Monthly Report View",
      "Attendance Calendar",
      "Correction Requests",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Attendance → Dashboard & Reports", action: "Monitor unmarked classes & monthly totals" },
      { surface: "Driver App", screen: "Teacher → Attendance & History", action: "Take fast roll call straight from mobile" },
      { surface: "Campus App", screen: "Attendance Tab", action: "Parents & students inspect daily history" },
    ],
  },

  examinations: {
    slug: "examinations",
    trustPills: ["Marks Guardrails", "Custom Scales", "Scheduled Publish"],
    oldWayLabel: "Emailed Excel marksheets & broken formulas",
    oldWayStory:
      "Coordinators gather dozens of spreadsheets on pendrives, fix someone typing 94 out of 80, chase missing practical scores, and manually lock totals late into the evening before PTM.",
    goodWayLabel: "Inside ScholoNix Examinations",
    highlightsEyebrow: "Exam control room",
    highlightsTitle: "Plan schedules, enter marks safely, and release results on time",
    highlightsSubtitle:
      "Everything from exam timetables and grading scales to marks validation and controlled publication lives inside one A-to-Z exam workspace.",
    capabilityTags: ["Exam Plans", "Validation", "Grade Scales", "Release Lock"],
    capabilitySnapshots: [
      "Organize unit tests, half-yearlies, annuals, and custom weightages across academic terms.",
      "Built-in validation blocks scores above maximum marks and cleanly handles absent entries.",
      "Configure board-specific letter grades, minimum pass percentages, and result labels.",
      "Keep marks invisible to families during verification, then publish cleanly on your chosen date.",
    ],
    workflowEyebrow: "Exam cycle",
    workflowHeading: "Move from date sheet to locked results in three clean steps",
    workflowSubtitle:
      "Designed so teachers spend minutes entering scores instead of hours troubleshooting spreadsheet formulas.",
    rolesEyebrow: "Exam cell roles",
    rolesHeading: "Clear accountability before a single mark goes live",
    rolesSubtitle:
      "Subject teachers enter only assigned subjects while coordinators verify completion and principals control release.",
    walkthroughTitle: "Preparing for your upcoming unit or term exams?",
    walkthroughSubtitle:
      "See live marks entry validation, grade scale setup, and result history checks in a guided session.",
    ctaHeading: "Make your next exam week predictable and calm",
    ctaSubtext:
      "Stop juggling separate Excel files for schedules, marks entry, and grade calculation.",
    moduleEyebrow: "Exams workspace modules",
    moduleHeading: "One complete exam cell from date sheet to result history",
    moduleSubtitle:
      "Direct integration links saved marks straight to grading scales, student promotion criteria, and all 12 report card PDF themes.",
    previewVariant: "matrix",
    metrics: [
      { value: "A to Z", label: "Dedicated exam tabs", note: "Setup, timetable, marks & results" },
      { value: "7 Bands", label: "Default grade scale", note: "A+ (90–100%) down to E" },
      { value: "Locked", label: "Draft vs Published", note: "Zero accidental early leaks" },
      { value: "Live", label: "Promotion link", note: "Feeds year-end pass rules" },
    ],
    chipsTitle: "Real tabs built inside the Exams workspace",
    chips: [
      "Exams Dashboard",
      "Manage Exams",
      "Exam Timetable",
      "Marks Entry",
      "Grading Scale",
      "Result History",
      "Report Cards",
      "Result Themes (12)",
      "Exam Settings",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Exams → Marks & Grading", action: "Track subject completion and lock scores" },
      { surface: "Driver App", screen: "Teacher → Marks & Evaluation", action: "Submit marks and review submissions on phone" },
      { surface: "Campus App", screen: "Results Tab", action: "View published grades cleanly on release day" },
    ],
  },

  "report-cards-certificates": {
    slug: "report-cards-certificates",
    trustPills: ["12 Live Themes", "Bulk Class PDF", "BON · CHR · TC"],
    oldWayLabel: "Mail-merge Word docs & manual PDF exports",
    oldWayStory:
      "One spelling tweak in a student's name or shifted table border forces staff to re-export an entire section. Parents end up saving blurry forwarded images instead of an official printable marksheet.",
    goodWayLabel: "Inside ScholoNix Report Card Studio",
    highlightsEyebrow: "Theme & PDF studio",
    highlightsTitle: "12 customizable report card designs rendered cleanly in the background",
    highlightsSubtitle:
      "Preview, customize, and activate one school-wide theme revision while PDFs generate behind the scenes for instant publish-day downloads.",
    capabilityTags: ["12 Themes", "Auto Branding", "Background PDF", "Bulk Download"],
    capabilitySnapshots: [
      "Switch categories and save custom presets on top of 12 built-in report card themes.",
      "School logo, address, session, student photo, roll number, and guardian details auto-fill.",
      "PDFs render asynchronously once marks complete so hundreds of parents download smoothly.",
      "Teachers print single cards or download an entire class batch together in one ZIP/bundle.",
    ],
    workflowEyebrow: "Publish pipeline",
    workflowHeading: "From finalized marks to crisp school-branded PDFs",
    workflowSubtitle:
      "Zero layout tweaking per student—activate one revision and every report card updates consistently.",
    rolesEyebrow: "Who uses Result Studio",
    rolesHeading: "Uniform official branding from principal desk to parent phone",
    rolesSubtitle:
      "Only authorized admins can activate the school's default theme while teachers preview, print, and download class bundles.",
    walkthroughTitle: "Want to preview all 12 report card themes?",
    walkthroughSubtitle:
      "Bring your school logo and we will preview your colors across Classic Royal, Modern Indigo, and more live.",
    ctaHeading: "Deliver print-ready report cards without mail-merge stress",
    ctaSubtext:
      "Pair 12 live print themes with official Bonafide, Character, and Transfer Certificates in one studio.",
    moduleEyebrow: "Exact themes built into ScholoNix",
    moduleHeading: "12 named report card themes + 3 official certificate types",
    moduleSubtitle:
      "Versioned with themeRevision tracking so activating a new look cleanly refreshes generated cards across the campus.",
    previewVariant: "themes",
    themeSwatches: [
      { name: "Classic Royal", accent: "#4338CA", band: "#1E1B4B", tag: "Serif" },
      { name: "Modern Indigo", accent: "#6366F1", band: "#312E81", tag: "Modern" },
      { name: "Emerald Academic", accent: "#059669", band: "#064E3B", tag: "Clean" },
      { name: "Crimson Heritage", accent: "#DC2626", band: "#7F1D1D", tag: "Classic" },
      { name: "Minimal Slate", accent: "#475569", band: "#0F172A", tag: "Minimal" },
      { name: "Golden Honors", accent: "#B45309", band: "#451A03", tag: "Honors" },
      { name: "Teal Horizon", accent: "#0D9488", band: "#134E4A", tag: "Modern" },
      { name: "Navy Crest", accent: "#1D4ED8", band: "#0B2347", tag: "Heritage" },
      { name: "Plum Editorial", accent: "#9333EA", band: "#3B0764", tag: "Editorial" },
      { name: "Sunset Merit", accent: "#EA580C", band: "#7C2D12", tag: "Vibrant" },
      { name: "Monochrome Print", accent: "#334155", band: "#111827", tag: "B&W Print" },
      { name: "Certificate Ornate", accent: "#A16207", band: "#1E293B", tag: "Ornate" },
    ],
    metrics: [
      { value: "12 Themes", label: "Built-in presets", note: "Save custom school presets too" },
      { value: "3 Certs", label: "Official templates", note: "BON, CHR & TC auto-numbered" },
      { value: "CDN PDF", label: "Fast delivery", note: "Background render before release" },
      { value: "Bulk ZIP", label: "Class download", note: "Whole section in one click" },
    ],
    chipsTitle: "Official document certificates included alongside report cards",
    chips: [
      "Bonafide Certificate (BON)",
      "Character Testimonial (CHR)",
      "Transfer Certificate (TC)",
      "Auto School Crest & Address",
      "Theme Revision Control",
      "Print-Ready Browser View",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Exams → Result Themes (12)", action: "Customize & activate the school-wide theme" },
      { surface: "Admin Web", screen: "Documents → Certificates", action: "Issue BON, CHR & TC letters cleanly" },
      { surface: "Campus App", screen: "Results Tab", action: "Parents & students download published PDFs" },
    ],
  },

  "fee-management": {
    slug: "fee-management",
    trustPills: ["6 Payment Modes", "Auto PDF Receipt", "Direct UPI / PSP"],
    oldWayLabel: "Carbon receipt books & lost tax slips",
    oldWayStory:
      "During quarterly fee week, cashiers fill out paper stubs while parents wait in line. Months later, duplicate receipt requests for tax claims send staff digging through archived bundles.",
    goodWayLabel: "Inside ScholoNix Fee Collection",
    highlightsEyebrow: "Collection counter",
    highlightsTitle: "Record verified payments once and issue instant PDF receipts",
    highlightsSubtitle:
      "Supports full, partial, and advance allocations with idempotent transactions and automatic downloadable receipts stored cleanly per student.",
    capabilityTags: ["Auto Receipt", "Paise Math", "Pending Dues", "Audit Log"],
    capabilitySnapshots: [
      "Verified payments trigger automatic branded PDF receipt generation ready for fast download.",
      "Every amount uses exact integer paise math so rounding drift never breaks daily totals.",
      "Filter unpaid, partial, or overdue invoices by class, student, or due cycle instantly.",
      "Track actor timestamps on every payment, concession, and refund with tamper-resistant logs.",
    ],
    workflowEyebrow: "Counter workflow",
    workflowHeading: "Collect, verify, and deliver receipts in seconds",
    workflowSubtitle:
      "Designed to prevent double-charges even on shaky school Wi-Fi thanks to idempotency keys and short DB transactions.",
    rolesEyebrow: "Fee desk roles",
    rolesHeading: "Smooth handoffs between cashier, trustee, and parents",
    rolesSubtitle:
      "Only authorized staff collect or reverse payments while parents download verified receipts directly in the Campus App.",
    walkthroughTitle: "Collecting fees via Direct UPI or counter cash?",
    walkthroughSubtitle:
      "See how Direct UPI UTR verification, PSP webhooks, and automatic PDF receipts work inside ScholoNix.",
    ctaHeading: "Turn fee collection day into a fast, paper-free flow",
    ctaSubtext:
      "Give parents self-serve verified PDF receipts and give your accounts team calm closing totals.",
    moduleEyebrow: "Verified payment engine",
    moduleHeading: "6 payment modes, 3 settlement paths & idempotent order states",
    moduleSubtitle:
      "Built with transactional integrity, paise-level precision, and automatic CDN-ready receipt downloads.",
    previewVariant: "ledger",
    metrics: [
      { value: "6 Modes", label: "Accepted channels", note: "Cash, UPI, Card, Bank, Cheque, NetBanking" },
      { value: "3 Splits", label: "Allocation types", note: "FULL, PARTIAL, ADVANCE" },
      { value: "4 PSPs", label: "Configured options", note: "Direct UPI, PhonePe, Paytm, Razorpay" },
      { value: "Paise", label: "Exact integer math", note: "Zero floating-point drift" },
    ],
    chipsTitle: "Tracked online order verification states",
    chips: [
      "CREATED",
      "INITIATED",
      "AWAITING_VERIFICATION",
      "PAID",
      "FAILED",
      "EXPIRED",
      "AMOUNT_MISMATCH",
      "DIRECT_UPI_UTR",
      "PSP_WEBHOOK",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Fees → Collection & Receipts", action: "Collect counter fees & verify UPI UTRs" },
      { surface: "Admin Web", screen: "Fees → Dues & Concessions", action: "Track overdue balances & waivers" },
      { surface: "Campus App", screen: "Fees Tab", action: "Parents view dues & download PDF receipts" },
    ],
  },

  "fee-structures": {
    slug: "fee-structures",
    trustPills: ["8 Fee Categories", "5 Billing Cycles", "Session Locked"],
    oldWayLabel: "One rigid template & sticky-note waivers",
    oldWayStory:
      "When Nursery pays monthly, Class 11 pays lab fees quarterly, and bus riders pay extra, rigid fee tools force clerks to keep side notes tracking who owes what.",
    goodWayLabel: "Inside ScholoNix Fee Structures",
    highlightsEyebrow: "Plan builder",
    highlightsTitle: "Match every wing's exact tuition cycle and optional charges",
    highlightsSubtitle:
      "Combine recurring tuition heads, one-time admission fees, lab charges, and optional transport without editing student bills by hand.",
    capabilityTags: ["5 Cycles", "8 Categories", "Concession Flags", "Year Rollover"],
    capabilitySnapshots: [
      "Mix Monthly, Quarterly, Term, Annual, and One-Time heads inside the same school setup.",
      "Categorize Tuition, Admission, Transport, Exam, Library, Lab, Sports, and Misc cleanly.",
      "Toggle concession eligibility, partial payment allowance, and auto-recurring per fee head.",
      "Lock historical academic year structures while drafting next session's updated rates.",
    ],
    workflowEyebrow: "Plan setup",
    workflowHeading: "Build clean annual billing plans before April begins",
    workflowSubtitle:
      "Create heads once, attach class structures, and generate accurate invoices without manual calculator errors.",
    rolesEyebrow: "Planning roles",
    rolesHeading: "Standardize fee policies without exposing them to edits",
    rolesSubtitle:
      "Accounts heads and owners define rate sheets while clerks issue invoices strictly against approved plans.",
    walkthroughTitle: "Have mixed monthly and quarterly fee slabs?",
    walkthroughSubtitle:
      "Walk through configuring separate fee structures for primary, middle, and senior wings in five minutes.",
    ctaHeading: "Stop wrestling with spreadsheet fee exceptions",
    ctaSubtext:
      "Keep tuition, lab, exam, and optional bus fee heads cleanly separated and audit-safe.",
    moduleEyebrow: "Fee head taxonomy",
    moduleHeading: "8 real categories × 5 frequencies with granular policy toggles",
    moduleSubtitle:
      "Every head stores defaultAmountPaise and per-head controls for concessions, partial payments, and recurring generation.",
    previewVariant: "matrix",
    metrics: [
      { value: "8 Heads", label: "Fee categories", note: "Tuition to Sports & Misc" },
      { value: "5 Cycles", label: "Billing frequencies", note: "Monthly to One-Time" },
      { value: "Per Head", label: "Policy flags", note: "Partial, concession & recurring" },
      { value: "Locked", label: "Session archive", note: "Past invoices never shift" },
    ],
    chipsTitle: "Built-in fee head categories & billing frequencies",
    chips: [
      "TUITION",
      "ADMISSION",
      "TRANSPORT",
      "EXAM",
      "LIBRARY",
      "LABORATORY",
      "SPORTS",
      "MISCELLANEOUS",
      "MONTHLY",
      "QUARTERLY",
      "TERM",
      "ANNUAL",
      "ONE_TIME",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Fees → Heads & Categories", action: "Configure amounts, tax flags & partial rules" },
      { surface: "Admin Web", screen: "Fees → Structures", action: "Assign class-wise term & installment plans" },
      { surface: "Admin Web", screen: "Fees → Assignments", action: "Attach optional transport or waivers per student" },
    ],
  },

  accounts: {
    slug: "accounts",
    trustPills: ["Ledger Sync", "Mode Breakdown", "Role Restricted"],
    oldWayLabel: "Disconnected bank alerts & loose cash slips",
    oldWayStory:
      "When fee entries sit in one tool and concessions or refunds live in another, tracking down a small closing mismatch can eat an entire weekend before management review.",
    goodWayLabel: "Inside ScholoNix Accounts & Ledgers",
    highlightsEyebrow: "Daily closing",
    highlightsTitle: "Reconciled fee collections, aging dues, and traceable adjustments",
    highlightsSubtitle:
      "See live collection totals by payment mode, inspect class-level dues reports, and keep refunds and waivers logged with full history.",
    capabilityTags: ["Mode Split", "Aging Dues", "Adjustments", "Private Access"],
    capabilitySnapshots: [
      "Break down daily collections across Cash, UPI, Card, Bank Transfer, Cheque, and NetBanking.",
      "Review UNASSIGNED, PAID, PARTIAL, PENDING, OVERDUE, and ADVANCE ledgers per class.",
      "Reversals and concessions append traceable entries rather than erasing original receipts.",
      "Restrict school revenue dashboards strictly to Finance, Principal, and Owner permissions.",
    ],
    workflowEyebrow: "Closing routine",
    workflowHeading: "Close every school day with balanced, auditable numbers",
    workflowSubtitle:
      "Built for accountants and school trusts who want instant clarity without waiting for month-end tally sheets.",
    rolesEyebrow: "Financial governance",
    rolesHeading: "Accurate visibility for leadership, locked away from unauthorized views",
    rolesSubtitle:
      "Server-side role guards ensure teachers and parents never access school-wide revenue or ledger reports.",
    walkthroughTitle: "Need cleaner trustee and auditor summaries?",
    walkthroughSubtitle:
      "See how daily collection breakdowns, class fee reports, and audit logs simplify term-end checks.",
    ctaHeading: "Keep every rupee traceable from invoice to receipt",
    ctaSubtext:
      "Run school accounts with exact integer math and permanent audit logs built right in.",
    moduleEyebrow: "Ledger status architecture",
    moduleHeading: "6 live student ledger states synced with every receipt & waiver",
    moduleSubtitle:
      "Daily collection summaries and class fee report rows compute directly from verified transactional records.",
    previewVariant: "ledger",
    metrics: [
      { value: "6 States", label: "Ledger tracking", note: "Unassigned, Paid, Partial, Overdue+" },
      { value: "Daily", label: "Mode breakdown", note: "Cash, UPI, Bank, Card & Cheque" },
      { value: "Immutable", label: "Audit trail", note: "Zero silent entry deletions" },
      { value: "RBAC", label: "Revenue lock", note: "Finance & leadership only" },
    ],
    chipsTitle: "Exact ledger statuses & report panels available",
    chips: [
      "UNASSIGNED",
      "PAID",
      "PARTIAL",
      "PENDING",
      "OVERDUE",
      "ADVANCE",
      "Daily Collection Summary",
      "Class Fee Report",
      "Concession Ledger",
      "Student Fee Ledger",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Fees → Dashboard", action: "Monitor live collection & mode split" },
      { surface: "Admin Web", screen: "Fees → Student Ledger", action: "Inspect individual installment history" },
      { surface: "Admin Web", screen: "Reports → Finance", action: "Prepare clean trustee & audit summaries" },
    ],
  },

  "staff-payroll": {
    slug: "staff-payroll",
    trustPills: ["9 Staff Types", "Shift & Leave", "Payroll Runs"],
    oldWayLabel: "Paper leave chits & salary Excel sheets",
    oldWayStory:
      "Leave applications arrive via late texts, substitute duties get assigned verbally, and reconciling teacher attendance deductions takes an extra stressful day before payday.",
    goodWayLabel: "Inside ScholoNix Staff & Payroll",
    highlightsEyebrow: "HR workspace",
    highlightsTitle: "Directory, shifts, org chart, leaves, and salary runs together",
    highlightsSubtitle:
      "Manage teaching and non-teaching teams across 9 staff categories, custom branches, shift grace minutes, and professional growth records.",
    capabilityTags: ["Org Directory", "Leave Queue", "Payroll Stages", "Growth Logs"],
    capabilitySnapshots: [
      "Store Teaching, Admin, Finance, Operations, Transport, Library, Lab, Medical & Support staff.",
      "Route digital leave requests through PENDING, APPROVED, REJECTED, or CANCELLED statuses.",
      "Move monthly payroll runs cleanly through DRAFT → APPROVED → PAID with restricted views.",
      "Log teacher FDP programs, workshops, certifications, and publications right on their dossier.",
    ],
    workflowEyebrow: "Monthly HR flow",
    workflowHeading: "From onboarding a new teacher to marking monthly salary paid",
    workflowSubtitle:
      "Includes multi-branch support, reporting manager hierarchies, and shift grace rules out of the box.",
    rolesEyebrow: "Team visibility",
    rolesHeading: "Private salary data, transparent leave & duty coordination",
    rolesSubtitle:
      "Each employee sees their own leaves and tasks while payroll runs remain strictly locked to authorized HR/Finance admins.",
    walkthroughTitle: "Managing teaching plus transport & support staff?",
    walkthroughSubtitle:
      "Preview staff dossiers, shift timings, leave approval queues, and payroll run stages live.",
    ctaHeading: "Bring calm structure to school HR and payroll tracking",
    ctaSubtext:
      "Replace paper leave slips and scattered employee folders with one role-protected workspace.",
    moduleEyebrow: "Staff & HR architecture",
    moduleHeading: "9 staff categories, multi-branch shifts & 3-stage payroll runs",
    moduleSubtitle:
      "Covers directory, departments, organization tree, staff attendance, leaves, payroll runs, and teacher growth dossiers.",
    previewVariant: "pipeline",
    pipelineStages: [
      "Staff Onboarding & Code",
      "Branch & Shift Assigned",
      "Daily Attendance & Leaves",
      "Payroll Run: DRAFT → APPROVED",
      "Payroll Marked PAID",
    ],
    metrics: [
      { value: "9 Types", label: "Staff categories", note: "Teaching to Transport & Lab" },
      { value: "3 Stages", label: "Payroll lifecycle", note: "DRAFT, APPROVED, PAID" },
      { value: "4 Records", label: "Growth tracker", note: "FDP, Workshop, Cert, Publication" },
      { value: "Multi", label: "Branch & shifts", note: "Per-shift grace minutes" },
    ],
    chipsTitle: "Built-in staff categories & lifecycle statuses",
    chips: [
      "TEACHING",
      "ADMIN",
      "FINANCE",
      "OPERATIONS",
      "TRANSPORT",
      "LIBRARY",
      "LAB",
      "MEDICAL",
      "SUPPORT",
      "FULL_TIME / PART_TIME / CONTRACT",
      "Duty Roster",
      "Reporting Manager Tree",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Staff → Directory & Org", action: "Manage profiles, branches & reporting trees" },
      { surface: "Admin Web", screen: "Staff → Attendance & Leaves", action: "Approve requests & track shift grace rules" },
      { surface: "Admin Web", screen: "Staff → Payroll & Growth", action: "Finalize DRAFT→PAID runs & log FDPs" },
    ],
  },

  timetable: {
    slug: "timetable",
    trustPills: ["Draft & Publish", "Versioned Slots", "Room & Teacher"],
    oldWayLabel: "Colored marker charts & mid-term clashes",
    oldWayStory:
      "Changing one period in Excel accidentally double-books the Physics teacher into Class 9-B and 12-A simultaneously, while updated paper timetables take days to reach classrooms.",
    goodWayLabel: "Inside ScholoNix Smart Timetables",
    highlightsEyebrow: "Period scheduler",
    highlightsTitle: "Draft safely, catch clashes early, and publish versioned timetables",
    highlightsSubtitle:
      "Build weekly day-and-period grids per class and section with teacher and room assignments visible instantly to staff and students.",
    capabilityTags: ["Draft Mode", "Clash Aware", "Room Mapping", "Live Sync"],
    capabilitySnapshots: [
      "Prepare schedules in DRAFT state before flipping them to PUBLISHED with version tracking.",
      "Map dayOfWeek, periodNumber, start/end times, subject code, teacher, and room together.",
      "Give every teacher their own workload view and students their daily schedule automatically.",
      "Adjust a single mid-term substitution without reprinting the entire school binder.",
    ],
    workflowEyebrow: "Scheduling cycle",
    workflowHeading: "From blank weekly grid to published campus schedule",
    workflowSubtitle:
      "Works smoothly alongside academic sessions, working-day configs, and staff workload allocation.",
    rolesEyebrow: "Daily schedule users",
    rolesHeading: "Right timetable view for coordinators, faculty, and students",
    rolesSubtitle:
      "Students stop packing the wrong textbooks while teachers know their next period and room at a glance.",
    walkthroughTitle: "Reworking timetables for a new term?",
    walkthroughSubtitle:
      "Walk through our Timetable Wizard, room/teacher allocation, and draft-to-publish versioning.",
    ctaHeading: "Build weekly timetables without Monday morning clashes",
    ctaSubtext:
      "Publish versioned period grids that reach teacher and student apps the moment you hit save.",
    moduleEyebrow: "Timetable data model",
    moduleHeading: "Structured period slots with DRAFT / PUBLISHED version control",
    moduleSubtitle:
      "Every slot links academic year, class, section, day, time window, subject code, teacher, and room number cleanly.",
    previewVariant: "matrix",
    metrics: [
      { value: "Draft/Live", label: "Publish state", note: "Versioned timetable updates" },
      { value: "4 Links", label: "Per period slot", note: "Class, Subject, Teacher & Room" },
      { value: "Conflict", label: "Clash awareness", note: "Spots overlapping faculty early" },
      { value: "Workload", label: "Teacher view", note: "Weekly periods per faculty" },
    ],
    chipsTitle: "Connected scheduling screens in ScholoNix",
    chips: [
      "Create Timetable Wizard",
      "Class Weekly Grid",
      "Teacher Timetable View",
      "Room Number Mapping",
      "Working Days Config",
      "Draft / Published Versions",
      "Teacher Workload View",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Academics → Timetable", action: "Draft, verify clashes & publish versions" },
      { surface: "Admin Web", screen: "Teachers → Workload", action: "Balance weekly period counts per teacher" },
      { surface: "Campus App", screen: "Academics Tab", action: "Students check tomorrow's classes anytime" },
    ],
  },

  "classes-subjects": {
    slug: "classes-subjects",
    trustPills: ["Core & Electives", "Auto-Balance", "Promotion Rules"],
    oldWayLabel: "Mismatched names & messy April rollovers",
    oldWayStory:
      "One sheet writes 'Maths', another writes 'Mathematics', and promoting last year's sections creates duplicate students while losing older term records.",
    goodWayLabel: "Inside ScholoNix Academic Structure",
    highlightsEyebrow: "Core hierarchy",
    highlightsTitle: "One master structure linking sessions, streams, subjects, and promotions",
    highlightsSubtitle:
      "Model academic years, multi-term calendars, CORE/ELECTIVE/STREAM/CO_SCHOLASTIC subject groups, and history-preserving year-end promotions.",
    capabilityTags: ["Years & Terms", "Subject Groups", "Teacher Map", "Promotions"],
    capabilitySnapshots: [
      "Separate UPCOMING, ACTIVE, and ARCHIVED academic years while keeping historical grades safe.",
      "Organize subjects into CORE, ELECTIVE, STREAM, and CO_SCHOLASTIC groups per class.",
      "Assign class teachers and subject teachers once so marks, homework, and attendance match.",
      "Run DRY_RUN promotion checks with min result %, attendance %, and fee clearance rules.",
    ],
    workflowEyebrow: "Academic lifecycle",
    workflowHeading: "Set up cleanly once and roll forward smoothly every April",
    workflowSubtitle:
      "No duplicate student rows or broken archives—previous academic years remain intact and viewable.",
    rolesEyebrow: "Academic leadership",
    rolesHeading: "Consistent class & subject naming across every portal",
    rolesSubtitle:
      "Teachers see only assigned classes, office staff promote sections safely, and principals inspect stream balance.",
    walkthroughTitle: "Planning your next academic session rollover?",
    walkthroughSubtitle:
      "Preview subject groups, section balancing rules, and safe DRY_RUN promotion batches live.",
    ctaHeading: "Build your school's academic backbone cleanly",
    ctaSubtext:
      "Connect sessions, sections, electives, and annual promotion rules in one reliable hierarchy.",
    moduleEyebrow: "Academic & promotion engine",
    moduleHeading: "4 subject group types + automated DRY_RUN promotion rules",
    moduleSubtitle:
      "Supports KEEP_SAME, TARGET_SECTION, and AUTO_BALANCE section modes plus alumni graduation archiving.",
    previewVariant: "pipeline",
    pipelineStages: [
      "Academic Year & Terms",
      "Classes & Sections",
      "Subject Groups (4 Types)",
      "Faculty Allocation",
      "DRY_RUN → Promote / Alumni",
    ],
    metrics: [
      { value: "4 Groups", label: "Subject categories", note: "Core, Elective, Stream, Co-Scholastic" },
      { value: "3 Modes", label: "Section rollover", note: "Keep, Target, Auto-Balance" },
      { value: "DRY_RUN", label: "Safe promotion test", note: "Preview before committing" },
      { value: "Archived", label: "Alumni history", note: "Past report cards preserved" },
    ],
    chipsTitle: "Academic & promotion controls built into ScholoNix",
    chips: [
      "UPCOMING / ACTIVE / ARCHIVED Years",
      "CORE",
      "ELECTIVE",
      "STREAM",
      "CO_SCHOLASTIC",
      "KEEP_SAME Section",
      "AUTO_BALANCE Section",
      "Min Result % Rule",
      "Min Attendance % Rule",
      "Fee Clearance Gate",
      "Alumni Archive",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Academics → Years & Terms", action: "Manage session calendars & holidays" },
      { surface: "Admin Web", screen: "Academics → Subjects & Groups", action: "Map core, stream & elective subjects" },
      { surface: "Admin Web", screen: "Students → Promotion Suite", action: "Run DRY_RUN criteria & promote cohorts" },
    ],
  },

  "homework-materials": {
    slug: "homework-materials",
    trustPills: ["100 MB R2 Vault", "6 Resource Types", "YouTube Links"],
    oldWayLabel: "Buried WhatsApp files & full phone galleries",
    oldWayStory:
      "Parents scroll through fifty chat replies every night looking for today's worksheet—and deleting old phone photos accidentally wipes exam revision PDFs too.",
    goodWayLabel: "Inside ScholoNix Homework & Materials",
    highlightsEyebrow: "Private resource vault",
    highlightsTitle: "Structured notes, homework, 100 MB files, and YouTube lessons",
    highlightsSubtitle:
      "Organize PDFs, notes, worksheets, PPTs, ZIP packs, and explainer videos by class and subject—protected by magic-byte checks and private R2 links.",
    capabilityTags: ["6 Formats", "100 MB Safe", "Scheduled Drop", "Read Tracking"],
    capabilitySnapshots: [
      "Tag every upload cleanly as PDF, NOTES, WORKSHEET, PRESENTATION, VIDEO, or ARCHIVE.",
      "Magic-byte verification blocks disguised executables before anything hits private R2 storage.",
      "Set PUBLISHED, DRAFT, or SCHEDULED windows with availableFrom and expiresAt timestamps.",
      "Share to a specific class, multiple classes, or selected students—with view/download toggles.",
    ],
    workflowEyebrow: "Resource flow",
    workflowHeading: "Upload once and let students revise anytime without clutter",
    workflowSubtitle:
      "Keep revision packs safe, organized by chapter, and accessible across web and the Campus App.",
    rolesEyebrow: "Classroom sharing",
    rolesHeading: "Safer than personal chat groups for teachers, students, and parents",
    rolesSubtitle:
      "Signed short-lived URLs guarantee only authenticated members of your school can access uploaded files.",
    walkthroughTitle: "Sharing large revision PDFs or ZIP packs?",
    walkthroughSubtitle:
      "Watch a 100 MB file pass magic-byte checks, save into private R2, and land neatly in the Campus App.",
    ctaHeading: "Move homework and notes out of noisy chat threads",
    ctaSubtext:
      "Keep worksheets, PPTs, and YouTube lessons searchable by class, subject, and chapter all year.",
    moduleEyebrow: "Resources & Student Notes specs",
    moduleHeading: "6 resource types, 4 note formats & private 100 MB R2 security",
    moduleSubtitle:
      "Supports download counters, read receipts, view-only flags, and granular sharing modes across sections.",
    previewVariant: "matrix",
    metrics: [
      { value: "100 MB", label: "Max upload size", note: "Private Cloudflare R2 storage" },
      { value: "6 Types", label: "Study resources", note: "PDF, Notes, Sheet, PPT, Video, ZIP" },
      { value: "Magic-Byte", label: "File inspection", note: "Blocks disguised executables" },
      { value: "Signed URL", label: "Private delivery", note: "Short-lived tenant-scoped links" },
    ],
    chipsTitle: "Resource formats, visibility & targeting options",
    chips: [
      "PDF",
      "NOTES",
      "WORKSHEET",
      "PRESENTATION",
      "VIDEO (YouTube)",
      "ARCHIVE (ZIP)",
      "DOC / PPT / TXT",
      "SPECIFIC_CLASS",
      "MULTIPLE_CLASSES",
      "SELECTED_STUDENTS",
      "SCHEDULED Release",
      "View / Download Toggle",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Resources Workspace", action: "Organize class/subject folders & schedules" },
      { surface: "Driver App", screen: "Teacher → Homework & Notes", action: "Post homework & track student read counts" },
      { surface: "Campus App", screen: "Homework & Resources Tabs", action: "Students open notes & YouTube lessons" },
    ],
  },

  "behavior-skills": {
    slug: "behavior-skills",
    trustPills: ["Student Notes", "Co-Scholastic", "Role-Scoped"],
    oldWayLabel: "Forgotten observations right before PTM day",
    oldWayStory:
      "Teachers rely on memory when writing report card remarks—highlighting only last week's incident instead of the quiet student's steady growth across three months.",
    goodWayLabel: "Inside ScholoNix Progress & Remarks",
    highlightsEyebrow: "Student dossiers",
    highlightsTitle: "Capture habits, strengths, and co-scholastic remarks year-round",
    highlightsSubtitle:
      "Keep dated teacher notes, participation records, and balanced progress observations right beside attendance and exam scores on every dossier.",
    capabilityTags: ["Quick Notes", "Co-Scholastic", "Private Scope", "PTM Context"],
    capabilitySnapshots: [
      "Record brief observations from web or mobile while a positive moment is still fresh.",
      "Document teamwork, leadership, sports, art, and conduct next to academic marks.",
      "Keep sensitive counseling remarks restricted strictly to authorized educators.",
      "Pull balanced, specific feedback directly into PTM discussions and term report cards.",
    ],
    workflowEyebrow: "Continuous growth",
    workflowHeading: "Build a fair, full-year picture of every learner",
    workflowSubtitle:
      "Replaces vague end-of-term remarks with thoughtful dated notes that parents actually value.",
    rolesEyebrow: "Supportive campus team",
    rolesHeading: "Right level of privacy for teachers, counselors, and families",
    rolesSubtitle:
      "Internal staff remarks stay protected behind role rules while finalized remarks appear neatly on report cards.",
    walkthroughTitle: "Want more meaningful PTM conversations?",
    walkthroughSubtitle:
      "Explore the Student Profile Dossier—overview, remarks card, activities history, and performance trends.",
    ctaHeading: "Look beyond percentages when guiding students",
    ctaSubtext:
      "Keep observations, strengths, and academic context neatly organized inside every learner's dossier.",
    moduleEyebrow: "Dossier integration",
    moduleHeading: "Connected directly to performance, activities & remarks cards",
    moduleSubtitle:
      "Part of the multi-tab Student Profile Dossier so educators review attendance, exams, and observations on one screen.",
    previewVariant: "matrix",
    metrics: [
      { value: "Year-Long", label: "Dated observations", note: "Positive & follow-up notes" },
      { value: "13 Tabs", label: "Student dossier", note: "Academics, remarks, activities+" },
      { value: "Scoped", label: "Counselor privacy", note: "Internal vs parent-visible" },
      { value: "PTM Ready", label: "Balanced remarks", note: "Pairs marks with real context" },
    ],
    chipsTitle: "Holistic tabs inside each Student Profile Dossier",
    chips: [
      "Shared Remarks Card",
      "Performance Overview",
      "Activities & History",
      "Attendance History",
      "Examinations Tab",
      "Homework Progress",
      "Parent & Guardian Context",
      "Teacher Student Notes",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Students → Profile Dossier", action: "Review full-year remarks & activity log" },
      { surface: "Driver App", screen: "Teacher → Student Notes", action: "Log quick classroom observations on phone" },
      { surface: "Campus App", screen: "Updates & Results", action: "Families read shared term remarks cleanly" },
    ],
  },

  "id-cards": {
    slug: "id-cards",
    trustPills: ["CR80 54×86 mm", "300 DPI Export", "Bleed Marks"],
    oldWayLabel: "Photo ZIPs & typo fixes after lamination",
    oldWayStory:
      "Office clerks send mismatched Excel lists and blurry photo folders to print shops every August—catching misspelled names or old emergency numbers only after cards are laminated.",
    goodWayLabel: "Inside ScholoNix ID Card Studio",
    highlightsEyebrow: "Print-grade specs",
    highlightsTitle: "CR80 portrait identity cards exported straight at 300 DPI",
    highlightsSubtitle:
      "Pulls active student photos, admission numbers, emergency contacts, and school branding directly into print-ready PDF and PNG layouts.",
    capabilityTags: ["CR80 Spec", "3 Fonts", "3 Formats", "Bleed Marks"],
    capabilitySnapshots: [
      "Exact ISO CR80 portrait dimensions (54 × 86 mm / 638 × 1016 px at 300 DPI) for PVC shops.",
      "Pick Modern Sans, Classic Serif, or Crisp Mono with custom primary, secondary & accent colors.",
      "Export single CR80 PDF, tiled A4 print sheets, or sharp 300 DPI PNG assets.",
      "Optional 3 mm print bleed marks and lanyard punch slot guide prevent misaligned cuts.",
    ],
    workflowEyebrow: "Print workflow",
    workflowHeading: "Generate accurate batch IDs without re-typing names",
    workflowSubtitle:
      "Even mid-session transfer admissions get clean print-ready cards in two clicks.",
    rolesEyebrow: "Campus identity team",
    rolesHeading: "Accurate safety cards for admins, gate teams, and parents",
    rolesSubtitle:
      "Profile updates sync straight into future card exports so emergency contacts never go stale.",
    walkthroughTitle: "Sending cards to your local PVC vendor soon?",
    walkthroughSubtitle:
      "See a live 54 × 86 mm CR80 card preview with bleed marks, lanyard slot, and A4 sheet export.",
    ctaHeading: "Stop fixing misspelled ID cards after printing",
    ctaSubtext:
      "Export crisp 300 DPI CR80, A4, or PNG cards directly from verified student profiles.",
    moduleEyebrow: "Verified export specifications",
    moduleHeading: "Real ISO CR80 portrait print spec built right into the browser",
    moduleSubtitle:
      "Zero Photoshop work—color hex customization, font pairing, lanyard slot guides, and 3 mm bleed marks included.",
    previewVariant: "id-card",
    specNote: "54 mm × 86 mm (638 × 1016 px @ 300 DPI) · 3 mm bleed (35 px)",
    metrics: [
      { value: "54×86 mm", label: "CR80 portrait", note: "Standard PVC card dimensions" },
      { value: "300 DPI", label: "Print sharpness", note: "638 × 1016 px output" },
      { value: "3 mm", label: "Bleed margin", note: "Optional crop-safe guides" },
      { value: "3 Exports", label: "File formats", note: "PDF-CR80, PDF-A4, PNG-300DPI" },
    ],
    chipsTitle: "Customization controls & export formats included",
    chips: [
      "pdf-cr80 Export",
      "pdf-a4 Batch Sheet",
      "png-300dpi Asset",
      "Modern Sans",
      "Classic Serif",
      "Crisp Mono",
      "Custom Primary / Accent Hex",
      "Lanyard Slot Toggle",
      "Bleed Marks Toggle",
      "QR / Student Code Ready",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Students → ID Card Preview", action: "Customize colors, fonts & export CR80/A4" },
      { surface: "Admin Web", screen: "Students → Profile Edit", action: "Update photos & emergency numbers once" },
      { surface: "Admin Web", screen: "Staff → Directory", action: "Keep staff identity details accurate too" },
    ],
  },

  "school-branding": {
    slug: "school-branding",
    trustPills: ["UDISE & Board", "Custom RBAC", "Light & Dark"],
    oldWayLabel: "Inconsistent headers & third-party watermarks",
    oldWayStory:
      "When fee receipts, circulars, and report cards each use random fonts and old phone numbers, official school papers look makeshift and confuse parents.",
    goodWayLabel: "Inside ScholoNix Settings & Branding",
    highlightsEyebrow: "Identity & governance",
    highlightsTitle: "One school profile, affiliation details, RBAC matrix, and theme hub",
    highlightsSubtitle:
      "Save your logo, UDISE code, board affiliation, working days, and custom role permissions once so every generated PDF reflects your school cleanly.",
    capabilityTags: ["School Profile", "RBAC Matrix", "Academic Rules", "Audit View"],
    capabilitySnapshots: [
      "Store official logo, affiliation board, govt registration no., UDISE code, and PIN address.",
      "Customize which exact permissions belong to each role—with reset-to-default safety.",
      "Set attendance grace minutes, minimum attendance %, working days, and default grading scale.",
      "Review tenant isolation status, session cookie policy, and recent security audit events.",
    ],
    workflowEyebrow: "One-time setup",
    workflowHeading: "Brand the entire ecosystem in one afternoon",
    workflowSubtitle:
      "Changes to your school logo or address automatically update future receipts, certificates, and report cards.",
    rolesEyebrow: "Admin governance",
    rolesHeading: "Full control for owners, safe boundaries for everyone else",
    rolesSubtitle:
      "Only authorized admins can edit school profile settings, user lifecycle statuses, or RBAC permissions.",
    walkthroughTitle: "Want to see custom branding and RBAC in action?",
    walkthroughSubtitle:
      "Walk through uploading your crest, setting UDISE/board details, and adjusting role permissions live.",
    ctaHeading: "Make every document unmistakably yours",
    ctaSubtext:
      "Run your school's profile, academic defaults, RBAC matrix, and dual Light/Dark themes cleanly.",
    moduleEyebrow: "School settings snapshot",
    moduleHeading: "Identity, academic defaults, custom RBAC & security posture",
    moduleSubtitle:
      "Centralizes everything needed to govern a single campus or multi-branch school group responsibly.",
    previewVariant: "matrix",
    metrics: [
      { value: "UDISE", label: "Indian school fields", note: "Board, Reg No., PIN & Logo" },
      { value: "RBAC", label: "Custom role matrix", note: "Override defaults per school" },
      { value: "Dual UI", label: "Light & Dark mode", note: "Saved preference per user" },
      { value: "Audit", label: "Security posture", note: "Recent config & IP event logs" },
    ],
    chipsTitle: "Exact configuration blocks in School Settings",
    chips: [
      "Official Logo & Crest",
      "Affiliation Board",
      "Govt Registration No.",
      "UDISE Code",
      "Working Days Config",
      "Attendance Grace Minutes",
      "Minimum Attendance %",
      "Default Grading Scale",
      "Role Permissions Matrix",
      "User Account Lifecycle",
      "Session & Security Audit",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Settings → School Profile", action: "Upload crest, board & UDISE details" },
      { surface: "Admin Web", screen: "Settings → Access & RBAC", action: "Tailor role permissions & manage accounts" },
      { surface: "Campus App", screen: "Appearance Settings", action: "Users toggle Light/Dark theme independently" },
    ],
  },

  "multilingual-themes": {
    slug: "multilingual-themes",
    trustPills: ["4 Languages", "Arabic RTL", "2 Mobile Apps"],
    oldWayLabel: "English-only screens locking families out",
    oldWayStory:
      "When parents or school drivers cannot read English notices quickly, fee reminders, homework alerts, and bus timings get delayed until someone translates them.",
    goodWayLabel: "Inside ScholoNix Multilingual Apps",
    highlightsEyebrow: "Campus & driver i18n",
    highlightsTitle: "English, Hindi, Bengali, and Arabic (RTL) built into both mobile apps",
    highlightsSubtitle:
      "Parents, teachers, students, and bus drivers pick their own comfortable language and Light/Dark theme independently on their phone.",
    capabilityTags: ["4 Languages", "True RTL", "Both Apps", "Light & Dark"],
    capabilitySnapshots: [
      "Instant switching between English, Hindi, Bengali, and Arabic without logging out.",
      "Arabic flips alignment, navigation headers, and layouts properly right-to-left (RTL).",
      "Shared across both the Campus App (Parent/Teacher/Student) and the Driver Route App.",
      "Independent per-device Light and Dark mode keeps screens readable outdoors or at night.",
    ],
    workflowEyebrow: "Inclusive rollout",
    workflowHeading: "Zero training needed for regional-language families",
    workflowSubtitle:
      "One tap in app settings transforms labels, alerts, and menus into the language they read every day.",
    rolesEyebrow: "Who benefits most",
    rolesHeading: "Clear communication for parents, grandparents, teachers & drivers",
    rolesSubtitle:
      "Every family member chooses their own language without altering the school office's English admin dashboard.",
    walkthroughTitle: "Serving Hindi, Bengali, or Arabic-speaking families?",
    walkthroughSubtitle:
      "Preview live language switching and RTL layout direction on both ScholoNix mobile apps.",
    ctaHeading: "Let every parent and driver read updates in their own language",
    ctaSubtext:
      "English, Hindi, Bengali, and Arabic (RTL) come ready out of the box—no separate app builds needed.",
    moduleEyebrow: "Built-in language packs",
    moduleHeading: "4 complete app languages with native RTL & dual-theme parity",
    moduleSubtitle:
      "Stored per device so mom can read Bengali, dad can read English, and the school office stays on its preferred setup.",
    previewVariant: "languages",
    languageCards: [
      { code: "EN", nativeName: "English", direction: "LTR", sample: "Today's attendance & notices", apps: "Web · Campus · Driver" },
      { code: "HI", nativeName: "हिन्दी (Hindi)", direction: "LTR", sample: "उपस्थिति, फीस और स्कूल सूचनाएँ", apps: "Campus · Driver" },
      { code: "BN", nativeName: "বাংলা (Bengali)", direction: "LTR", sample: "উপস্থিতি, ফি ও পরীক্ষার ফলাফল", apps: "Campus · Driver" },
      { code: "AR", nativeName: "العربية (Arabic)", direction: "RTL", sample: "الحضور والرسوم وإشعارات المدرسة", apps: "Campus · Driver (RTL)" },
    ],
    metrics: [
      { value: "4 Langs", label: "Built-in locales", note: "EN, HI, BN & AR" },
      { value: "RTL", label: "Arabic mirroring", note: "Proper layout direction flip" },
      { value: "2 Apps", label: "Mobile parity", note: "Campus App & Driver App" },
      { value: "2 Themes", label: "Light & Dark", note: "Per-device preference saved" },
    ],
    chipsTitle: "Supported mobile & portal theme capabilities",
    chips: [
      "English (LTR)",
      "Hindi — हिन्दी",
      "Bengali — বাংলা",
      "Arabic — العربية (RTL)",
      "Per-Device Preference",
      "Light Mode",
      "Dark Mode",
      "Driver App Parity",
      "Campus App Parity",
    ],
    workspaces: [
      { surface: "Campus App", screen: "More → Language & Theme", action: "Switch EN/HI/BN/AR & Light/Dark anytime" },
      { surface: "Driver App", screen: "Settings → Language", action: "Drivers use route & manifest screens natively" },
      { surface: "Admin Web", screen: "Header Theme Toggle", action: "Office staff toggle Light & Dark with WCAG contrast" },
    ],
  },

  "school-store": {
    slug: "school-store",
    trustPills: ["Optional Add-on", "Fee-Head Linked", "PDF Receipts"],
    oldWayLabel: "Loose cash slips during April book rush",
    oldWayStory:
      "Selling uniform bundles, diaries, and textbooks off handwritten coupons outside the main office creates lost proof-of-purchase slips and mismatched cash counts every evening.",
    goodWayLabel: "Inside ScholoNix Store Tracking",
    highlightsEyebrow: "Optional setup",
    highlightsTitle: "Keep uniform sets, book bundles, and receipt logs cleanly separated",
    highlightsSubtitle:
      "Configured honestly as optional fee heads and traceable receipts—never muddying your mandatory monthly tuition reports.",
    capabilityTags: ["Bundle Heads", "Separate Dues", "Student Receipt", "On Request"],
    capabilitySnapshots: [
      "Create optional fee items for uniform kits, textbooks, PE gear, ties, and school diaries.",
      "Keep store collections cleanly separated from core tuition revenue in reports.",
      "Link every verified payment directly to the student profile with a downloadable PDF receipt.",
      "Tailored during onboarding for schools that manage in-house uniform or book distribution.",
    ],
    workflowEyebrow: "Distribution flow",
    workflowHeading: "Organize back-to-school kits in three simple steps",
    workflowSubtitle:
      "Optional configuration—enable it only when your campus distributes books or uniforms directly.",
    rolesEyebrow: "Back-to-school team",
    rolesHeading: "Less confusion at the counter for clerks, accounts, and parents",
    rolesSubtitle:
      "Parents hold a real digital receipt for every bundle while clerks reconcile totals smoothly.",
    walkthroughTitle: "Running an in-house uniform or book counter?",
    walkthroughSubtitle:
      "Ask our team how optional fee heads and receipt workflows fit your April distribution setup.",
    ctaHeading: "Keep April book and uniform collections audit-ready",
    ctaSubtext:
      "Swap loose cash slips for optional fee heads and student-linked PDF receipts.",
    moduleEyebrow: "Honest capability note",
    moduleHeading: "Optional fee-head & receipt tracking (no bloated e-commerce)",
    moduleSubtitle:
      "Built right on top of ScholoNix's transactional fee ledger so collections remain auditable and easy to reconcile.",
    previewVariant: "ledger",
    metrics: [
      { value: "Optional", label: "Onboarding toggle", note: "Turned on only if needed" },
      { value: "Separate", label: "Tuition isolation", note: "Never distorts tuition dues" },
      { value: "PDF", label: "Verified receipt", note: "Linked to student profile" },
      { value: "Paise", label: "Ledger accuracy", note: "Same transactional engine" },
    ],
    chipsTitle: "Typical optional campus bundle heads configured",
    chips: [
      "Textbook Bundle",
      "Summer Uniform Set",
      "Winter Blazer / Kit",
      "PE Uniform & House T-Shirt",
      "School Diary & ID Lanyard",
      "Lab Coat / Apron",
      "Separate Receipt Series",
    ],
    workspaces: [
      { surface: "Admin Web", screen: "Fees → Heads & Assignments", action: "Attach optional bundle heads per student" },
      { surface: "Admin Web", screen: "Fees → Receipts", action: "Issue verified PDF receipt before handover" },
      { surface: "Campus App", screen: "Fees Tab", action: "Parents keep digital proof of purchase" },
    ],
  },

  "question-paper-builder": {
    slug: "question-paper-builder",
    trustPills: ["6 Question Types", "3 Bank Scopes", "4 Set Formats"],
    oldWayLabel: "Blank Word files & lost diagram alignments",
    oldWayStory:
      "Teachers rewrite strong questions from scratch every term because older papers sit buried in personal laptops with shifted math images and broken mark totals.",
    goodWayLabel: "Inside ScholoNix Question Bank",
    highlightsEyebrow: "Department bank",
    highlightsTitle: "Tag questions once and assemble clean mock tests or revision sets fast",
    highlightsSubtitle:
      "Store MCQs, numericals, long answers, diagrams, and answer keys across personal, department, or school-wide banks—with cloning and usage tracking.",
    capabilityTags: ["6 Types", "Smart Filters", "Bank Scopes", "Reuse Tracking"],
    capabilitySnapshots: [
      "Supports MCQ, Short, Long, Numerical, True/False, and Fill-in-the-Blank items cleanly.",
      "Filter by class, subject, chapter topic, Easy/Medium/Hard difficulty, marks, and favorites.",
      "Keep drafts private (MINE), share inside DEPARTMENT, or publish to SCHOOL_BANK.",
      "Attach images to prompts & explanations and see usedInExamsCount before picking repeats.",
    ],
    workflowEyebrow: "Paper assembly",
    workflowHeading: "From tagged question items to ready practice or mock sets",
    workflowSubtitle:
      "Teachers stay 100% in charge of academic accuracy—no hallucinated AI questions, just verified school content.",
    rolesEyebrow: "Academic team",
    rolesHeading: "Shared quality control across subject departments",
    rolesSubtitle:
      "Teachers draft privately, HODs review department sets, and coordinators balance difficulty and total marks.",
    walkthroughTitle: "Building your department's reusable question bank?",
    walkthroughSubtitle:
      "See filtering by difficulty, diagram attachments, set cloning, and usage tracking in a live demo.",
    ctaHeading: "Stop starting every exam paper from a blank page",
    ctaSubtext:
      "Build a searchable, reusable school question bank organized by chapter, marks, and difficulty.",
    moduleEyebrow: "Question Bank schema",
    moduleHeading: "6 question types, 3 difficulty levels, 3 scopes & 4 set types",
    moduleSubtitle:
      "Includes image attachments on both prompts and explanations, answer keys, favorites, cloning, and exam-usage counters.",
    previewVariant: "question-types",
    metrics: [
      { value: "6 Types", label: "Question formats", note: "MCQ, Short, Long, Numerical+" },
      { value: "3 Scopes", label: "Sharing levels", note: "MINE, DEPARTMENT, SCHOOL_BANK" },
      { value: "4 Sets", label: "Output formats", note: "Practice, Mock, Assignment, Revision" },
      { value: "Tracked", label: "Reuse counter", note: "usedInExamsCount per question" },
    ],
    chipsTitle: "Exact enums powered by the Question Bank engine",
    chips: [
      "MCQ (Single / Multi)",
      "SHORT Answer",
      "LONG Answer",
      "NUMERICAL",
      "TRUE_FALSE",
      "FILL_BLANK",
      "Easy / Medium / Hard",
      "Practice Set",
      "Mock Test",
      "Assignment",
      "Revision Set",
      "Prompt & Explanation Images",
    ],
    workspaces: [
      { surface: "Driver App", screen: "Teacher → Question Bank", action: "Add tagged items, favorite & build sets" },
      { surface: "Driver App", screen: "Teacher → Create Set", action: "Assemble timed mock & revision sets" },
      { surface: "Admin Web", screen: "Exams → Assessments", action: "Keep department sets aligned with terms" },
    ],
  },
};

export function getFeatureModuleBlueprint(slug: string): FeatureModuleBlueprint {
  const found = FEATURE_MODULE_BLUEPRINTS[slug];
  if (!found) {
    throw new Error(`Missing FeatureModuleBlueprint for slug: ${slug}`);
  }
  return found;
}
