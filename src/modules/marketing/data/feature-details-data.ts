export type FeatureIconName =
  | "user-plus"
  | "scan-line"
  | "clipboard-check"
  | "award"
  | "receipt"
  | "calendar-range"
  | "wallet"
  | "banknote"
  | "calendar-clock"
  | "book-open"
  | "notebook-pen"
  | "heart-handshake"
  | "id-card"
  | "palette"
  | "languages"
  | "shopping-bag"
  | "file-question";

export interface FeatureDetailFaq {
  question: string;
  answer: string;
}

export interface FeatureDetailItem {
  slug: string;
  order: string;
  category: string;
  availabilityLabel: "Included" | "Configurable" | "Optional Add-on";
  title: string;
  shortDesc: string;
  image: string;
  imageAlt: string;
  icon: FeatureIconName;
  seoTitle: string;
  metaDescription: string;
  keywords: string[];
  heroEyebrow: string;
  heroHeading: string;
  heroSummary: string;
  problemTitle: string;
  problemStory: string;
  howItHelps: Array<{
    title: string;
    detail: string;
  }>;
  dailySteps: Array<{
    step: string;
    title: string;
    text: string;
  }>;
  whoUsesIt: Array<{
    role: string;
    benefit: string;
  }>;
  checklist: string[];
  faqs: FeatureDetailFaq[];
  relatedSlugs: [string, string, string];
}

