import type { FeatureModuleKey } from "@/modules/platform/feature-engine";

export type SchoolPortalId = "student" | "parent" | "teacher" | "admin";

export interface SchoolPortalDefinition {
  id: SchoolPortalId;
  name: string;
  shortLabel: string;
  description: string;
  moduleKey: FeatureModuleKey;
  primaryRoles: readonly string[];
}

export const SCHOOL_PORTAL_DEFINITIONS: Record<SchoolPortalId, SchoolPortalDefinition> = {
  student: {
    id: "student",
    name: "Student Portal",
    shortLabel: "Student",
    description: "Academic profile, daily attendance, subjects, exams, fees, and notices.",
    moduleKey: "portalStudent",
    primaryRoles: ["STUDENT"],
  },
  parent: {
    id: "parent",
    name: "Parent Portal",
    shortLabel: "Parent",
    description: "Linked children switcher, attendance, fee dues & receipts, results, and messages.",
    moduleKey: "portalParent",
    primaryRoles: ["PARENT", "GUARDIAN"],
  },
  teacher: {
    id: "teacher",
    name: "Teacher Portal",
    shortLabel: "Teacher",
    description: "Assigned classes & subjects, student attendance, student links, and leave tools.",
    moduleKey: "portalTeacher",
    primaryRoles: ["TEACHER"],
  },
  admin: {
    id: "admin",
    name: "School Admin Portal",
    shortLabel: "School Admin",
    description: "Central tenant management across admissions, academics, staff, finance, and reports.",
    moduleKey: "portalAdmin",
    primaryRoles: ["SCHOOL_ADMIN", "PRINCIPAL", "ACCOUNTANT", "STAFF"],
  },
};

export function resolvePrimaryPortalForRole(role?: string | null): SchoolPortalId {
  const upper = String(role || "").trim().toUpperCase();
  if (upper === "STUDENT") return "student";
  if (upper === "PARENT" || upper === "GUARDIAN") return "parent";
  if (upper === "TEACHER") return "teacher";
  return "admin";
}

export function buildPortalPath(schoolSlug: string, portal: SchoolPortalId): string {
  const cleanSlug = schoolSlug.trim();
  if (portal === "admin") return `/${cleanSlug}`;
  return `/${cleanSlug}/${portal}`;
}

export function canRoleAccessPortal(role: string | undefined | null, portal: SchoolPortalId): boolean {
  const upper = String(role || "").trim().toUpperCase();
  if (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL"
  ) {
    // School leadership and Platform Admins can access School Admin Portal and preview all portals
    return true;
  }

  if (upper === "ACCOUNTANT" || upper === "STAFF") {
    return portal === "admin";
  }

  if (upper === "TEACHER") {
    return portal === "teacher";
  }

  if (upper === "PARENT" || upper === "GUARDIAN") {
    return portal === "parent";
  }

  if (upper === "STUDENT") {
    return portal === "student";
  }

  return false;
}

export type PortalHelpdeskCategory =
  | "ATTENDANCE"
  | "EXAMS"
  | "FEES"
  | "TIMETABLE"
  | "TRANSPORT"
  | "GENERAL";

export type PortalHelpdeskStatus = "OPEN" | "IN_REVIEW" | "RESOLVED";

export interface PortalHelpdeskRequestItem {
  id: string;
  schoolId: string;
  requesterUserId: string;
  requesterRole: string;
  requesterName: string;
  studentId: string | null;
  studentName: string | null;
  category: PortalHelpdeskCategory;
  subject: string;
  message: string;
  status: PortalHelpdeskStatus;
  replyNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PortalNotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  createdAt: string;
  isRead: boolean;
}

export interface PortalSchoolInfoSummary {
  name: string;
  code: string;
  category: string;
  affiliationBoard: string;
  city: string;
  state: string;
}

export interface PortalExamScheduleItem {
  id: string;
  examId: string;
  examTitle: string;
  term: string;
  academicYear?: string;
  examType?: string | null;
  className?: string;
  sectionName?: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  roomName: string | null;
  maxMarks: number;
  passingMarks?: number;
  instructions?: string | null;
  status?: string;
}

