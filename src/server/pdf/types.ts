import { z } from "zod";

export const PDF_DOCUMENT_TYPES = [
  "CLASS_TIMETABLE",
  "TEACHER_TIMETABLE",
  "ROOM_TIMETABLE",
  "MASTER_TIMETABLE",
  "ACADEMIC_CALENDAR",
  "ADMISSION_APPLICATION",
  "FEE_RECEIPT",
  "FEE_STATEMENT",
  "REPORT_CARD",
  "STUDENT_ID_CARD",
  "STUDENT_DOSSIER",
  "CERTIFICATE",
  "STAFF_PAYSLIP",
  "ANALYTICS_REPORT",
] as const;

export type PdfDocumentType = (typeof PDF_DOCUMENT_TYPES)[number];

export type PdfPaperSize = "A4" | "A4_LANDSCAPE" | "LETTER";
export type PdfOrientation = "PORTRAIT" | "LANDSCAPE";
export type PdfFontPreference = "INTER" | "POPPINS" | "ROBOTO" | "SYSTEM" | "SERIF";
export type PdfDisposition = "attachment" | "inline";

export interface PdfSchoolBrand {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  uniqueId?: string | null;
  affiliationBoard?: string | null;
  city?: string | null;
  state?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
}

export interface PdfDocumentMeta {
  type: PdfDocumentType;
  label: string;
  category: "ACADEMICS" | "ADMISSIONS" | "FINANCE" | "STUDENTS" | "STAFF" | "REPORTS";
  description: string;
  defaultOrientation: PdfOrientation;
  requiredParams: string[];
  optionalParams: string[];
}

export const PDF_DOCUMENT_CATALOG_META: Record<PdfDocumentType, PdfDocumentMeta> = {
  CLASS_TIMETABLE: {
    type: "CLASS_TIMETABLE",
    label: "Class Routine / Timetable",
    category: "ACADEMICS",
    description: "Weekly class & section period grid with breaks, subjects, teachers, and rooms.",
    defaultOrientation: "LANDSCAPE",
    requiredParams: [],
    optionalParams: ["className", "sectionName", "academicYear"],
  },
  TEACHER_TIMETABLE: {
    type: "TEACHER_TIMETABLE",
    label: "Teacher Timetable",
    category: "ACADEMICS",
    description: "Individual faculty weekly teaching schedule and workload summary.",
    defaultOrientation: "LANDSCAPE",
    requiredParams: [],
    optionalParams: ["teacherName", "academicYear"],
  },
  ROOM_TIMETABLE: {
    type: "ROOM_TIMETABLE",
    label: "Room & Resource Schedule",
    category: "ACADEMICS",
    description: "Weekly classroom, laboratory, or resource room occupancy matrix.",
    defaultOrientation: "LANDSCAPE",
    requiredParams: [],
    optionalParams: ["roomNumber", "academicYear"],
  },
  MASTER_TIMETABLE: {
    type: "MASTER_TIMETABLE",
    label: "Master School Timetable Packet",
    category: "ACADEMICS",
    description: "Consolidated multi-page routine packet covering every active class & section.",
    defaultOrientation: "LANDSCAPE",
    requiredParams: [],
    optionalParams: ["academicYear"],
  },
  ACADEMIC_CALENDAR: {
    type: "ACADEMIC_CALENDAR",
    label: "Academic Calendar & Holidays",
    category: "ACADEMICS",
    description: "Academic terms, working days schedule, declared holidays, and school calendar.",
    defaultOrientation: "PORTRAIT",
    requiredParams: [],
    optionalParams: ["academicYear"],
  },
  ADMISSION_APPLICATION: {
    type: "ADMISSION_APPLICATION",
    label: "Admission Application Form",
    category: "ADMISSIONS",
    description: "Official A4 admission form dossier with applicant details, guardian info, and verification.",
    defaultOrientation: "PORTRAIT",
    requiredParams: ["applicationId"],
    optionalParams: [],
  },
  FEE_RECEIPT: {
    type: "FEE_RECEIPT",
    label: "Official Fee Receipt Slip",
    category: "FINANCE",
    description: "Sequential itemized payment receipt slip with ledger balance summary and signatory block.",
    defaultOrientation: "PORTRAIT",
    requiredParams: ["receiptNumber | paymentId"],
    optionalParams: [],
  },
  FEE_STATEMENT: {
    type: "FEE_STATEMENT",
    label: "Student Fee Statement / Challan",
    category: "FINANCE",
    description: "Student fee ledger breakdown, due dates, concessions, and payment history statement.",
    defaultOrientation: "PORTRAIT",
    requiredParams: ["studentId"],
    optionalParams: ["academicYear"],
  },
  REPORT_CARD: {
    type: "REPORT_CARD",
    label: "Student Exam Report Card",
    category: "STUDENTS",
    description: "Term examination marksheet with grades, percentage, rank, and grading scale legend.",
    defaultOrientation: "PORTRAIT",
    requiredParams: ["studentId"],
    optionalParams: ["examId", "term", "preview"],
  },
  STUDENT_ID_CARD: {
    type: "STUDENT_ID_CARD",
    label: "Student ID Cards Sheet",
    category: "STUDENTS",
    description: "Printable A4 grid (2x3) of official CR80-proportioned student identity cards.",
    defaultOrientation: "PORTRAIT",
    requiredParams: [],
    optionalParams: ["studentId", "studentIds"],
  },
  STUDENT_DOSSIER: {
    type: "STUDENT_DOSSIER",
    label: "Student 360 Profile Dossier",
    category: "STUDENTS",
    description: "Comprehensive student profile covering academics, guardian links, fees, and history.",
    defaultOrientation: "PORTRAIT",
    requiredParams: ["studentId"],
    optionalParams: [],
  },
  CERTIFICATE: {
    type: "CERTIFICATE",
    label: "Official Student Certificate",
    category: "STUDENTS",
    description: "Bonafide, Transfer (TC), Character, or Study Certificate on official school letterhead.",
    defaultOrientation: "PORTRAIT",
    requiredParams: ["certificateId"],
    optionalParams: [],
  },
  STAFF_PAYSLIP: {
    type: "STAFF_PAYSLIP",
    label: "Staff Salary Payslip",
    category: "STAFF",
    description: "Monthly payroll salary slip with attendance/LOP breakdown, earnings, and deductions.",
    defaultOrientation: "PORTRAIT",
    requiredParams: ["payslipId"],
    optionalParams: [],
  },
  ANALYTICS_REPORT: {
    type: "ANALYTICS_REPORT",
    label: "Operational Analytics Report",
    category: "REPORTS",
    description: "Tabular operational PDF report for Students, Attendance, Examinations, Fees, or Staff.",
    defaultOrientation: "LANDSCAPE",
    requiredParams: [],
    optionalParams: ["domain", "month"],
  },
};

export interface PdfGenerationResult {
  buffer: Buffer;
  filename: string;
  pageCount: number;
  documentType: PdfDocumentType;
  auditEntityType: string;
  auditEntityId: string;
  auditDetails?: Record<string, unknown>;
}

export const pdfGenerateBodySchema = z.object({
  type: z.enum(PDF_DOCUMENT_TYPES),
  disposition: z.enum(["attachment", "inline"]).optional().default("attachment"),
  params: z.record(z.string(), z.unknown()).optional().default({}),
});

export type PdfGenerateBodyInput = z.infer<typeof pdfGenerateBodySchema>;