export const SINGLE_STOP_FEATURES: FeatureDetailItem[] = [
  {
    slug: "admissions",
    order: "01",
    category: "Enrollment",
    availabilityLabel: "Included",
    title: "Admissions & Enrollment",
    shortDesc:
      "Track parent enquiries, collect documents, and move approved students into a class without re-typing details.",
    image: "/images/features/admissions.webp",
    imageAlt:
      "Illustration of a smiling student beside an admissions application checklist and profile cards",
    icon: "user-plus",
    seoTitle: "School Admissions & Enrollment Software | ScholoNix",
    metaDescription:
      "Handle school enquiries, document checks, follow-ups, and final student enrollment in one place. Built for Indian K-12 schools on ScholoNix.",
    keywords: [
      "school admission software",
      "online school enrollment india",
      "admission enquiry tracker",
      "student onboarding system",
    ],
    heroEyebrow: "Admissions Desk",
    heroHeading: "Keep every admission enquiry organized from first call to roll number.",
    heroSummary:
      "During admission season, front-desk staff juggle walk-in forms, phone calls, and WhatsApp photos of birth certificates. ScholoNix keeps each applicant in one neat list so nothing slips through the cracks.",
    problemTitle: "Why paper admission folders slow your desk down",
    problemStory:
      "Most schools keep enquiries in one register, verified documents in a folder, and admitted students in a spreadsheet. By the time a parent calls to check their child's status, someone has to flip through three different files and still re-type the child's name when creating the final student record.",
    howItHelps: [
      {
        title: "One list for enquiries and follow-ups",
        detail:
          "Record parent contact details, preferred class, and visit notes in seconds. Filter who needs a callback today and who is waiting for review.",
      },
      {
        title: "Clear document checklist",
        detail:
          "See at a glance whether the birth certificate, transfer certificate, address proof, and student photo have been checked.",
      },
      {
        title: "Direct conversion to student profile",
        detail:
          "Once approved, move the applicant straight into a class and section with guardian links intact—no copying the same details twice.",
      },
      {
        title: "Seat availability by class",
        detail:
          "Principals can review open enquiries next to current section strength before approving the next batch of offers.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Log the enquiry",
        text: "Front-desk staff add the student's name, class applied for, and parent phone number during a call or campus visit.",
      },
      {
        step: "Step 2",
        title: "Verify documents & approve",
        text: "Mark required documents checked, record remarks from the interaction, and update status from review to approved.",
      },
      {
        step: "Step 3",
        title: "Enroll into a section",
        text: "Assign the class, section, and admission number so teachers, attendance, and fee desks can see the student right away.",
      },
    ],
    whoUsesIt: [
      {
        role: "Front-desk counselors",
        benefit: "Stop hunting through call diaries to find who needs a reminder.",
      },
      {
        role: "School principals",
        benefit: "Watch seat fill rates and pending approvals across every class.",
      },
      {
        role: "Accountants",
        benefit: "Start fee setup as soon as a student's admission is confirmed.",
      },
    ],
    checklist: [
      "Enquiry, review, approved, and enrolled stages",
      "Guardian details attached directly to each record",
      "Document verification tracking per applicant",
      "Strict school-level privacy powered by PostgreSQL RLS",
    ],
    faqs: [
      {
        question: "Do we have to re-type student details after approving an admission?",
        answer:
          "No. Once an application is approved, the same record converts into an enrolled student profile with guardian contacts preserved.",
      },
      {
        question: "Can more than one staff member work on admissions at the same time?",
        answer:
          "Yes. Role permissions let counselors log enquiries while the principal or office head handles approvals.",
      },
      {
        question: "Is applicant data kept private from other schools?",
        answer:
          "Yes. Every school's records stay isolated inside its own tenant boundary so no other institution can view your enquiries or documents.",
      },
    ],
    relatedSlugs: ["fee-structures", "id-cards", "classes-subjects"],
  },
  {
    slug: "attendance",
    order: "02",
    category: "Daily Ops",
    availabilityLabel: "Included",
    title: "Attendance Tracking",
    shortDesc:
      "Take class-wise student and staff roll call in seconds, spot repeated absences early, and view clean monthly logs.",
    image: "/images/features/attendance.webp",
    imageAlt:
      "Illustration of a smiling student holding a notebook alongside student attendance and ID card scanning graphics",
    icon: "scan-line",
    seoTitle: "School Attendance Tracking Software | ScholoNix",
    metaDescription:
      "Record daily student and staff attendance fast, track monthly percentages, and keep parents updated. Optional card-scanning setup available on request.",
    keywords: [
      "school attendance app",
      "daily student attendance software",
      "staff attendance tracking",
      "cbse attendance register software",
    ],
    heroEyebrow: "Morning Roll Call",
    heroHeading: "Finish daily attendance before the first bell settles.",
    heroSummary:
      "Teachers should spend the opening minutes of class greeting students, not reading down long paper registers and copying totals every month. Mark present, absent, or late cleanly from desktop or mobile.",
    problemTitle: "Where monthly register totals go wrong",
    problemStory:
      "When attendance lives on paper, mistakes pile up silently—a missed tick, a half-day correction forgotten in the staff room, or two hours spent adding up rows right before report card printing. By the time a teacher notices a student has missed six days in a row, the term is already halfway done.",
    howItHelps: [
      {
        title: "Quick class-wise marking",
        detail:
          "Open your section, mark exceptions instead of ticking every single name, and save the register in under a minute.",
      },
      {
        title: "Student and staff logs in one place",
        detail:
          "Track daily classroom attendance alongside staff presence and approved leave records.",
      },
      {
        title: "Correction trail you can trust",
        detail:
          "Authorized updates record who changed an entry and why, preventing accidental overwrites.",
      },
      {
        title: "Optional card-scanning workflow",
        detail:
          "Schools that want ID card scanning at the gate can configure scanner workflows as an optional campus setup with our onboarding team.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Pick class and section",
        text: "Class teachers see their assigned roster automatically on web or the ScholoNix Campus app.",
      },
      {
        step: "Step 2",
        title: "Mark absentees or late arrivals",
        text: "Save daily status with optional notes for medical leave or excused events.",
      },
      {
        step: "Step 3",
        title: "Review monthly percentages",
        text: "Attendance totals stay ready for principals, parents, and end-of-term report cards.",
      },
    ],
    whoUsesIt: [
      {
        role: "Class teachers",
        benefit: "Stop recounting paper registers at the end of every month.",
      },
      {
        role: "Principals",
        benefit: "Spot classes that have not marked attendance yet by 9:00 AM.",
      },
      {
        role: "Parents",
        benefit: "Check their child's attendance history from their phone anytime.",
      },
    ],
    checklist: [
      "Fast web and mobile daily roll call",
      "Student and staff attendance history",
      "Automatic percentage calculation for report cards",
      "Optional ID card scanning integration setup",
    ],
    faqs: [
      {
        question: "Does ScholoNix include physical card scanner hardware?",
        answer:
          "Daily web and mobile attendance is included directly. Schools wanting gate card-scanning hardware can contact our team to check compatible scanner setups.",
      },
      {
        question: "Can a teacher correct an attendance mark saved by mistake?",
        answer:
          "Yes. Within school permission rules, staff can submit or apply corrections with a clear audit note.",
      },
      {
        question: "Do attendance percentages carry over to report cards?",
        answer:
          "Yes. Saved attendance records can be pulled straight into term report card summaries.",
      },
    ],
    relatedSlugs: ["id-cards", "report-cards-certificates", "timetable"],
  },
  {
    slug: "examinations",
    order: "03",
    category: "Academics",
    availabilityLabel: "Included",
    title: "Examinations & Class Tests",
    shortDesc:
      "Plan term exams and unit tests, enter marks smoothly, and let grade calculations happen accurately in the background.",
    image: "/images/features/examinations.webp",
    imageAlt:
      "Illustration of a smiling graduate surrounded by icons for examinations, class tests, grades, and achievements",
    icon: "clipboard-check",
    seoTitle: "School Examination & Marks Management Software | ScholoNix",
    metaDescription:
      "Schedule school exams and class tests, enter marks with validation, calculate grades automatically, and publish results on your chosen date.",
    keywords: [
      "school exam management software",
      "marks entry system for schools",
      "class test tracker",
      "cbse icse grading software",
    ],
    heroEyebrow: "Exam Cell",
    heroHeading: "Run unit tests and annual exams without late-night spreadsheet fixes.",
    heroSummary:
      "Whether it is a Friday class test or a board-style final exam, ScholoNix keeps exam plans, subject maximums, marks entry, and grade scales organized for every teacher in your school.",
    problemTitle: "Exam week gets messy when marks sit in separate files",
    problemStory:
      "Collecting marks from twelve teachers on email or pendrives means broken formulas, missing roll numbers, and someone accidentally typing 98 out of 80. By result day, the exam coordinator is exhausted just checking totals.",
    howItHelps: [
      {
        title: "Structured term and test schedules",
        detail:
          "Set up unit tests, half-yearly exams, finals, and internal assessments with clear weightage rules.",
      },
      {
        title: "Marks entry with built-in guardrails",
        detail:
          "Teachers enter marks straight against their assigned subject roster, with validation catching entries above max marks.",
      },
      {
        title: "Custom grading schemes",
        detail:
          "Configure letter grades, pass thresholds, and remarks suited to CBSE, ICSE, IB, Cambridge, or State Board rules.",
      },
      {
        title: "Controlled result publishing",
        detail:
          "Keep results hidden while checking totals, then publish on your school's chosen date so parents and students view them together.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Create the exam plan",
        text: "Define terms, classes, subjects, maximum marks, and grading bands once for the cycle.",
      },
      {
        step: "Step 2",
        title: "Teachers enter marks",
        text: "Subject teachers fill marks quickly from their own login while admins track completion status.",
      },
      {
        step: "Step 3",
        title: "Review & publish",
        text: "Verify entries, lock scores, and schedule report card release when everything is checked.",
      },
    ],
    whoUsesIt: [
      {
        role: "Exam coordinators",
        benefit: "See which subjects are submitted and which still need marks.",
      },
      {
        role: "Subject teachers",
        benefit: "Enter scores once without emailing Excel files back and forth.",
      },
      {
        role: "Parents & students",
        benefit: "Read published test scores and term results clearly on mobile.",
      },
    ],
    checklist: [
      "Unit tests, term exams, and assessment plans",
      "Validation against maximum and absent marks",
      "Flexible board-ready grade calculation rules",
      "Scheduled publication with lock controls",
    ],
    faqs: [
      {
        question: "Can our school use our own grading scale?",
        answer:
          "Yes. You can configure grade boundaries and pass marks to match your board or internal policy.",
      },
      {
        question: "Will parents see marks while teachers are still typing them?",
        answer:
          "No. Results stay private inside the staff portal until an authorized admin publishes them.",
      },
      {
        question: "Does marks entry connect directly to report cards?",
        answer:
          "Yes. As soon as marks are saved, they feed straight into your selected report card theme for PDF generation.",
      },
    ],
    relatedSlugs: ["report-cards-certificates", "question-paper-builder", "behavior-skills"],
  },
  {
    slug: "report-cards-certificates",
    order: "04",
    category: "Results Studio",
    availabilityLabel: "Included",
    title: "Report Cards & Certificates",
    shortDesc:
      "Pick from 12 customizable themes, auto-add your school logo, render PDFs in the background, and download a full class in one go.",
    image: "/images/features/report-cards-certificates.webp",
    imageAlt:
      "Monochrome illustration of a presenter gesturing beside a certificate layout and vector design tool icons",
    icon: "award",
    seoTitle: "12-Theme School Report Card Generator | ScholoNix",
    metaDescription:
      "Design school-branded report cards using 12 customizable themes. Automatic background PDF generation, print-ready view, and one-click bulk class downloads.",
    keywords: [
      "school report card generator",
      "bulk report card pdf download",
      "cbse report card templates",
      "customizable marksheet software",
    ],
    heroEyebrow: "12-Theme Studio",
    heroHeading: "Branded report cards that build themselves while teachers enter marks.",
    heroSummary:
      "Result week does not need three days of mail-merge formatting. Choose one of 12 clean themes, drop in your school crest and signature details once, and ScholoNix renders sharp PDFs in the background for every student.",
    problemTitle: "Formatting 400 marksheets by hand wastes an entire week",
    problemStory:
      "A tiny typo in a student's name or a margin shift in Word forces staff to export dozens of PDFs again. Parents end up receiving blurry photos on chat instead of a clean document they can print and keep.",
    howItHelps: [
      {
        title: "12 ready-to-customize themes",
        detail:
          "Authorized admins and teachers can preview and pick a card layout that matches your school's colors and academic style.",
      },
      {
        title: "Automatic school and student details",
        detail:
          "Your school logo, name, address, session, student photo, roll number, and guardian details fill in automatically.",
      },
      {
        title: "Background PDF rendering",
        detail:
          "Report cards generate quietly behind the scenes as marks are completed so downloads feel instant on publish day.",
      },
      {
        title: "Bulk class download & print",
        detail:
          "Download an entire class bundle together, print single copies straight from the browser, or let parents save theirs in the Campus app.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Select your theme",
        text: "Preview the 12 report card layouts and save the default theme for your school or exam cycle.",
      },
      {
        step: "Step 2",
        title: "Let marks trigger PDFs",
        text: "As teachers complete marks entry, PDFs render in the background ready for review.",
      },
      {
        step: "Step 3",
        title: "Publish or bulk export",
        text: "Print or download the whole class at once, and release individual cards to families on publish day.",
      },
    ],
    whoUsesIt: [
      {
        role: "School admins & principals",
        benefit: "Keep every class's marksheet looking uniform and officially branded.",
      },
      {
        role: "Teachers",
        benefit: "Print neat PTM handouts or download a whole section in one click.",
      },
      {
        role: "Parents & students",
        benefit: "Download crisp official PDFs right from the mobile app whenever needed.",
      },
    ],
    checklist: [
      "12 customizable report card templates",
      "Auto-populated school logo, crest & student profile",
      "Background PDF generation & scheduled publish",
      "Single print view plus bulk full-class download",
    ],
    faqs: [
      {
        question: "Can we change the report card design for different exams?",
        answer:
          "Yes. Authorized admins can preview and switch between any of the 12 available themes before publishing.",
      },
      {
        question: "Can a teacher download all students' cards for one class together?",
        answer:
          "Yes. Bulk class download lets staff grab the entire section without opening student profiles one by one.",
      },
      {
        question: "Where do parents download published report cards?",
        answer:
          "Once published, parents and students see a direct download button inside the ScholoNix Campus app and web portal.",
      },
    ],
    relatedSlugs: ["examinations", "school-branding", "behavior-skills"],
  },
  {
    slug: "fee-management",
    order: "05",
    category: "Finance",
    availabilityLabel: "Included",
    title: "Fee Management & Receipts",
    shortDesc:
      "Record payments accurately, monitor pending dues, and issue instant downloadable PDF receipts to parents.",
    image: "/images/features/fee-management.webp",
    imageAlt:
      "Illustration of a smiling graduate next to fee invoice, payment receipt, and coin icons",
    icon: "receipt",
    seoTitle: "School Fee Management & Auto PDF Receipt Software | ScholoNix",
    metaDescription:
      "Collect school fees, track pending dues accurately, and deliver verified PDF fee receipts automatically through web and mobile apps.",
    keywords: [
      "school fee management software",
      "automatic fee receipt pdf",
      "pending school fees tracker",
      "fee collection system india",
    ],
    heroEyebrow: "Fee Counter",
    heroHeading: "Every verified fee payment creates a clean PDF receipt automatically.",
    heroSummary:
      "No more carbon-copy receipt books running out during quarterly deadlines. ScholoNix uses exact arithmetic for fee entries, keeps a transparent payment history, and lets parents download their receipt right from their phone.",
    problemTitle: "Chasing missing receipts wastes everyone's morning",
    problemStory:
      "Parents call in March asking for a duplicate receipt for tax filings. Staff spend twenty minutes looking up a transaction number, typing out a new document, and stamping it by hand.",
    howItHelps: [
      {
        title: "Automatic PDF receipt generation",
        detail:
          "As soon as a payment is recorded and verified, a neat branded PDF receipt is prepared and cached for fast download.",
      },
      {
        title: "Exact decimal & minor-unit math",
        detail:
          "Financial records avoid rounding drift so totals, partial payments, concessions, and refunds always reconcile accurately.",
      },
      {
        title: "Clear pending dues list",
        detail:
          "Filter unpaid or partially paid invoices by class, term, or student without exporting to spreadsheets.",
      },
      {
        title: "Full audit history",
        detail:
          "Every payment, concession, or refund carries a timestamp and staff actor so trustees can audit books confidently.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Select student & invoice",
        text: "Cashiers see exact outstanding installments, late rules, and approved concessions immediately.",
      },
      {
        step: "Step 2",
        title: "Record & verify payment",
        text: "Transactions save atomically so duplicate submissions cannot double-charge an invoice.",
      },
      {
        step: "Step 3",
        title: "Receipt ready on web & app",
        text: "Download or print immediately at the desk, while parents access the same PDF anytime on mobile.",
      },
    ],
    whoUsesIt: [
      {
        role: "Fee clerks & accountants",
        benefit: "Issue verified receipts in seconds and close daily cash totals cleanly.",
      },
      {
        role: "School owners & trustees",
        benefit: "Track real collection numbers and pending dues without delay.",
      },
      {
        role: "Parents",
        benefit: "Download past receipts anytime for tax or office reimbursement.",
      },
    ],
    checklist: [
      "Transactional, idempotent payment recording",
      "Automatic downloadable PDF fee receipts",
      "Concessions, partial payments & refund tracking",
      "Tamper-resistant audit trail for finance actions",
    ],
    faqs: [
      {
        question: "Can parents download old receipts from previous months?",
        answer:
          "Yes. Verified receipts stay attached to the student's fee history for quick download whenever needed.",
      },
      {
        question: "What if a clerk accidentally clicks Submit twice?",
        answer:
          "Payment actions are built to be idempotent and transactional, protecting the ledger from duplicate entries.",
      },
      {
        question: "Can we handle fee concessions or sibling discounts?",
        answer:
          "Yes. Authorized staff can apply documented concessions before collecting payment so totals stay clear.",
      },
    ],
    relatedSlugs: ["fee-structures", "accounts", "admissions"],
  },
  {
    slug: "fee-structures",
    order: "06",
    category: "Finance",
    availabilityLabel: "Included",
    title: "Flexible Fee Structures",
    shortDesc:
      "Build monthly, quarterly, annual, or custom term fee plans for each class with transport and optional heads.",
    image: "/images/features/fee-structures.webp",
    imageAlt:
      "Illustration of a smiling graduate beside Monthly Fixed and Custom Terms fee structure cards",
    icon: "calendar-range",
    seoTitle: "Flexible School Fee Structure & Plan Builder | ScholoNix",
    metaDescription:
      "Create monthly, term-wise, or custom school fee plans per class with tuition, lab, exam, and optional transport fee heads.",
    keywords: [
      "school fee structure software",
      "monthly quarterly school fees",
      "custom fee plan builder",
      "school installment management",
    ],
    heroEyebrow: "Fee Planning",
    heroHeading: "Set up fee plans that match how your school actually bills.",
    heroSummary:
      "Primary classes pay monthly, senior wings pay quarterly, and new admissions have a one-time development fee. Instead of forcing one rigid template, build clean plans for every group once per academic year.",
    problemTitle: "One-size-fits-all fee sheets create endless exceptions",
    problemStory:
      "When software cannot handle mixed installments or mid-year joiners, staff maintain sticky notes telling them who gets a waiver or skips transport charges. That guarantees confusion by Term 2.",
    howItHelps: [
      {
        title: "Monthly, term, or custom schedules",
        detail:
          "Assign recurring tuition cycles alongside one-time admission, lab, or annual activity charges.",
      },
      {
        title: "Class-specific fee heads",
        detail:
          "Separate Nursery from Class 12 science lab charges without cluttering every invoice.",
      },
      {
        title: "Optional add-ons and waivers",
        detail:
          "Attach bus routes or scholarship concessions cleanly per student instead of editing base rates.",
      },
      {
        title: "Session rollover friendly",
        detail:
          "Keep past academic year plans locked while preparing the next year's updated structure.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Define fee heads",
        text: "Create categories like Tuition, Exam, Lab, Library, and Transport.",
      },
      {
        step: "Step 2",
        title: "Set due dates & amounts",
        text: "Pick monthly fixed or custom term installments for each class group.",
      },
      {
        step: "Step 3",
        title: "Generate invoices cleanly",
        text: "Invoices pull the exact amounts automatically with concessions applied.",
      },
    ],
    whoUsesIt: [
      {
        role: "Accounts heads",
        benefit: "Configure complex annual fee schedules in minutes instead of hours.",
      },
      {
        role: "Trustees",
        benefit: "Standardize fee policies cleanly across grades and branches.",
      },
      {
        role: "Parents",
        benefit: "See clear line-by-line breakdowns before making a payment.",
      },
    ],
    checklist: [
      "Monthly fixed, quarterly, and custom term plans",
      "Per-class and per-wing fee head setup",
      "Optional transport & concession attachments",
      "Locked history per academic session",
    ],
    faqs: [
      {
        question: "Can different classes have different fee cycles?",
        answer:
          "Yes. You can assign a monthly plan to one wing and a quarterly or custom term plan to another.",
      },
      {
        question: "Do fee structure changes overwrite last year's receipts?",
        answer:
          "No. Already issued invoices and verified receipts remain unchanged for accurate audits.",
      },
      {
        question: "Can we include optional charges like bus fees only for riders?",
        answer:
          "Yes. Optional charges apply only to assigned students.",
      },
    ],
    relatedSlugs: ["fee-management", "accounts", "admissions"],
  },
  {
    slug: "accounts",
    order: "07",
    category: "Finance",
    availabilityLabel: "Included",
    title: "Accounts & Ledgers",
    shortDesc:
      "Review school collections, pending balances, concessions, and export-ready summaries without juggling loose sheets.",
    image: "/images/features/accounts.webp",
    imageAlt:
      "Illustration of a smiling graduate beside financial charts, accounts badge, and payment summary cards",
    icon: "wallet",
    seoTitle: "School Accounts & Fee Ledger Management | ScholoNix",
    metaDescription:
      "Track daily school fee collections, pending balances, refunds, and financial audit logs with accurate arithmetic inside ScholoNix.",
    keywords: [
      "school accounts software",
      "school fee ledger india",
      "education finance reporting",
      "school payment reconciliation",
    ],
    heroEyebrow: "Accounts Office",
    heroHeading: "Clear daily numbers your principal and auditor can actually agree on.",
    heroSummary:
      "At closing time, accountants should not have to add up torn stubs and check bank alerts against three spreadsheets. ScholoNix ties every invoice, receipt, concession, and refund into one traceable ledger.",
    problemTitle: "Unlinked entries make term-end audits stressful",
    problemStory:
      "When fee receipts are made in one tool and expenses or refunds noted in another, reconciling a ₹2,000 mismatch can eat an entire Saturday.",
    howItHelps: [
      {
        title: "Daily & monthly collection summaries",
        detail:
          "See totals broken down by payment mode, class, and fee head in real time.",
      },
      {
        title: "Exact math with zero float drift",
        detail:
          "All financial storage and calculations rely on exact decimal/minor-unit arithmetic.",
      },
      {
        title: "Traceable adjustments",
        detail:
          "Waivers, reversals, and refunds are logged separately rather than erasing original payment records.",
      },
      {
        title: "Role-restricted visibility",
        detail:
          "Only authorized finance roles, principals, or owners can view sensitive revenue reports.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Check today's ledger",
        text: "Review verified receipts grouped by cash, UPI, bank transfer, or online mode.",
      },
      {
        step: "Step 2",
        title: "Track overdue aging",
        text: "Spot which classes carry the highest pending dues before exam reminders go out.",
      },
      {
        step: "Step 3",
        title: "Share clean summaries",
        text: "Prepare clear reports for monthly management meetings or annual audits.",
      },
    ],
    whoUsesIt: [
      {
        role: "Accountants",
        benefit: "Close each working day with balanced, traceable payment totals.",
      },
      {
        role: "School owners",
        benefit: "Check live collections and outstanding dues from anywhere.",
      },
      {
        role: "Auditors",
        benefit: "Inspect immutable transaction timestamps and actor logs.",
      },
    ],
    checklist: [
      "Reconciled invoices, receipts & refund records",
      "Pending dues breakdown by class and term",
      "Immutable audit history on finance edits",
      "Role-gated access for sensitive financial totals",
    ],
    faqs: [
      {
        question: "Are edited or reversed entries silently deleted?",
        answer:
          "No. Reversals and refunds remain recorded in the audit trail so your books stay transparent.",
      },
      {
        question: "Can teachers view total school revenue?",
        answer:
          "No. Strict role-based permissions restrict financial ledgers to authorized accounts and leadership roles.",
      },
      {
        question: "How does ScholoNix handle rounding accuracy?",
        answer:
          "Financial values use exact minor-unit/decimal arithmetic to keep totals consistent across receipts and summaries.",
      },
    ],
    relatedSlugs: ["fee-management", "fee-structures", "staff-payroll"],
  },
  {
    slug: "staff-payroll",
    order: "08",
    category: "HR & Staff",
    availabilityLabel: "Configurable",
    title: "Staff & Payroll Records",
    shortDesc:
      "Manage teacher profiles, departments, leave requests, duty rosters, and salary status in one structured HR workspace.",
    image: "/images/features/staff-payroll.webp",
    imageAlt:
      "Illustration of a cheerful professional beside a Salary Paid badge, security lock, and payroll report icons",
    icon: "banknote",
    seoTitle: "School Staff Management & Payroll Tracking | ScholoNix",
    metaDescription:
      "Organize school staff directories, leave approvals, duty rosters, role permissions, and salary status records cleanly in ScholoNix.",
    keywords: [
      "school staff management software",
      "teacher leave management system",
      "school hr and payroll tracker",
      "employee salary record school erp",
    ],
    heroEyebrow: "Staff & HR",
    heroHeading: "Keep teacher records, leaves, and salary runs neat every month.",
    heroSummary:
      "Schools depend on teachers, admin staff, lab assistants, and drivers. Keeping joining documents, leave approvals, duty rosters, and salary disbursement status together saves hours at month-end.",
    problemTitle: "Scattered HR files slow down approvals and payouts",
    problemStory:
      "Leave applications arrive as crumpled notes or late-night texts, substitute duties are assigned verbally, and calculating monthly attendance deductions takes an extra day before salary day.",
    howItHelps: [
      {
        title: "Central staff directory & profiles",
        detail:
          "Store designations, departments, contact numbers, and assigned role permissions safely.",
      },
      {
        title: "Digital leave requests & approvals",
        detail:
          "Teachers submit leave requests from their portal while principals review and approve with clear history.",
      },
      {
        title: "Duty rosters & responsibilities",
        detail:
          "Coordinate exam invigilation, floor supervision, and department roles visibly.",
      },
      {
        title: "Salary status & payout logs",
        detail:
          "Record monthly payout status and payroll summaries cleanly with role-restricted access.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Onboard staff profile",
        text: "Add department, designation, subjects, and portal access permissions.",
      },
      {
        step: "Step 2",
        title: "Track attendance & leaves",
        text: "Approve leave requests digitally so substitute coverage stays visible.",
      },
      {
        step: "Step 3",
        title: "Review monthly salary logs",
        text: "Keep finalized salary payout status organized and restricted to authorized admins.",
      },
    ],
    whoUsesIt: [
      {
        role: "Principals",
        benefit: "Approve leaves quickly and see who is covering each class.",
      },
      {
        role: "HR & office admins",
        benefit: "Keep staff records, documents, and payout statuses easy to look up.",
      },
      {
        role: "Teachers",
        benefit: "Submit leave requests and check approval status from their phone.",
      },
    ],
    checklist: [
      "Staff directory, profiles & role matrix",
      "Digital teacher leave approval workflow",
      "Duty roster & department assignment",
      "Restricted payroll status & record keeping",
    ],
    faqs: [
      {
        question: "Can teachers see other staff members' salary details?",
        answer:
          "Never. Payroll records are locked behind admin and finance permissions.",
      },
      {
        question: "Does ScholoNix support teacher leave tracking?",
        answer:
          "Yes. Teachers can request leave and authorized admins can approve or reject with notes.",
      },
      {
        question: "Can we store different staff types like drivers and accountants?",
        answer:
          "Yes. Assign custom roles so each person sees only the tools meant for their job.",
      },
    ],
    relatedSlugs: ["timetable", "attendance", "accounts"],
  },
  {
    slug: "timetable",
    order: "09",
    category: "Academics",
    availabilityLabel: "Included",
    title: "Smart Timetables",
    shortDesc:
      "Build class, teacher, subject, and room schedules while avoiding double-bookings across periods.",
    image: "/images/features/timetable.webp",
    imageAlt:
      "Illustration of a graduate using a laptop flanked by Monday and Tuesday period timetable schedule cards",
    icon: "calendar-clock",
    seoTitle: "Conflict-Aware School Timetable Software | ScholoNix",
    metaDescription:
      "Create weekly class and teacher timetables without double-booked periods or room clashes. Easy to view on web and mobile.",
    keywords: [
      "school timetable generator",
      "teacher schedule planner software",
      "period scheduling conflict checker",
      "class timetable app",
    ],
    heroEyebrow: "Scheduling",
    heroHeading: "Spot teacher and room clashes before Monday morning assembly.",
    heroSummary:
      "Editing one period in Excel shouldn't accidentally put the same science teacher in Class 8-A and Class 10-B at 9:30 AM. ScholoNix helps you build structured period grids that stay clear for both staff and students.",
    problemTitle: "Manual timetable charts break the moment one teacher shifts",
    problemStory:
      "Academic coordinators spend days with colored markers only to discover two rooms overlap on Thursday. Then updated paper sheets take a week to reach every classroom notice board.",
    howItHelps: [
      {
        title: "Day and period matrix",
        detail:
          "Map subjects, teachers, rooms, and break slots neatly for every class and section.",
      },
      {
        title: "Conflict awareness",
        detail:
          "Catch overlapping teacher or room assignments while putting the schedule together.",
      },
      {
        title: "Personal view for teachers & students",
        detail:
          "Teachers see their own daily periods immediately, and students see their class schedule in the Campus app.",
      },
      {
        title: "Simple mid-term adjustments",
        detail:
          "Update a single period when rooms change without reprinting the entire school binder.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Define period slots",
        text: "Set start times, end times, assembly slots, and lunch breaks once.",
      },
      {
        step: "Step 2",
        title: "Assign subjects & teachers",
        text: "Place each class's weekly periods while checking for teacher or room overlaps.",
      },
      {
        step: "Step 3",
        title: "Share with the campus",
        text: "Published schedules show up immediately inside staff and student portals.",
      },
    ],
    whoUsesIt: [
      {
        role: "Academic coordinators",
        benefit: "Draft balanced schedules with fewer manual double-checks.",
      },
      {
        role: "Teachers",
        benefit: "Check next period, class, and room from mobile in two seconds.",
      },
      {
        role: "Students & parents",
        benefit: "Pack the right books every evening by checking tomorrow's classes.",
      },
    ],
    checklist: [
      "Class, section, teacher & room period slots",
      "Conflict-aware assignment checks",
      "Instant view inside Teacher & Student portals",
      "Easy updates when faculty shifts mid-term",
    ],
    faqs: [
      {
        question: "Can different grades have different bell timings?",
        answer:
          "Yes. Primary and senior wings can use separate period configurations where needed.",
      },
      {
        question: "If a period changes, do students have to wait for a new PDF?",
        answer:
          "No. Once updated and saved, the latest timetable reflects directly in the portal and mobile app.",
      },
      {
        question: "Does it prevent putting the same teacher in two rooms at once?",
        answer:
          "ScholoNix is designed around conflict-aware scheduling so overlapping assignments are flagged early.",
      },
    ],
    relatedSlugs: ["classes-subjects", "staff-payroll", "attendance"],
  },
  {
    slug: "classes-subjects",
    order: "10",
    category: "Academics",
    availabilityLabel: "Included",
    title: "Classes, Subjects & Syllabus",
    shortDesc:
      "Organize academic years, classes, sections, subjects, teacher mappings, and end-of-year promotions smoothly.",
    image: "/images/features/classes-subjects.webp",
    imageAlt:
      "Illustration of a calm graduate meditating with a laptop beside a Class 2 subjects and exam marks summary card",
    icon: "book-open",
    seoTitle: "School Class, Section & Subject Management | ScholoNix",
    metaDescription:
      "Model academic years, classes, sections, subjects, curriculum topics, and annual student promotions cleanly inside ScholoNix.",
    keywords: [
      "school academic management software",
      "class and section management",
      "syllabus tracker for schools",
      "student promotion software",
    ],
    heroEyebrow: "Academic Structure",
    heroHeading: "One clean structure linking every class, subject, and academic year.",
    heroSummary:
      "When classes, sections, and subjects are set up cleanly at the start of the year, everything else—attendance, timetables, homework, marks, and promotions—lines up automatically without duplicate lists.",
    problemTitle: "Messy year-end transitions create duplicate student data",
    problemStory:
      "Many schools end up with students stuck in old classes, mismatched subject names like 'Math' vs 'Maths', and broken term archives whenever a new session starts in April.",
    howItHelps: [
      {
        title: "Academic year & term separation",
        detail:
          "Keep current session data active while preserving previous years cleanly for reference.",
      },
      {
        title: "Classes, sections & subject mapping",
        detail:
          "Assign class teachers, subject teachers, and elective groups per section clearly.",
      },
      {
        title: "Structured syllabus view",
        detail:
          "Connect subjects straight to study materials, question banks, and term assessments.",
      },
      {
        title: "Guided annual promotions",
        detail:
          "Promote passing students to the next grade cleanly without losing their past report cards or fee history.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Create academic session",
        text: "Set active session dates and terms for your school calendar.",
      },
      {
        step: "Step 2",
        title: "Map classes & teachers",
        text: "Attach sections, core or elective subjects, and assigned faculty.",
      },
      {
        step: "Step 3",
        title: "Promote cleanly at year end",
        text: "Move cohorts into their new classes while keeping archived history intact.",
      },
    ],
    whoUsesIt: [
      {
        role: "Principals & coordinators",
        benefit: "Keep naming, teacher assignments, and curriculum clean across wings.",
      },
      {
        role: "Teachers",
        benefit: "Log in and immediately see only their assigned classes and subjects.",
      },
      {
        role: "Office staff",
        benefit: "Promote hundreds of students into the next year in minutes.",
      },
    ],
    checklist: [
      "Academic year and multi-term modeling",
      "Class, section & elective subject mapping",
      "Direct link to exams, attendance & materials",
      "History-preserving student promotion workflow",
    ],
    faqs: [
      {
        question: "Will promoting students erase their old report cards?",
        answer:
          "No. Prior academic years stay archived so old results and records remain available.",
      },
      {
        question: "Can we set up both core and optional subjects?",
        answer:
          "Yes. Map mandatory and optional subjects per class or section cleanly.",
      },
      {
        question: "Can a teacher handle multiple classes and subjects?",
        answer:
          "Yes. Assign a single teacher to any combination of sections and subjects they teach.",
      },
    ],
    relatedSlugs: ["timetable", "homework-materials", "examinations"],
  },
  {
    slug: "homework-materials",
    order: "11",
    category: "Learning",
    availabilityLabel: "Included",
    title: "Homework & Study Materials",
    shortDesc:
      "Share daily homework checklists, PDF notes, worksheets, Office files, ZIPs up to 100 MB, and curated YouTube lessons.",
    image: "/images/features/homework-materials.webp",
    imageAlt:
      "Illustration of a purple homework checklist with pencil and calendar reminder icons",
    icon: "notebook-pen",
    seoTitle: "School Homework & Study Material Sharing App | ScholoNix",
    metaDescription:
      "Share class-wise homework, PDF worksheets, PPTs, ZIP packs up to 100 MB, and YouTube lessons securely through ScholoNix.",
    keywords: [
      "school homework app",
      "study material sharing software",
      "classroom pdf notes vault",
      "youtube learning resources school",
    ],
    heroEyebrow: "Class Resources",
    heroHeading: "Keep homework, notes, and revision videos out of buried chat threads.",
    heroSummary:
      "Sending worksheets in noisy messaging groups means parents scroll past fifty replies just to find tonight's math questions. ScholoNix stores resources neatly by class, subject, and date—with safe 100 MB uploads backed by private R2 storage.",
    problemTitle: "Important notes disappear in phone galleries overnight",
    problemStory:
      "When families delete old chat photos to free up phone storage, exam revision notes disappear too. Worse, fake file extensions in open group chats can expose school laptops to malware.",
    howItHelps: [
      {
        title: "Organized by class & subject",
        detail:
          "Students always know exactly where to find English notes, Science worksheets, or revision packs.",
      },
      {
        title: "100 MB private R2 file support",
        detail:
          "Upload PDFs, PPTs, DOCX, Excel sheets, and ZIP archives safely with magic-byte validation blocking disguised executables.",
      },
      {
        title: "Curated YouTube learning links",
        detail:
          "Attach hand-picked explainer videos alongside written notes inside the same lesson entry.",
      },
      {
        title: "Signed private downloads",
        detail:
          "Files serve through short-lived signed links so only verified school members can view or download them.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Pick class & subject",
        text: "Select the target section and add a clear title or due date.",
      },
      {
        step: "Step 2",
        title: "Attach file or video link",
        text: "Upload up to 100 MB (validated automatically) or paste a curated YouTube lesson.",
      },
      {
        step: "Step 3",
        title: "Students access anytime",
        text: "Families open or download resources directly in the Campus app whenever revising.",
      },
    ],
    whoUsesIt: [
      {
        role: "Teachers",
        benefit: "Upload a worksheet once and reuse or organize it cleanly by chapter.",
      },
      {
        role: "Students",
        benefit: "Find homework and exam notes in seconds without scrolling group chats.",
      },
      {
        role: "Parents",
        benefit: "Check assigned work and revision links in English, Hindi, Bengali, or Arabic.",
      },
    ],
    checklist: [
      "PDF, PPT, DOCX, Excel & ZIP support up to 100 MB",
      "Magic-byte file inspection before saving to private R2",
      "Curated YouTube video resource embedding",
      "Short-lived signed download URLs per tenant",
    ],
    faqs: [
      {
        question: "What is the maximum file size allowed for attachments?",
        answer:
          "Up to 100 MB per file. Larger uploads show a clear warning and are rejected safely.",
      },
      {
        question: "How do you stop unsafe files with renamed extensions?",
        answer:
          "ScholoNix checks real file signatures (magic bytes) and blocks disguised executable files before storing anything in private R2.",
      },
      {
        question: "Can teachers attach YouTube videos without downloading them?",
        answer:
          "Yes. Add curated YouTube links straight inside the study material entry for that class.",
      },
    ],
    relatedSlugs: ["classes-subjects", "question-paper-builder", "multilingual-themes"],
  },
  {
    slug: "behavior-skills",
    order: "12",
    category: "Student Growth",
    availabilityLabel: "Included",
    title: "Student Progress & Remarks",
    shortDesc:
      "Log teacher observations, co-scholastic remarks, participation notes, and student progress beyond exam marks alone.",
    image: "/images/features/behavior-skills.webp",
    imageAlt:
      "Portrait of a graduate with glasses surrounded by rating stars, observation card, and skills tracking icons",
    icon: "heart-handshake",
    seoTitle: "Student Behavior, Skills & Remarks Tracking | ScholoNix",
    metaDescription:
      "Record co-scholastic skills, classroom observations, student notes, and parent-friendly progress remarks inside ScholoNix.",
    keywords: [
      "student behavior tracking software",
      "co-scholastic remarks school erp",
      "teacher observation notes",
      "holistic student progress card",
    ],
    heroEyebrow: "Beyond Marks",
    heroHeading: "Notice the small wins and habits that marksheets miss.",
    heroSummary:
      "A student who speaks kindly, leads group projects, or suddenly turns quiet needs more than a percentage score. Student notes and structured remarks help teachers keep meaningful context for every PTM.",
    problemTitle: "Quick classroom observations are easy to forget before PTM",
    problemStory:
      "By the time term meetings arrive, teachers remember only the loudest events of the past week—not the steady improvement a quiet student made two months ago.",
    howItHelps: [
      {
        title: "Structured student notes",
        detail:
          "Save brief teacher observations, strengths, and areas to encourage throughout the term.",
      },
      {
        title: "Co-scholastic & skills context",
        detail:
          "Capture teamwork, sports participation, creativity, and conduct alongside academic scores.",
      },
      {
        title: "Private, role-scoped records",
        detail:
          "Sensitive notes stay visible strictly to authorized educators and school counselors.",
      },
      {
        title: "Better PTM conversations",
        detail:
          "Walk into parent meetings with specific, balanced examples instead of vague feedback.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Open the student profile",
        text: "Select a learner from your assigned class list on web or mobile.",
      },
      {
        step: "Step 2",
        title: "Add a short note",
        text: "Record a positive highlight, activity note, or follow-up reminder.",
      },
      {
        step: "Step 3",
        title: "Review before results",
        text: "Pull thoughtful, accurate remarks when preparing term feedback or PTM notes.",
      },
    ],
    whoUsesIt: [
      {
        role: "Class teachers",
        benefit: "Keep clear term-long notes ready for fair report card remarks.",
      },
      {
        role: "Principals & counselors",
        benefit: "Spot students needing early academic or pastoral encouragement.",
      },
      {
        role: "Parents",
        benefit: "Receive constructive updates that cover growth beyond exam marks.",
      },
    ],
    checklist: [
      "Dated teacher notes & classroom observations",
      "Co-scholastic & participation feedback",
      "Role-scoped privacy on sensitive remarks",
      "Helpful context ready for PTM and report cards",
    ],
    faqs: [
      {
        question: "Are internal staff notes automatically visible to students?",
        answer:
          "No. Role permissions control which remarks remain internal for staff and which are shared in official reports.",
      },
      {
        question: "Can teachers record positive achievements too?",
        answer:
          "Yes. Log sports wins, stage participation, kindness, and steady effort—not just concerns.",
      },
      {
        question: "Does it tie into student performance views?",
        answer:
          "Yes. Notes sit inside the same student workspace alongside attendance and assessment history.",
      },
    ],
    relatedSlugs: ["examinations", "report-cards-certificates", "attendance"],
  },
  {
    slug: "id-cards",
    order: "13",
    category: "Operations",
    availabilityLabel: "Configurable",
    title: "Student & Staff ID Cards",
    shortDesc:
      "Keep student and staff profile photos, blood groups, roll numbers, and emergency contacts ready for print-friendly ID layouts.",
    image: "/images/features/id-cards.webp",
    imageAlt:
      "Illustration of a smiling student beside student and staff ID card templates and a printer icon",
    icon: "id-card",
    seoTitle: "School Student & Staff ID Card Profiles | ScholoNix",
    metaDescription:
      "Prepare clean student and staff profile data—photos, class details, and emergency contacts—ready for branded school ID card printing.",
    keywords: [
      "school id card generator",
      "student id card template india",
      "staff id card management",
      "printable school identity cards",
    ],
    heroEyebrow: "Identity & Safety",
    heroHeading: "Always have accurate photos and emergency contacts ready for ID printing.",
    heroSummary:
      "Every August, schools send messy Excel sheets and mismatched photo ZIPs to local print shops—and still get back misspelled names. Because ScholoNix already holds verified student and staff profiles, your ID card data stays accurate year-round.",
    problemTitle: "Last-minute print runs catch typos after lamination",
    problemStory:
      "Updating a parent's phone number or class section on a stray print sheet leads to badges that are outdated before Diwali break.",
    howItHelps: [
      {
        title: "Verified student & staff profile data",
        detail:
          "Pull names, admission numbers, blood groups, class sections, and emergency contacts directly from active records.",
      },
      {
        title: "Consistent school branding",
        detail:
          "Pair your crest and school colors cleanly with student and staff records.",
      },
      {
        title: "Mid-year replacements made easy",
        detail:
          "When a new student joins mid-term, their profile is already formatted and ready for print.",
      },
      {
        title: "Optional card-scanning readiness",
        detail:
          "Use the same student identifiers if your school opts for gate card-scanning workflows.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Check profile details",
        text: "Confirm student photo, roll number, section, and parent contact inside ScholoNix.",
      },
      {
        step: "Step 2",
        title: "Apply school branding",
        text: "Ensure logo, school address, and current academic session match your settings.",
      },
      {
        step: "Step 3",
        title: "Export & print accurately",
        text: "Prepare uniform records for batch printing without manual re-typing.",
      },
    ],
    whoUsesIt: [
      {
        role: "Admin office staff",
        benefit: "Stop assembling separate Word files for every classroom photo.",
      },
      {
        role: "Security & transport teams",
        benefit: "Rely on accurate emergency numbers and student identification.",
      },
      {
        role: "Parents",
        benefit: "Keep updated contact details reflected smoothly on school records.",
      },
    ],
    checklist: [
      "Unified student & staff photo and profile data",
      "Emergency contact and session accuracy",
      "School logo and brand detail consistency",
      "Ready for print workflows and optional scanners",
    ],
    faqs: [
      {
        question: "Do we need to upload student photos twice for IDs and report cards?",
        answer:
          "No. A single profile photo powers student records, report cards, and ID card preparation.",
      },
      {
        question: "Are physical PVC cards shipped by ScholoNix?",
        answer:
          "ScholoNix prepares and manages the verified digital records and branding. Printing can be handled through your preferred local or partner print vendor.",
      },
      {
        question: "Can mid-session admissions also get accurate ID data?",
        answer:
          "Yes. As soon as a new student is enrolled, their identifier and profile are ready.",
      },
    ],
    relatedSlugs: ["attendance", "school-branding", "admissions"],
  },
  {
    slug: "school-branding",
    order: "14",
    category: "Customization",
    availabilityLabel: "Included",
    title: "School Branding & Settings",
    shortDesc:
      "Add your school crest, official address, academic preferences, and receipt or report card look in one central settings hub.",
    image: "/images/features/school-branding.webp",
    imageAlt:
      "Illustration of a branding layout card showing logo frame, pen tool, and customization controls",
    icon: "palette",
    seoTitle: "White-Label School Branding & Settings | ScholoNix",
    metaDescription:
      "Personalize ScholoNix with your school logo, address, session settings, report card themes, and receipt details from one clean settings panel.",
    keywords: [
      "school branding settings",
      "custom school erp logo",
      "branded report card and receipts",
      "school configuration portal",
    ],
    heroEyebrow: "Your Identity",
    heroHeading: "Every document parents receive should look unmistakably like your school.",
    heroSummary:
      "You spent years building your institution's reputation. ScholoNix stays neatly in the background while your school crest, name, and chosen theme take front stage across fee receipts, notices, and report cards.",
    problemTitle: "Generic templates make official papers look temporary",
    problemStory:
      "If every fee receipt has a different font and report cards carry a third-party watermark, official school communication loses warmth and trust.",
    howItHelps: [
      {
        title: "One logo & school profile setup",
        detail:
          "Upload your school crest, affiliation details, phone number, and address once—they sync everywhere automatically.",
      },
      {
        title: "12 report card themes included",
        detail:
          "Preview and select a layout that matches your institution's palette and tone.",
      },
      {
        title: "Branded fee receipts & circulars",
        detail:
          "Generated PDF receipts and notices pull your official header cleanly.",
      },
      {
        title: "Academic & role configuration",
        detail:
          "Manage session defaults, permissions, and school settings safely from the admin panel.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Upload crest & details",
        text: "Add your logo, official school name, address, and contact info in Settings.",
      },
      {
        step: "Step 2",
        title: "Pick document themes",
        text: "Select your preferred report card style and receipt presentation.",
      },
      {
        step: "Step 3",
        title: "Documents stay consistent",
        text: "Every new receipt, circular, and report card carries your branding automatically.",
      },
    ],
    whoUsesIt: [
      {
        role: "School owners & directors",
        benefit: "Present one recognizable brand across web, mobile, and printed PDFs.",
      },
      {
        role: "Principals",
        benefit: "Update affiliation or session text once instead of chasing templates.",
      },
      {
        role: "Design-conscious admins",
        benefit: "Switch Light, Dark, and report themes without calling a developer.",
      },
    ],
    checklist: [
      "Central logo, address & affiliation profile",
      "Auto-applied branding on PDFs and receipts",
      "12 customizable report card design themes",
      "Light and Dark mode support across web & mobile",
    ],
    faqs: [
      {
        question: "If we update our school logo, do new PDFs reflect it automatically?",
        answer:
          "Yes. Newly generated report cards and receipts pull the latest saved logo and school profile.",
      },
      {
        question: "Can teachers overwrite global school branding settings?",
        answer:
          "No. Branding controls are restricted to authorized school admin roles.",
      },
      {
        question: "Can we also customize how the dashboard looks for each user?",
        answer:
          "Yes. Every user can switch between Light and Dark mode cleanly with saved preference.",
      },
    ],
    relatedSlugs: ["report-cards-certificates", "multilingual-themes", "id-cards"],
  },
  {
    slug: "multilingual-themes",
    order: "15",
    category: "Mobile Apps",
    availabilityLabel: "Included",
    title: "Multilingual Apps & Themes",
    shortDesc:
      "Give parents, teachers, and drivers full mobile access in English, Hindi, Bengali, and Arabic (RTL) with Light & Dark themes.",
    image: "/images/features/multilingual-themes.webp",
    imageAlt:
      "Three smiling women speaking Hindi, Arabic, and English above multilingual and theme customization cards",
    icon: "languages",
    seoTitle: "Multilingual School App in Hindi, Bengali & Arabic | ScholoNix",
    metaDescription:
      "Built-in English, Hindi, Bengali, and Arabic (RTL) support across ScholoNix Campus and Driver apps, complete with Light and Dark mode.",
    keywords: [
      "hindi school management app",
      "bengali parent school app",
      "arabic rtl school erp",
      "multilingual school software india",
    ],
    heroEyebrow: "4 Languages Built In",
    heroHeading: "Speak to every family in the language they read comfortably.",
    heroSummary:
      "English-only school apps leave grandparents and regional-language families guessing what a notice means. ScholoNix Campus and Driver apps include English, Hindi, Bengali, and right-to-left Arabic—plus crisp Light and Dark modes.",
    problemTitle: "Language barriers silently cut parent engagement in half",
    problemStory:
      "If a parent has to ask a neighbor to translate a fee reminder or bus timing update, important notices get read too late—or missed altogether.",
    howItHelps: [
      {
        title: "English, Hindi, Bengali & Arabic",
        detail:
          "Switch app language right from settings without creating separate accounts or reinstalling anything.",
      },
      {
        title: "Proper RTL layout for Arabic",
        detail:
          "Menus, alignment, and text direction adjust cleanly for Arabic-speaking families and staff.",
      },
      {
        title: "Dedicated Campus & Driver apps",
        detail:
          "Both the Parent/Teacher/Student Campus app and the Driver route app share the same language flexibility.",
      },
      {
        title: "Dual Light & Dark themes",
        detail:
          "Readable contrast in bright afternoon schoolyards and quiet evening study hours alike.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Open app language settings",
        text: "Parents, teachers, or drivers tap their preferred language once.",
      },
      {
        step: "Step 2",
        title: "Interface adapts instantly",
        text: "Navigation, labels, alerts, and RTL direction update neatly for that device.",
      },
      {
        step: "Step 3",
        title: "Use comfortably day or night",
        text: "Toggle Light or Dark mode independently for zero eye strain.",
      },
    ],
    whoUsesIt: [
      {
        role: "Parents & grandparents",
        benefit: "Read attendance, notices, and fee status clearly in their preferred language.",
      },
      {
        role: "School drivers",
        benefit: "Navigate active-trip screens safely in the language they know best.",
      },
      {
        role: "International & regional schools",
        benefit: "Serve diverse families under one shared platform.",
      },
    ],
    checklist: [
      "English, Hindi, Bengali & Arabic (RTL) included",
      "Works across both Campus and Driver mobile apps",
      "Per-device preference saving with zero login reset",
      "Full Light and Dark theme contrast parity",
    ],
    faqs: [
      {
        question: "If a parent picks Bengali on their phone, does it change the school office screen?",
        answer:
          "No. Each user chooses their own language and Light/Dark theme independently.",
      },
      {
        question: "Does Arabic actually flip the layout direction?",
        answer:
          "Yes. Right-to-left (RTL) alignment is built in for Arabic interfaces.",
      },
      {
        question: "Do teachers and drivers get the same language options?",
        answer:
          "Yes. English, Hindi, Bengali, and Arabic are supported across both ScholoNix mobile apps.",
      },
    ],
    relatedSlugs: ["school-branding", "homework-materials", "admissions"],
  },
  {
    slug: "school-store",
    order: "16",
    category: "Campus Ops",
    availabilityLabel: "Optional Add-on",
    title: "Uniforms, Books & Store Tracking",
    shortDesc:
      "Track optional campus items like uniforms, textbooks, and diaries as clean fee or distribution records—configured per school.",
    image: "/images/features/school-store.webp",
    imageAlt:
      "Illustration of a joyful Punjabi Sikh shopper carrying bags beside uniform, cart, shoes, and book icons",
    icon: "shopping-bag",
    seoTitle: "School Uniform & Book Distribution Tracking | ScholoNix",
    metaDescription:
      "Coordinate school uniforms, book sets, and optional campus item charges cleanly alongside student fee records inside ScholoNix.",
    keywords: [
      "school uniform tracking software",
      "school book set fee management",
      "campus store records india",
      "optional school fee items",
    ],
    heroEyebrow: "Optional Setup",
    heroHeading: "Keep uniform sets, book bundles, and receipt tracking tidy in April.",
    heroSummary:
      "The first two weeks of a new session always bring crowded counters for book bundles, ties, belts, and PE uniforms. Schools can pair optional item fee heads and distribution records with ScholoNix's fee ledger so nothing goes unrecorded.",
    problemTitle: "April book and uniform rush overwhelms separate cash slips",
    problemStory:
      "When uniform fees are scribbled on loose chits outside the main office, parents lose proof of purchase and stock counts never match the cash box at the end of the day.",
    howItHelps: [
      {
        title: "Optional fee heads for bundles",
        detail:
          "Add books, stationery kits, or uniform sets as optional fee items alongside regular tuition invoices.",
      },
      {
        title: "Unified receipt records",
        detail:
          "Issue traceable PDF receipts tied directly to the student's profile instead of loose paper coupons.",
      },
      {
        title: "Clear class-wise visibility",
        detail:
          "See which families opted in for specific item sets before placing vendor orders.",
      },
      {
        title: "Configured honestly to your needs",
        detail:
          "This workflow is optional and tailored during onboarding—talk to our team if your school runs an in-house store.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Define optional bundle items",
        text: "Set standard book or uniform bundle amounts by class group.",
      },
      {
        step: "Step 2",
        title: "Assign to participating students",
        text: "Attach selected items cleanly to student fee records when requested.",
      },
      {
        step: "Step 3",
        title: "Track verified payment receipts",
        text: "Hand over items confidently using the verified receipt record.",
      },
    ],
    whoUsesIt: [
      {
        role: "Store & admin clerks",
        benefit: "Avoid loose cash chits during back-to-school weeks.",
      },
      {
        role: "Accountants",
        benefit: "Keep optional campus collections tied to traceable receipts.",
      },
      {
        role: "Parents",
        benefit: "Keep a clear digital receipt for every book or uniform set.",
      },
    ],
    checklist: [
      "Optional item fee heads per class",
      "Traceable PDF receipts linked to student profiles",
      "Clean separation from mandatory tuition dues",
      "Available as an optional onboarding configuration",
    ],
    faqs: [
      {
        question: "Is a full public e-commerce storefront turned on by default?",
        answer:
          "No. Right now ScholoNix focuses on clean fee-head and receipt tracking for optional school items. Ask our team during a demo if you need custom store workflows.",
      },
      {
        question: "Can uniform fees stay separate from monthly tuition?",
        answer:
          "Yes. Separate optional fee heads keep tuition reports accurate and clean.",
      },
      {
        question: "Do parents get a receipt for book or uniform payments?",
        answer:
          "Yes. Any payment recorded and verified through the fee desk produces a downloadable PDF receipt.",
      },
    ],
    relatedSlugs: ["fee-structures", "fee-management", "accounts"],
  },
  {
    slug: "question-paper-builder",
    order: "17",
    category: "Exam Prep",
    availabilityLabel: "Included",
    title: "Question Bank & Paper Builder",
    shortDesc:
      "Save MCQs, short, long, numerical, and fill-in-the-blank questions by chapter, difficulty, and marks—then build clean sets in minutes.",
    image: "/images/features/question-paper-builder.webp",
    imageAlt:
      "Illustration of a purple question paper sheet with pencil, checkmarks, and smart builder icon",
    icon: "file-question",
    seoTitle: "School Question Bank & Paper Builder | ScholoNix",
    metaDescription:
      "Build reusable school question banks with MCQs, short/long answers, numericals, difficulty tags, and image attachments inside ScholoNix.",
    keywords: [
      "school question bank software",
      "question paper builder india",
      "teacher mcq set maker",
      "exam paper creator for schools",
    ],
    heroEyebrow: "Question Bank",
    heroHeading: "Stop re-typing the same exam questions every term.",
    heroSummary:
      "Good teachers spend years writing thoughtful questions—only to lose them in old Word documents on personal laptops. ScholoNix gives departments a shared, tagged question bank ready for practice sets, mock tests, and assignments.",
    problemTitle: "Every exam starts from a blank Word page",
    problemStory:
      "Rebuilding a clean paper means hunting through old emails, fixing broken diagram alignments, and manually adding up marks every time you swap one question.",
    howItHelps: [
      {
        title: "All major question formats",
        detail:
          "Store MCQs, short answers, long answers, numericals, true/false, and fill-in-the-blank items cleanly.",
      },
      {
        title: "Tagged by topic, marks & difficulty",
        detail:
          "Filter quickly by class, subject, chapter, Easy/Medium/Hard level, and question type.",
      },
      {
        title: "Personal, department & school banks",
        detail:
          "Keep draft questions private or share verified sets cleanly across your subject department.",
      },
      {
        title: "Diagrams, answer keys & explanations",
        detail:
          "Attach images to questions or explanations and track how many times an item has been used.",
      },
    ],
    dailySteps: [
      {
        step: "Step 1",
        title: "Add & tag questions",
        text: "Save prompts with marks, options, difficulty, answer keys, and optional diagrams.",
      },
      {
        step: "Step 2",
        title: "Assemble practice or test sets",
        text: "Group questions into Practice Sets, Mock Tests, Assignments, or Revision Sets.",
      },
      {
        step: "Step 3",
        title: "Reuse cleanly next term",
        text: "Favorite top questions and filter previously used items so papers stay fresh.",
      },
    ],
    whoUsesIt: [
      {
        role: "Subject teachers",
        benefit: "Build clean mock tests and revision sheets in a fraction of the time.",
      },
      {
        role: "Heads of department",
        benefit: "Maintain a reviewed, shared question bank for every grade.",
      },
      {
        role: "Exam coordinators",
        benefit: "Keep difficulty balance and mark totals clear before printing.",
      },
    ],
    checklist: [
      "MCQ, Short, Long, Numerical, True/False & Fill-in-Blank",
      "Difficulty tags, marks & topic filtering",
      "Personal, department & school-wide bank scopes",
      "Image attachments, answer keys & usage counts",
    ],
    faqs: [
      {
        question: "Can teachers keep a draft question bank private before sharing?",
        answer:
          "Yes. Items can be scoped as personal, shared with the department, or stored in the school bank.",
      },
      {
        question: "Can we attach diagrams or formula images to questions?",
        answer:
          "Yes. Both question prompts and explanations support image attachments stored securely.",
      },
      {
        question: "Does this auto-generate fake exam answers using an external AI?",
        answer:
          "No. Teachers stay in full control of accuracy—authoring, tagging, reviewing, and reusing verified school questions directly.",
      },
    ],
    relatedSlugs: ["examinations", "homework-materials", "classes-subjects"],
  },
];

export function getFeatureDetailBySlug(slug: string): FeatureDetailItem | undefined {
  return SINGLE_STOP_FEATURES.find((item) => item.slug === slug);
}

export function getRelatedFeatures(item: FeatureDetailItem): FeatureDetailItem[] {
  return item.relatedSlugs
    .map((slug) => getFeatureDetailBySlug(slug))
    .filter((entry): entry is FeatureDetailItem => Boolean(entry));
}