export interface StudentPortalPayload {
  linked: boolean;
  isPreviewMode: boolean;
  schoolInfo?: PortalSchoolInfoSummary | null;
  studentOptions?: Array<{ id: string; studentName: string; grade: string; section: string }>;
  student: {
    id: string;
    admissionNumber: string;
    studentName: string;
    currentGrade: string;
    currentSection: string;
    currentAcademicYear: string;
    currentRollNumber: string | null;
    status: string;
    guardianName: string;
    guardianPhone: string;
    photoUrl?: string | null;
  } | null;
  attendanceSummary: {
    presentDays: number;
    absentDays: number;
    lateDays?: number;
    leaveDays: number;
    totalDays?: number;
    attendancePct: number;
    publishedToParents?: boolean;
    recent: Array<{ id: string; date: string; status: string; remarks: string | null }>;
    records?: Array<{ id: string; date: string; status: string; remarks: string | null }>;
    monthlyBreakdown?: Array<{
      monthKey: string;
      presentDays: number;
      absentDays: number;
      lateDays: number;
      leaveDays: number;
      totalDays: number;
      attendancePct: number;
    }>;
  };
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    teacherName: string | null;
    weeklyPeriods: number;
  }>;
  homework: Array<{
    id: string;
    subject: string;
    title: string;
    dueDate: string;
    status: string;
    assignedOn?: string | null;
    submittedAt?: string | null;
    description?: string | null;
    remarks?: string | null;
    teacherName?: string | null;
    attachmentName?: string | null;
    submittedFileName?: string | null;
    marksLabel?: string | null;
    feedback?: string | null;
  }>;
  examResults: Array<{
    id: string;
    term: string;
    subject: string;
    marksObtained: number;
    maxMarks: number;
    grade: string;
  }>;
  feeSummary: {
    totalFeePaise: number;
    concessionPaise: number;
    paidPaise: number;
    outstandingPaise: number;
    recentReceipts: Array<{
      id: string;
      receiptNumber: string;
      feeHead: string;
      amountPaise: number;
      paymentDate: string;
      paymentMode: string;
      academicYear?: string;
      paymentType?: string;
      referenceNo?: string | null;
      status?: string;
      createdAt?: string;
    }>;
    feeAssignments?: Array<{
      id: string;
      feeHeadId: string;
      feeHeadName: string;
      category: string;
      academicYear: string;
      amountPaise: number;
      paidPaise: number;
      duePaise: number;
      dueDate: string;
      assignedAt?: string;
    }>;
    transactions?: Array<{
      id: string;
      receiptNumber: string;
      feeHead: string;
      amountPaise: number;
      paymentDate: string;
      paymentMode: string;
      academicYear?: string;
      paymentType?: string;
      referenceNo?: string | null;
      status?: string;
      createdAt?: string;
    }>;
    invoices?: Array<{
      id: string;
      invoiceNumber: string;
      feeHeadName: string;
      category: string;
      academicYear: string;
      issueDate: string;
      dueDate: string;
      totalPaise: number;
      paidPaise: number;
      balancePaise: number;
      status: "PAID" | "PARTIAL" | "UNPAID" | "OVERDUE";
    }>;
    feeStructures?: Array<{
      id: string;
      name: string;
      academicYear: string;
      className: string;
      frequency: string;
      description?: string | null;
      allowPartialPayment?: boolean;
      allowConcession?: boolean;
      enableInstallments?: boolean;
      totalAmountPaise: number;
      source?: "FEES_MODULE" | "ADMISSION_CLASSWISE";
      lines: Array<{
        id: string;
        feeHeadId?: string;
        feeHeadName: string;
        category: string;
        amountPaise: number;
        dueDate?: string | null;
        frequency?: string;
        mandatory?: boolean;
      }>;
    }>;
  };
  notices: Array<{
    id: string;
    title: string;
    body: string;
    date: string;
    type: string;
    startTime?: string | null;
    endTime?: string | null;
    venue?: string | null;
    classScope?: string | null;
  }>;
  timetableSlots?: Array<{
    id: string;
    dayOfWeek: string;
    periodNumber: number;
    startTime: string;
    endTime: string;
    subjectName: string;
    teacherName: string | null;
    roomNumber: string | null;
  }>;
  publishedExamSchedules?: PortalExamScheduleItem[];
  leaderboardSummary?: {
    enabled: boolean;
    periodLabel: string;
    schoolRank: number | null;
    classRank: number | null;
    totalPoints: number;
    displayName: string;
    badges: Array<{ code: string; title: string; awardDate: string }>;
  } | null;
  issuedCertificates?: Array<{
    id: string;
    certificateNumber: string;
    certificateType: string;
    title: string;
    issueDate: string;
    status: string;
    pdfUrl: string;
  }>;
  studentDocuments?: Array<{
    id: string;
    documentTitle: string;
    category: string;
    fileName: string | null;
    verificationStatus: string;
    uploadedAt: string;
    downloadUrl: string;
  }>;
  libraryBooks?: Array<{
    id: string;
    circulationRef: string;
    bookTitle: string;
    accessionCode: string;
    issueDate: string;
    dueDate: string;
    returnDate: string | null;
    status: string;
    overdueDays: number;
  }>;
  transportAssignment?: {
    allocationRef: string;
    routeCode: string;
    routeName: string;
    stopName: string;
    pickupTime: string;
    dropTime: string;
    tripMode: string;
    vehicleCode: string | null;
    registrationNumber: string | null;
    driverName: string | null;
    driverPhone: string | null;
    attendantName: string | null;
    emergencyContact: string | null;
  } | null;
  studyResources?: Array<{
    id: string;
    title: string;
    resourceType: string;
    subjectName: string;
    className: string;
    sectionName: string;
    folderName?: string | null;
    description?: string | null;
    noteContent?: string | null;
    externalUrl?: string | null;
    mimeType?: string | null;
    fileName: string | null;
    fileExtension: string | null;
    fileSizeBytes: number | null;
    uploadedByName: string;
    uploadedAt: string;
    downloadCount?: number;
    downloadUrl: string;
  }>;
  notifications?: PortalNotificationItem[];
  helpdeskRequests?: PortalHelpdeskRequestItem[];
  leaveRequests?: StudentLeaveApplicationItem[];
}

export interface ParentPortalPayload {
  linked: boolean;
  isPreviewMode: boolean;
  schoolInfo?: PortalSchoolInfoSummary | null;
  guardian: {
    id: string;
    fullName: string;
    phone: string;
    email: string | null;
  } | null;
  children: Array<{
    studentId: string;
    studentName: string;
    admissionNumber: string;
    grade: string;
    section: string;
    relation: string;
  }>;
  selectedChild: StudentPortalPayload["student"];
  attendanceSummary: StudentPortalPayload["attendanceSummary"];
  subjects?: StudentPortalPayload["subjects"];
  examResults: StudentPortalPayload["examResults"];
  homework: StudentPortalPayload["homework"];
  feeSummary: StudentPortalPayload["feeSummary"];
  communications: Array<{
    id: string;
    senderName: string;
    subject: string | null;
    body: string;
    channel: string;
    createdAt: string;
  }>;
  teachers: Array<{
    id: string;
    fullName: string;
    designation: string;
    subjectName: string | null;
    canCommunicate: boolean;
  }>;
  upcomingEvents?: Array<{
    id: string;
    title: string;
    eventType: string;
    startDate: string;
    startTime?: string | null;
    endTime?: string | null;
    venue?: string | null;
    description?: string | null;
    classScope?: string | null;
  }>;
  timetableSlots?: StudentPortalPayload["timetableSlots"];
  publishedExamSchedules?: PortalExamScheduleItem[];
  leaderboardSummary?: {
    enabled: boolean;
    periodLabel: string;
    schoolRank: number | null;
    classRank: number | null;
    totalPoints: number;
    displayName: string;
    badges: Array<{ code: string; title: string; awardDate: string }>;
  } | null;
  issuedCertificates?: Array<{
    id: string;
    certificateNumber: string;
    certificateType: string;
    title: string;
    issueDate: string;
    status: string;
    pdfUrl: string;
  }>;
  studentDocuments?: Array<{
    id: string;
    documentTitle: string;
    category: string;
    fileName: string | null;
    verificationStatus: string;
    uploadedAt: string;
    downloadUrl: string;
  }>;
  libraryBooks?: Array<{
    id: string;
    circulationRef: string;
    bookTitle: string;
    accessionCode: string;
    issueDate: string;
    dueDate: string;
    returnDate: string | null;
    status: string;
    overdueDays: number;
  }>;
  transportAssignment?: {
    allocationRef: string;
    routeCode: string;
    routeName: string;
    stopName: string;
    pickupTime: string;
    dropTime: string;
    tripMode: string;
    vehicleCode: string | null;
    registrationNumber: string | null;
    driverName: string | null;
    driverPhone: string | null;
    attendantName: string | null;
    emergencyContact: string | null;
  } | null;
  studyResources?: Array<{
    id: string;
    title: string;
    resourceType: string;
    subjectName: string;
    className: string;
    sectionName: string;
    folderName?: string | null;
    description?: string | null;
    noteContent?: string | null;
    externalUrl?: string | null;
    mimeType?: string | null;
    fileName: string | null;
    fileExtension: string | null;
    fileSizeBytes: number | null;
    uploadedByName: string;
    uploadedAt: string;
    downloadCount?: number;
    downloadUrl: string;
  }>;
  notifications?: PortalNotificationItem[];
  helpdeskRequests?: PortalHelpdeskRequestItem[];
  leaveRequests?: StudentLeaveApplicationItem[];
}

export type StudentLeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface StudentLeaveApplicationItem {
  id: string;
  applicationCode: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  className: string;
  sectionName: string;
  requesterUserId: string;
  requesterRole: string;
  requesterName: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  attachmentName: string | null;
  attachmentMimeType?: string | null;
  attachmentSizeBytes?: number | null;
  attachmentDataUrl?: string | null;
  status: StudentLeaveStatus;
  reviewerName: string | null;
  reviewerNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TeacherLeaveType =
  | "CASUAL"
  | "SICK"
  | "MEDICAL"
  | "EARNED"
  | "PERSONAL"
  | "EMERGENCY"
  | "DUTY"
  | "UNPAID"
  | "OTHER";

export type TeacherLeaveStatus =
  | "DRAFT"
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "WITHDRAWN"
  | "CANCEL_REQUESTED"
  | "CANCELLED";

export type TeacherLeaveDurationMode = "FULL" | "HALF";
export type TeacherLeaveHalfDaySession = "FIRST_HALF" | "SECOND_HALF";

export interface TeacherLeaveAttachment {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType?: string | null;
  storageKey?: string | null;
  storageProvider?: string | null;
}

export interface TeacherLeaveRequestItem {
  id: string;
  schoolId: string;
  teacherId: string;
  teacherName: string;
  requesterUserId: string;
  academicYear?: string;
  leaveType: TeacherLeaveType;
  durationMode?: TeacherLeaveDurationMode;
  halfDaySession?: TeacherLeaveHalfDaySession | null;
  fromDate: string;
  toDate: string;
  daysCount: number;
  reason: string;
  contactNumber?: string | null;
  alternateContact?: string | null;
  attachments?: TeacherLeaveAttachment[];
  status: TeacherLeaveStatus;
  reviewerName?: string | null;
  reviewerNote: string | null;
  substituteTeacherName?: string | null;
  cancellationReason?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherLeaveCategoryRule {
  leaveType: TeacherLeaveType;
  label: string;
  annualQuota: number;
  allowHalfDay: boolean;
  requiresDocumentAfterDays: number | null;
  carryForwardMax: number;
  description: string;
}

export interface TeacherLeavePolicyConfig {
  academicYear: string;
  minNoticeHours: number;
  maxConsecutiveDays: number;
  retrospectiveMedicalDays: number;
  reportingAuthority: string;
  finalApprover: string;
  expectedTurnaround: string;
  emergencyNote: string;
  categories: TeacherLeaveCategoryRule[];
  updatedAt: string;
}

export interface TeacherLeaveBalanceCategoryRow {
  leaveType: TeacherLeaveType;
  label: string;
  entitled: number;
  used: number;
  pending: number;
  remaining: number;
  carryForward: number;
}

export interface TeacherLeaveBalanceSummary {
  academicYear: string;
  totalEntitled: number;
  used: number;
  pending: number;
  remaining: number;
  carryForward: number;
  unpaidTaken: number;
  categories: TeacherLeaveCategoryRule[];
  breakdown: TeacherLeaveBalanceCategoryRow[];
  monthlyHistory: Array<{
    monthKey: string;
    label: string;
    approvedDays: number;
    pendingDays: number;
  }>;
}

export interface TeacherRosterStudentItem {
  id: string;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  className: string;
  sectionName: string;
  rollNumber: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  subjectName: string | null;
  isClassTeacher: boolean;
  dateOfBirth?: string | null;
  gender?: string | null;
  status?: "ACTIVE" | "ON_LEAVE" | "INACTIVE" | "TRANSFERRED" | null;
  photoKey?: string | null;
  guardianEmail?: string | null;
  academicYear?: string | null;
  classTeacherName?: string | null;
  assignedSubjects?: string[];
  monthlyAttendancePct?: number | null;
  examAveragePct?: number | null;
  examGrade?: string | null;
  homeworkSubmittedCount?: number;
  homeworkTotalCount?: number;
}

export type TeacherExamSchedulePaperStatus = "DRAFT" | "PUBLISHED" | "COMPLETED";

export interface TeacherExamPaperOption {
  examId: string;
  examTitle: string;
  examStatus: string;
  examType?: string | null;
  examTypeLabel?: string | null;
  term: string;
  academicYear: string;
  paperId: string;
  className: string;
  sectionName: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  roomName?: string | null;
  maxMarks: number;
  passingMarks: number;
  instructions?: string | null;
  paperStatus?: TeacherExamSchedulePaperStatus | null;
  createdByTeacherId?: string | null;
}

export interface TeacherExamMarkItem {
  examId: string;
  paperId: string;
  studentId: string;
  marksObtained: number | null;
  isAbsent: boolean;
  remarks: string | null;
}

export interface TeacherAttendanceSessionSummary {
  className: string;
  sectionName: string;
  attendanceDate: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  leaveCount: number;
  statusByStudentId: Record<string, string>;
}

export interface TeacherNoticeItem {
  id: string;
  title: string;
  body: string;
  date: string;
  type: string;
}

export type TeacherHomeworkSubmissionType = "FILE" | "LINK" | "TEXT";
export type TeacherHomeworkTargetMode = "ALL" | "SELECTED";

export interface TeacherHomeworkAttachmentItem {
  id: string;
  name: string;
  mimeType?: string | null;
  sizeBytes?: number | null;
  sizeLabel?: string | null;
  storageKey?: string | null;
  externalUrl?: string | null;
}

export interface TeacherHomeworkDraftItem {
  id: string;
  teacherId: string;
  className: string;
  sectionName: string;
  subject: string;
  title: string;
  instructions: string;
  assignedOn: string;
  dueDate: string;
  submissionType: TeacherHomeworkSubmissionType;
  targetMode: TeacherHomeworkTargetMode;
  targetStudentIds: string[];
  attachments: TeacherHomeworkAttachmentItem[];
  updatedAt: string;
}

export interface TeacherHomeworkSettingsState {
  creationPermission: boolean;
  editAssigned: boolean;
  cutoffTime: string;
  autoLock: boolean;
  allowedSubmissionTypes: TeacherHomeworkSubmissionType[];
  allowedFileTypes: string[];
  maxFileSizeMb: number;
  maxFilesPerSubmission: number;
  assignNotify: boolean;
  submitNotify: boolean;
  reminderLead: string;
  updatedAt?: string;
}

export interface TeacherHomeworkSubmissionItem {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber?: string | null;
  status: "PENDING" | "SUBMITTED";
  remarks?: string | null;
  updatedAt?: string;
}

export interface TeacherHomeworkAssignmentSummary {
  id: string;
  className: string;
  sectionName: string;
  subject: string;
  title: string;
  assignedOn: string;
  dueDate: string;
  remarks?: string | null;
  instructions?: string | null;
  submissionType?: TeacherHomeworkSubmissionType;
  targetMode?: TeacherHomeworkTargetMode;
  attachments?: TeacherHomeworkAttachmentItem[];
  totalStudents: number;
  submittedCount: number;
  submissions?: TeacherHomeworkSubmissionItem[];
}

export type TeacherQuestionType =
  | "MCQ"
  | "SHORT"
  | "LONG"
  | "NUMERICAL"
  | "TRUE_FALSE"
  | "FILL_BLANK";

export interface TeacherDailyClassLogItem {
  id: string;
  schoolId: string;
  teacherId: string;
  teacherName: string;
  sessionDate: string;
  periodNumber: number;
  className: string;
  sectionName: string;
  subjectName: string;
  topicTaught: string;
  summary: string | null;
  homeworkNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherMockQuestionItem {
  id: string;
  prompt: string;
  questionType: TeacherQuestionType;
  marks: number;
  options?: string[];
  correctAnswer?: string | null;
}

export interface TeacherMockMarkEntry {
  studentId: string;
  studentName: string;
  marksObtained: number | null;
  isAbsent: boolean;
  remarks: string | null;
  updatedAt: string;
}

export type TeacherMockExamStatus = "DRAFT" | "PUBLISHED" | "COMPLETED";
export type TeacherExamMode = "Offline" | "Online" | "Hybrid";

export interface TeacherMockExamItem {
  id: string;
  schoolId: string;
  teacherId: string;
  teacherName: string;
  title: string;
  examType?: string | null;
  academicSession?: string | null;
  className: string;
  sectionName: string;
  subjectName: string;
  scheduledDate: string;
  startTime?: string | null;
  endTime?: string | null;
  venue?: string | null;
  durationMinutes: number;
  examMode?: TeacherExamMode | null;
  totalMarks: number;
  passingMarks: number;
  gradingSystem?: string | null;
  shuffleQuestions?: boolean;
  showResultsToStudents?: boolean;
  addToExamSchedule?: boolean;
  showInstructionsBeforeStart?: boolean;
  allowAttachments?: boolean;
  preventSwitching?: boolean;
  instructionDisplayTime?: string | null;
  examLanguage?: string | null;
  additionalGuidelines?: string | null;
  instructions: string | null;
  status: TeacherMockExamStatus;
  questions: TeacherMockQuestionItem[];
  marks: TeacherMockMarkEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface TeacherQuestionPaperQuestion {
  id: string;
  sourceQuestionBankId?: string | null;
  prompt: string;
  questionType: TeacherQuestionType;
  marks: number;
  options?: string[];
  answerKey?: string | null;
}

export interface TeacherQuestionPaperSection {
  id: string;
  title: string;
  instructions: string | null;
  questions: TeacherQuestionPaperQuestion[];
}

export type TeacherQuestionPaperStatus = "DRAFT" | "FINALIZED";
export type TeacherQuestionSetType = "Practice Set" | "Mock Test" | "Assignment" | "Revision Set";
export type TeacherQuestionDifficulty = "Easy" | "Medium" | "Hard";
export type TeacherQuestionBankCategory = "mine" | "shared" | "archived";

export interface TeacherQuestionBankItem {
  id: string;
  schoolId: string;
  teacherId: string;
  teacherName: string;
  prompt: string;
  questionType: TeacherQuestionType;
  difficulty: TeacherQuestionDifficulty;
  className: string;
  sectionName: string;
  subjectName: string;
  marks: number;
  options?: string[];
  singleCorrect?: boolean;
  correctOptionIndices?: number[];
  answerKey?: string | null;
  explanation?: string | null;
  imageDataUrl?: string | null;
  explanationImageDataUrl?: string | null;
  tags: string[];
  category: TeacherQuestionBankCategory;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherQuestionPaperItem {
  id: string;
  schoolId: string;
  teacherId: string;
  teacherName: string;
  examId: string | null;
  paperId: string | null;
  title: string;
  term: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  durationMinutes: number;
  maxMarks: number;
  instructions: string | null;
  status: TeacherQuestionPaperStatus;
  setType?: TeacherQuestionSetType | null;
  sections: TeacherQuestionPaperSection[];
  createdAt: string;
  updatedAt: string;
}

export type TeacherSyllabusTopicStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED";

export interface TeacherSyllabusTopicItem {
  id: string;
  title: string;
  periods: number;
  status: TeacherSyllabusTopicStatus;
}

export interface TeacherSyllabusUnitItem {
  id: string;
  teacherId: string;
  teacherName: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  subjectCode?: string | null;
  unitTitle: string;
  targetDate: string | null;
  topics: TeacherSyllabusTopicItem[];
  createdAt: string;
  updatedAt: string;
}

export type TeacherLessonPlanStatus = "DRAFT" | "PENDING" | "IN_PROGRESS" | "COMPLETED";

export interface TeacherLessonPlanTimelineStep {
  label: string;
  durationMins: number;
}

export interface TeacherLessonPlanItem {
  id: string;
  teacherId: string;
  teacherName: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  chapter: string;
  topicTitle: string;
  plannedDate: string;
  periodsCount: number;
  teachingMethod: string;
  objectives: string[];
  resources: string | null;
  timeline: TeacherLessonPlanTimelineStep[];
  status: TeacherLessonPlanStatus;
  templateKey?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherLessonPlanTemplateItem {
  key: string;
  title: string;
  subtitle: string;
  description: string;
  defaultPeriods: number;
  teachingMethod: string;
  objectivesStarter: string[];
  timeline: TeacherLessonPlanTimelineStep[];
  tone: "purple" | "green" | "amber";
}

export interface TeacherPortalPayload {
  linked: boolean;
  isPreviewMode: boolean;
  schoolInfo?: PortalSchoolInfoSummary | null;
  teacherOptions?: Array<{ id: string; fullName: string; department: string }>;
  teacher: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string | null;
    phone: string;
    department: string;
    designation: string;
    weeklyLoadPeriods: number;
    subjects: string[];
    assignedClasses: string[];
  } | null;
  classAssignments: Array<{
    id: string;
    className: string;
    sectionName?: string;
    subjectCode?: string;
    subjectName: string;
    subjectCategory?: string;
    academicYear: string;
    weeklyPeriods: number;
    isClassTeacher?: boolean;
  }>;
  linkedStudents: Array<{
    id: string;
    studentId: string;
    studentName: string;
    className: string | null;
    sectionName: string | null;
    subjectName: string | null;
    relationType: string;
    isClassTeacher: boolean;
  }>;
  rosterStudents?: TeacherRosterStudentItem[];
  linkedGuardians: Array<{
    id: string;
    guardianId: string;
    guardianName: string;
    phone: string;
    relationType: string;
    canCommunicate: boolean;
  }>;
  upcomingEvents: Array<{
    id: string;
    title: string;
    eventType: string;
    startDate: string;
    startTime?: string | null;
    endTime?: string | null;
    venue?: string | null;
    description?: string | null;
    classScope?: string | null;
  }>;
  timetableSlots?: Array<{
    id: string;
    className: string;
    sectionName: string;
    dayOfWeek: string;
    periodNumber: number;
    startTime: string;
    endTime: string;
    subjectName: string;
    subjectCode?: string | null;
    teacherName?: string | null;
    academicYear?: string | null;
    roomNumber: string | null;
  }>;
  classTimetableSlots?: Array<{
    id: string;
    className: string;
    sectionName: string;
    dayOfWeek: string;
    periodNumber: number;
    startTime: string;
    endTime: string;
    subjectName: string;
    subjectCode?: string | null;
    teacherName?: string | null;
    academicYear?: string | null;
    roomNumber: string | null;
  }>;
  attendanceDate?: string;
  todayAttendanceSessions?: TeacherAttendanceSessionSummary[];
  assignedExamPapers?: TeacherExamPaperOption[];
  existingExamMarks?: TeacherExamMarkItem[];
  notices?: TeacherNoticeItem[];
  homeworkAssignments?: TeacherHomeworkAssignmentSummary[];
  homeworkDrafts?: TeacherHomeworkDraftItem[];
  homeworkSettings?: TeacherHomeworkSettingsState;
  dailyClassLogs?: TeacherDailyClassLogItem[];
  lessonPlans?: TeacherLessonPlanItem[];
  lessonPlanTemplates?: TeacherLessonPlanTemplateItem[];
  syllabusUnits?: TeacherSyllabusUnitItem[];
  mockExams?: TeacherMockExamItem[];
  questionPapers?: TeacherQuestionPaperItem[];
  questionBankItems?: TeacherQuestionBankItem[];
  notifications?: PortalNotificationItem[];
  leaveRequests?: TeacherLeaveRequestItem[];
  leavePolicy?: TeacherLeavePolicyConfig;
  leaveBalance?: TeacherLeaveBalanceSummary;
  studentLeaveRequests?: StudentLeaveApplicationItem[];
  contactVerification?: {
    email: string | null;
    phone: string | null;
    emailVerified: boolean;
    phoneVerified: boolean;
    requiresEmailVerification: boolean;
    requiresPhoneVerification: boolean;
    requiresVerification: boolean;
  } | null;
}
