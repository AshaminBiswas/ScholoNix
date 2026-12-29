export type SaaSPlanValue = "ESSENTIAL" | "PROFESSIONAL" | "ENTERPRISE" | "CUSTOM";

export type AuthorizedCampusRole = "STUDENT" | "PARENT" | "TEACHER";
export type MobileAppSurface = "campus" | "driver";
export type MobileLocale = "en" | "hi" | "bn" | "ar";
export type ThemePreference = "light" | "dark" | "system";

export type FeatureModuleKey =
  | "admissions"
  | "enquiries"
  | "admittedStudents"
  | "academics"
  | "students"
  | "parents"
  | "teachers"
  | "staff"
  | "attendance"
  | "feeLedgers"
  | "examsResults"
  | "reportsExport"
  | "communications"
  | "smsAlerts"
  | "customFields"
  | "crmIntegration"
  | "portalAdmin"
  | "portalTeacher"
  | "portalParent"
  | "portalStudent"
  | "transportLiveGps"
  | "resources"
  | "library"
  | "leaderboard"
  | "documents"
  | "idCards"
  | "multiBranch"
  | "apiAccess";

export type ModuleEntitlementMap = Record<FeatureModuleKey, boolean>;

export interface PortalEntitlementFlags {
  portalAdmin: boolean;
  portalTeacher: boolean;
  portalParent: boolean;
  portalStudent: boolean;
}

export interface TenantLimits {
  maxStudents: number;
  maxStaff: number;
  maxTeachers: number;
  maxBranches: number;
  maxStorageMb: number;
}

export interface EffectiveTenantEntitlements {
  planTier: SaaSPlanValue;
  planCode: string;
  planName: string;
  modules: ModuleEntitlementMap;
  portals: PortalEntitlementFlags;
  limits: TenantLimits;
  overriddenKeys: FeatureModuleKey[];
}

export interface MobileAuthUser {
  id: string;
  loginId: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  role: string;
  activeRole?: string | null;
  authorizedRoles: AuthorizedCampusRole[];
  schoolId: string | null;
  mustChangePassword: boolean;
  passwordStatus: string;
  termsAcceptedAt?: string | null;
  termsAcceptedVersion?: string | null;
}

export interface MobileContactVerificationState {
  userId: string;
  role: string;
  email: string | null;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  emailVerifiedAt: string | null;
  phoneVerifiedAt: string | null;
  requiresEmailVerification: boolean;
  requiresPhoneVerification: boolean;
  requiresVerification: boolean;
}

export interface MobileSchoolSummary {
  id: string;
  name: string;
  slug: string;
  country?: string | null;
  logoUrl?: string | null;
}

export interface MobileLifecycleSummary {
  subscriptionStatus?: string;
  status?: string;
  expiresAt?: string | null;
  trialEndsAt?: string | null;
  isSuspended?: boolean;
}

export interface MobileAuthResponse {
  success: true;
  token: string;
  expiresAt: string;
  user: MobileAuthUser;
  school: MobileSchoolSummary | null;
  entitlements: EffectiveTenantEntitlements | null;
  lifecycle?: MobileLifecycleSummary | null;
}

export interface MobileMeResponse {
  success: true;
  user: MobileAuthUser;
  school: MobileSchoolSummary | null;
  entitlements: EffectiveTenantEntitlements | null;
  lifecycle?: MobileLifecycleSummary | null;
}

export interface PortalSchoolInfoSummary {
  name: string;
  code: string;
  affiliationBoard: string;
  category: string;
  city?: string | null;
  state?: string | null;
}

export interface PortalAttendanceMonthlyItem {
  monthKey: string;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  leaveDays: number;
  totalDays: number;
  attendancePct: number;
}

export interface PortalAttendanceRecordItem {
  id: string;
  date: string;
  status: string;
  remarks?: string | null;
  markedAt?: string | null;
}

export interface PortalAttendanceSummary {
  attendancePct: number;
  presentDays: number;
  absentDays: number;
  lateDays?: number;
  leaveDays: number;
  totalDays?: number;
  publishedToParents?: boolean;
  recent?: PortalAttendanceRecordItem[];
  records?: PortalAttendanceRecordItem[];
  monthlyBreakdown?: PortalAttendanceMonthlyItem[];
}

export interface PortalFeeReceiptItem {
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
}

export interface PortalFeeAssignmentItem {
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
}

export interface PortalFeeInvoiceItem {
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
}

export interface PortalFeeStructureLineItem {
  id: string;
  feeHeadId?: string;
  feeHeadName: string;
  category: string;
  amountPaise: number;
  dueDate?: string | null;
  frequency?: string;
  mandatory?: boolean;
}

export interface PortalFeeStructureItem {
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
  lines: PortalFeeStructureLineItem[];
}

export interface PortalFeePaymentConfigSummary {
  isUpiActive: boolean;
  receiverType: "UPI_ID" | "MOBILE_UPI" | "GATEWAY_PSP";
  upiId: string | null;
  receiverPhone?: string | null;
  payeeName: string;
  settlementMode: "DIRECT_UPI_UTR" | "PSP_WEBHOOK" | "SANDBOX_INSTANT";
  enabledPaymentMethods?: string[];
}

export type PortalFeeOrderStatus =
  | "CREATED"
  | "INITIATED"
  | "AWAITING_VERIFICATION"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED"
  | "AMOUNT_MISMATCH";

export interface PortalFeePaymentOrderItem {
  id: string;
  orderId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  feeLabels: string[];
  assignmentIds: string[];
  categories: string[];
  amountPaise: number;
  paymentMode: "UPI" | "CARD" | "NETBANKING";
  receiverUpiId: string | null;
  receiverPhone?: string | null;
  receiverName: string | null;
  upiUri: string | null;
  submittedUtr: string | null;
  status: PortalFeeOrderStatus;
  failureCode: string | null;
  failureReason: string | null;
  receiptNumber: string | null;
  expiresAt: string;
  settledAt: string | null;
  createdAt: string;
}

export interface PortalFeeSummary {
  totalFeePaise?: number;
  totalDuePaise?: number;
  concessionPaise?: number;
  paidPaise: number;
  outstandingPaise: number;
  recentReceipts: PortalFeeReceiptItem[];
  feeAssignments?: PortalFeeAssignmentItem[];
  feeStructures?: PortalFeeStructureItem[];
  transactions?: PortalFeeReceiptItem[];
  invoices?: PortalFeeInvoiceItem[];
  paymentConfig?: PortalFeePaymentConfigSummary;
  pendingOrders?: PortalFeePaymentOrderItem[];
}

export interface PortalHomeworkItem {
  id: string;
  title: string;
  subject: string;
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
}

export interface PortalExamResultItem {
  id: string;
  examId?: string;
  term: string;
  examTitle?: string;
  academicYear?: string;
  examDate?: string | null;
  status?: string;
  subject: string;
  marksObtained: number;
  maxMarks: number;
  grade: string;
  remarks?: string | null;
  classRank?: number | null;
}

export interface PortalExamScheduleItem {
  id: string;
  examId?: string;
  examTitle: string;
  term?: string;
  academicYear?: string;
  examType?: string | null;
  className?: string;
  sectionName?: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  roomName?: string | null;
  maxMarks: number;
  passingMarks?: number;
  instructions?: string | null;
  status?: string;
}

export interface PortalTimetableSlotItem {
  id: string;
  dayOfWeek: string;
  periodNumber: number;
  startTime: string;
  endTime: string;
  subjectName: string;
  subjectCode?: string | null;
  teacherName?: string | null;
  academicYear?: string | null;
  className?: string;
  sectionName?: string;
  roomNumber?: string | null;
}

export interface PortalEventItem {
  id: string;
  title: string;
  eventType: string;
  categoryName?: string | null;
  startDate: string;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  venue?: string | null;
  description?: string | null;
  classScope?: string | null;
  organizerName?: string | null;
  status?: string | null;
  isFeatured?: boolean;
}

export interface PortalEventLiveUpdateItem {
  id: string;
  eventId: string;
  eventTitle?: string;
  sessionTitle: string;
  scheduleDate: string;
  startTime: string;
  endTime: string;
  venueName?: string | null;
  coordinatorName?: string | null;
  status: string;
  notes?: string | null;
}

export interface PortalNotificationItem {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read?: boolean;
  isRead?: boolean;
  category?: string;
}

export type StudyResourceStorageProvider = "imagekit" | "r2" | "local" | "memory";

export type StudyResourceVisibility = "PUBLISHED" | "DRAFT" | "SCHEDULED";

export type StudyResourceShareMode =
  | "SPECIFIC_CLASS"
  | "MULTIPLE_CLASSES"
  | "SELECTED_STUDENTS"
  | "SHARED_WITH_ME";

export interface StudyResourceAttachmentItem {
  id: string;
  storageKey: string | null;
  storageProvider?: StudyResourceStorageProvider | null;
  fileId?: string | null;
  fileName: string;
  fileExtension: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  externalUrl?: string | null;
}

export interface StudyResourceStorageInfo {
  activeProvider: StudyResourceStorageProvider;
  imagekitConfigured: boolean;
  r2Configured: boolean;
  maxFileSizeBytes: number;
}

export interface PortalStudyResourceItem {
  id: string;
  title: string;
  topic?: string | null;
  resourceType?: string;
  subjectName?: string;
  className?: string;
  sectionName?: string;
  folderName?: string | null;
  description?: string | null;
  noteContent?: string | null;
  externalUrl?: string | null;
  storageKey?: string | null;
  storageProvider?: StudyResourceStorageProvider | null;
  fileId?: string | null;
  mimeType?: string | null;
  fileName?: string | null;
  fileExtension?: string | null;
  fileSizeBytes?: number | null;
  pageCount?: number | null;
  attachments?: StudyResourceAttachmentItem[];
  visibility?: StudyResourceVisibility;
  shareMode?: StudyResourceShareMode;
  targetClasses?: Array<{ className: string; sectionName: string }>;
  targetStudentIds?: string[];
  sharedWithTeacherIds?: string[];
  availableFrom?: string | null;
  expiresAt?: string | null;
  allowDownload?: boolean;
  allowView?: boolean;
  uploadedByUserId?: string;
  uploadedByName?: string;
  uploadedByRole?: string;
  uploadedAt?: string;
  updatedAt?: string;
  status?: string;
  downloadCount?: number;
  downloadUrl?: string;
  durationSeconds?: number | null;
  thumbnailUrl?: string | null;
  academicYear?: string | null;
  subject?: string;
  type?: string;
  url?: string;
}

export interface StudyResourcesWorkspaceResponse {
  success: true;
  workspace: {
    schoolId: string;
    schoolName: string;
    schoolSlug?: string;
    canUpload: boolean;
    canManageAll: boolean;
    viewerUserId?: string;
    availableClasses: Array<{ name: string; sections: string[] }>;
    availableSubjects: string[];
    storageInfo?: StudyResourceStorageInfo;
    summary?: {
      totalResources: number;
      pdfCount: number;
      notesCount: number;
      worksheetCount: number;
      presentationCount: number;
      videoCount?: number;
      archiveCount?: number;
      draftCount?: number;
      scheduledCount?: number;
      sharedWithMeCount?: number;
      folderCount: number;
      totalDownloads: number;
    };
    resources: PortalStudyResourceItem[];
  };
}

export interface PortalStudentSummary {
  id: string;
  studentName: string;
  admissionNumber: string;
  currentGrade: string;
  currentSection: string;
  currentAcademicYear: string;
  currentRollNumber?: string | null;
  status: string;
  email?: string | null;
  phone?: string | null;
  photoUrl?: string | null;
}

export interface StudentPortalPayload {
  linked: boolean;
  isPreviewMode?: boolean;
  schoolInfo?: PortalSchoolInfoSummary | null;
  student: PortalStudentSummary | null;
  studentOptions?: Array<{
    id: string;
    studentName: string;
    grade: string;
  }>;
  attendanceSummary: PortalAttendanceSummary;
  subjects: Array<{
    id: string;
    code?: string;
    name: string;
    category?: string;
    teacherName?: string | null;
    weeklyPeriods?: number;
  }>;
  homework: PortalHomeworkItem[];
  examResults: PortalExamResultItem[];
  examSchedules?: PortalExamScheduleItem[];
  publishedExamSchedules?: PortalExamScheduleItem[];
  feeSummary: PortalFeeSummary;
  timetable?: PortalTimetableSlotItem[];
  timetableSlots?: PortalTimetableSlotItem[];
  events?: PortalEventItem[];
  upcomingEvents?: PortalEventItem[];
  studyResources?: PortalStudyResourceItem[];
  notifications?: PortalNotificationItem[];
  leaveRequests?: StudentLeaveApplicationItem[];
  notices?: Array<{
    id: string;
    title: string;
    body: string;
    publishedAt: string;
  }>;
}

export interface ParentWardSummary {
  studentId: string;
  studentName: string;
  grade: string;
  section: string;
}

export interface ParentPortalPayload {
  linked: boolean;
  isPreviewMode?: boolean;
  schoolInfo?: PortalSchoolInfoSummary | null;
  guardian: {
    id: string;
    fullName: string;
    phone?: string | null;
    email?: string | null;
  } | null;
  children: ParentWardSummary[];
  selectedChild: PortalStudentSummary | null;
  attendanceSummary: PortalAttendanceSummary;
  subjects?: StudentPortalPayload["subjects"];
  feeSummary: PortalFeeSummary;
  examResults: PortalExamResultItem[];
  examSchedules?: PortalExamScheduleItem[];
  publishedExamSchedules?: PortalExamScheduleItem[];
  homework?: PortalHomeworkItem[];
  studyResources?: PortalStudyResourceItem[];
  teachers: Array<{
    id: string;
    fullName?: string;
    name?: string;
    designation?: string;
    subjectName?: string;
    subject?: string;
    phone?: string | null;
    email?: string | null;
  }>;
  communications: Array<{
    id: string;
    subject?: string | null;
    title?: string;
    body?: string;
    message?: string;
    channel?: string;
    createdAt?: string;
    sentAt?: string;
    senderName?: string | null;
  }>;
  timetable?: PortalTimetableSlotItem[];
  timetableSlots?: PortalTimetableSlotItem[];
  events?: PortalEventItem[];
  upcomingEvents?: PortalEventItem[];
  notifications?: PortalNotificationItem[];
  leaveRequests?: StudentLeaveApplicationItem[];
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
  subjectName?: string | null;
  isClassTeacher?: boolean;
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

export interface TeacherStudentsAttendanceReportRow {
  studentId: string;
  studentName: string;
  rollNumber: string | null;
  admissionNumber: string;
  className: string;
  sectionName: string;
  photoKey: string | null;
  dateStatus: "PRESENT" | "ABSENT" | "LATE" | "ON_LEAVE" | "UNMARKED";
  monthlyPresentDays: number;
  monthlyAbsentDays: number;
  monthlyLeaveDays: number;
  monthlyTotalDays: number;
  monthlyAttendancePct: number | null;
}

export interface TeacherStudentsPerformanceSubjectRow {
  subjectName: string;
  averagePct: number;
  highestMarks: number;
  maxMarks: number;
  topScorerName: string | null;
  gradedCount: number;
}

export interface TeacherStudentsPerformanceStudentRow {
  studentId: string;
  studentName: string;
  rollNumber: string | null;
  admissionNumber: string;
  className: string;
  sectionName: string;
  photoKey: string | null;
  obtainedMarks: number;
  maxMarks: number;
  percentage: number;
  resultStatus: "PASS" | "FAIL" | "ABSENT";
  grade: string;
}

export interface TeacherStudentsReportSummary {
  filters: {
    className: string;
    sectionName: string;
    date: string;
    month: string;
    examId: string | null;
    academicYear: string | null;
  };
  availableExams: Array<{
    examId: string;
    title: string;
    academicYear: string;
    term: string;
    status: string;
  }>;
  availableAcademicYears: string[];
  availableClassSections: Array<{
    className: string;
    sectionName: string;
    studentCount: number;
  }>;
  totalStudents: number;
  attendance: {
    monthLabel: string;
    workingDays: number;
    total: number;
    present: number;
    absent: number;
    onLeave: number;
    late: number;
    ratePct: number | null;
    classAvgPct: number | null;
    rows: TeacherStudentsAttendanceReportRow[];
  };
  performance: {
    examId: string | null;
    examTitle: string | null;
    overallPct: number | null;
    averageMarks: number | null;
    averageMaxMarks: number | null;
    highestMarks: number | null;
    lowestMarks: number | null;
    passRatePct: number | null;
    subjectAverages: TeacherStudentsPerformanceSubjectRow[];
    rows: TeacherStudentsPerformanceStudentRow[];
  };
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

export type TeacherExamSchedulePaperStatus = "DRAFT" | "PUBLISHED" | "COMPLETED";

export interface TeacherExamPaperOption {
  examId: string;
  examTitle: string;
  examStatus?: string;
  examType?: string | null;
  examTypeLabel?: string | null;
  term?: string;
  academicYear?: string;
  paperId: string;
  className: string;
  sectionName: string;
  subjectName: string;
  examDate?: string;
  startTime?: string;
  endTime?: string;
  roomName?: string | null;
  maxMarks: number;
  passingMarks?: number;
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

export interface TeacherLeaveAttachmentItem {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType?: string | null;
  storageKey?: string | null;
  storageProvider?: string | null;
}

export interface TeacherLeaveRequestItem {
  id: string;
  leaveType: string;
  academicYear?: string;
  durationMode?: "FULL" | "HALF";
  halfDaySession?: "FIRST_HALF" | "SECOND_HALF" | null;
  fromDate?: string;
  toDate?: string;
  startDate?: string;
  endDate?: string;
  daysCount?: number;
  reason: string;
  contactNumber?: string | null;
  alternateContact?: string | null;
  attachments?: TeacherLeaveAttachmentItem[];
  status: string;
  reviewerName?: string | null;
  reviewerNote?: string | null;
  substituteTeacherName?: string | null;
  cancellationReason?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface TeacherLeaveCategoryRule {
  leaveType: string;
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
  updatedAt?: string;
}

export interface TeacherLeaveBalanceCategoryRow {
  leaveType: string;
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

export interface TeacherPortalPayload {
  linked: boolean;
  isPreviewMode?: boolean;
  schoolInfo?: PortalSchoolInfoSummary | null;
  attendanceDate?: string;
  teacher: {
    id: string;
    fullName: string;
    employeeCode: string;
    email?: string | null;
    phone?: string | null;
    designation: string;
    department: string;
    weeklyLoadPeriods: number;
    subjects?: string[];
    assignedClasses: string[];
  } | null;
  teacherOptions?: Array<{
    id: string;
    fullName: string;
    department: string;
  }>;
  classAssignments: Array<{
    id: string;
    className: string;
    sectionName: string;
    subjectCode?: string;
    subjectName: string;
    subjectCategory?: string;
    academicYear?: string;
    weeklyPeriods?: number;
    isClassTeacher?: boolean;
  }>;
  linkedStudents: Array<{
    id: string;
    studentId: string;
    studentName: string;
    className?: string | null;
    sectionName?: string | null;
    subjectName?: string | null;
    isClassTeacher?: boolean;
  }>;
  rosterStudents?: TeacherRosterStudentItem[];
  linkedGuardians?: Array<{
    id: string;
    guardianId: string;
    guardianName: string;
    phone: string;
    relationType: string;
    canCommunicate: boolean;
  }>;
  todayAttendanceSessions?: TeacherAttendanceSessionSummary[];
  assignedExamPapers?: TeacherExamPaperOption[];
  existingExamMarks?: TeacherExamMarkItem[];
  examMarks?: TeacherExamMarkItem[];
  homeworkAssignments?: TeacherHomeworkAssignmentSummary[];
  homeworkDrafts?: TeacherHomeworkDraftItem[];
  homeworkSettings?: TeacherHomeworkSettingsState;
  notices?: TeacherNoticeItem[];
  leaveRequests?: TeacherLeaveRequestItem[];
  leavePolicy?: TeacherLeavePolicyConfig;
  leaveBalance?: TeacherLeaveBalanceSummary;
  studentLeaveRequests?: StudentLeaveApplicationItem[];
  timetableSlots?: PortalTimetableSlotItem[];
  classTimetableSlots?: PortalTimetableSlotItem[];
  timetable?: PortalTimetableSlotItem[];
  upcomingEvents?: PortalEventItem[];
  events?: PortalEventItem[];
  notifications?: PortalNotificationItem[];
  dailyClassLogs?: TeacherDailyClassLogItem[];
  lessonPlans?: TeacherLessonPlanItem[];
  lessonPlanTemplates?: TeacherLessonPlanTemplateItem[];
  syllabusUnits?: TeacherSyllabusUnitItem[];
  mockExams?: TeacherMockExamItem[];
  questionPapers?: TeacherQuestionPaperItem[];
  questionBankItems?: TeacherQuestionBankItem[];
  contactVerification?: MobileContactVerificationState | null;
}

export interface MobileTransportStop {
  id: string;
  stopName: string;
  pickupTime: string;
  dropTime: string;
  sequenceOrder: number;
  landmark?: string | null;
  lat?: number | null;
  lng?: number | null;
  geofenceRadiusM?: number | null;
}

export interface MobileTransportEtaSummary {
  etaMinutes: number | null;
  estimatedArrivalIso: string | null;
  distanceRemainingMeters: number | null;
  nextStopName: string | null;
  expectedSchoolArrivalIso: string | null;
  isEstimate: true;
  provider: "osrm" | "route-geometry" | "unavailable";
  unavailableReason: string | null;
}

export interface MobileActiveTripSummary {
  id: string;
  status: string;
  tripMode?: "PICKUP" | "DROP";
  driverName?: string | null;
  vehicleCode?: string | null;
  currentLat: number | null;
  currentLng: number | null;
  speedKmh: number | null;
  heading?: number | null;
  accuracyM?: number | null;
  liveStage?: string | null;
  deviatedFromRoute?: boolean;
  eta?: MobileTransportEtaSummary | null;
  startedAt?: string;
  updatedAt: string;
  checkpointsCount?: number;
  sosReason?: string | null;
  pauseReason?: string | null;
  cancelReason?: string | null;
}

export interface MobileTransportUpdateItem {
  id: string;
  category: "LIVE" | "ALERT" | "ANNOUNCEMENT";
  badge: string;
  title: string;
  message: string;
  timestamp: string;
  unread?: boolean;
  stopName?: string | null;
}

export interface MobileTransportInfo {
  assigned: boolean;
  liveGpsEnabled?: boolean;
  busNumber: string | null;
  registrationNumber: string | null;
  capacity: number | null;
  allocatedSeats?: number | null;
  vehicleType?: "BUS" | "MINI_BUS" | "VAN" | null;
  vehicleStatus?: "ACTIVE" | "MAINTENANCE" | "INACTIVE" | null;
  allocationRef?: string | null;
  tripMode?: "BOTH_WAYS" | "PICKUP_ONLY" | "DROP_ONLY" | null;
  routeStatus?: "ACTIVE" | "SUSPENDED" | null;
  routeName: string | null;
  routeCode: string | null;
  schoolLat?: number | null;
  schoolLng?: number | null;
  schoolName?: string | null;
  distanceMeters?: number | null;
  durationSeconds?: number | null;
  routeGeometryJson?: Array<[number, number]> | null;
  yourStop: string | null;
  pickupTime: string | null;
  dropTime: string | null;
  driverName: string | null;
  driverPhone: string | null;
  attendantName: string | null;
  attendantPhone: string | null;
  emergencyContact?: string | null;
  stops: MobileTransportStop[];
  activeTrip: MobileActiveTripSummary | null;
  updates?: MobileTransportUpdateItem[];
}

export interface MobileTransportResponse {
  success: true;
  transport: MobileTransportInfo;
}

export interface TransportVehicleRecord {
  id: string;
  schoolId: string;
  vehicleCode: string;
  registrationNumber: string;
  vehicleType: "BUS" | "MINI_BUS" | "VAN";
  seatingCapacity: number;
  driverName: string;
  driverPhone: string;
  attendantName: string | null;
  attendantPhone: string | null;
  emergencyContact: string;
  status: "ACTIVE" | "MAINTENANCE" | "INACTIVE";
  createdAt: string;
  updatedAt: string;
}

export interface TransportStopRecord {
  id: string;
  stopOrder: number;
  stopName: string;
  pickupTime: string;
  dropTime: string;
  landmark: string | null;
  monthlyFeeInr: number | null;
}

export interface TransportRouteRecord {
  id: string;
  schoolId: string;
  routeCode: string;
  routeName: string;
  vehicleId: string | null;
  vehicleCode: string | null;
  registrationNumber: string | null;
  driverName: string | null;
  driverPhone: string | null;
  attendantName: string | null;
  emergencyContact: string | null;
  seatingCapacity: number;
  allocatedSeats: number;
  status: "ACTIVE" | "SUSPENDED";
  stops: TransportStopRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface StudentTransportAllocationRecord {
  id: string;
  schoolId: string;
  allocationRef: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  routeId: string;
  routeCode: string;
  routeName: string;
  stopId: string;
  stopName: string;
  pickupTime: string;
  dropTime: string;
  vehicleCode: string | null;
  registrationNumber: string | null;
  driverName: string | null;
  driverPhone: string | null;
  attendantName: string | null;
  emergencyContact: string | null;
  tripMode: "BOTH_WAYS" | "PICKUP_ONLY" | "DROP_ONLY";
  status: "ACTIVE" | "RELEASED";
  allocatedAt: string;
  releasedAt: string | null;
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransportWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  canManageTransport: boolean;
  viewerRole: string;
  summary: {
    totalVehicles: number;
    activeVehicles: number;
    totalRoutes: number;
    totalStops: number;
    totalSeatCapacity: number;
    activeAllocatedStudents: number;
  };
  vehicles: TransportVehicleRecord[];
  routes: TransportRouteRecord[];
  allocations: StudentTransportAllocationRecord[];
}

export type LiveBusTripMode = "PICKUP" | "DROP";
export type LiveBusTripStatus =
  | "IN_PROGRESS"
  | "PAUSED"
  | "SOS_ALERT"
  | "COMPLETED"
  | "CANCELLED";
export type LiveBusCheckpointAction = "BOARDED" | "DROPPED" | "ABSENT";

export interface LiveBusCheckpointItem {
  id: string;
  studentId: string;
  studentName: string;
  stopName: string;
  action: LiveBusCheckpointAction;
  recordedAt: string;
}

export interface LiveBusTripRecord {
  id: string;
  schoolId: string;
  routeId: string;
  routeName: string;
  vehicleId: string;
  vehicleCode: string | null;
  driverUserId: string;
  driverName: string;
  tripMode: LiveBusTripMode;
  status: LiveBusTripStatus;
  liveStage?: string | null;
  startedAt: string;
  endedAt: string | null;
  lastLat: number | null;
  lastLng: number | null;
  lastSpeedKmh: number | null;
  lastHeading: number | null;
  lastAccuracyM?: number | null;
  lastPingAt: string | null;
  sosReason: string | null;
  pauseReason?: string | null;
  cancelReason?: string | null;
  checkpoints: LiveBusCheckpointItem[];
}

export interface LiveBusPosition {
  tripId: string;
  schoolId: string;
  vehicleId: string;
  lat: number;
  lng: number;
  speedKmh: number | null;
  heading: number | null;
  recordedAt: string;
  status: LiveBusTripStatus;
}

export interface LiveBusTripEvent {
  type: "CONNECTED" | "LOCATION" | "CHECKPOINT" | "SOS" | "ENDED" | "HEARTBEAT";
  tripId: string;
  schoolId: string;
  timestamp: string;
  payload: Record<string, unknown>;
}

export interface LiveBusWorkspaceSnapshot {
  schoolId: string;
  activeTrips: LiveBusTripRecord[];
  recentTrips: LiveBusTripRecord[];
  livePositions: Record<string, LiveBusPosition>;
  activeViewerCounts: Record<string, number>;
}

export interface MobileSettingsState {
  preferences: {
    locale: MobileLocale;
    themeMode: ThemePreference;
    fontSize: "small" | "medium" | "large";
    wifiOnlyVideo: boolean;
    downloadOverMobileData: boolean;
  };
  notifications: {
    academicUpdates: boolean;
    feeAlerts: boolean;
    attendanceAlerts: boolean;
    noticesAlerts: boolean;
    transportAlerts: boolean;
    supportUpdates: boolean;
    pushChannel: boolean;
    emailChannel: boolean;
  };
  security: {
    twoFactorEnabled: boolean;
    emailVerified: boolean;
    phoneVerified: boolean;
    devices: Array<{
      id: string;
      name: string;
      platform: string;
      lastActiveAt: string;
      current: boolean;
    }>;
  };
  privacy: {
    profileVisibility: "school" | "class" | "private";
    analyticsOptIn: boolean;
    dataSharingConsent: boolean;
  };
  profileOverrides: {
    displayName?: string;
    phone?: string;
    email?: string;
    address?: string;
    secondaryGuardian?: string;
  };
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

export interface MobileLeaveRequestItem {
  id: string;
  applicationCode?: string;
  studentId?: string;
  studentName?: string;
  leaveType?: string;
  fromDate: string;
  toDate: string;
  daysCount?: number;
  reason: string;
  attachmentName?: string | null;
  status: string;
  reviewerName?: string | null;
  reviewerNote?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface MobileSupportTicketItem {
  id: string;
  ticketCode: string;
  category: string;
  subject: string;
  description: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  createdAt: string;
  messages: Array<{
    id: string;
    senderName: string;
    body: string;
    createdAt: string;
  }>;
}

export interface MobileFeePayResponse {
  success: true;
  status: "SUCCESS" | "PENDING_GATEWAY_CONFIRMATION";
  orderId?: string;
  order?: PortalFeePaymentOrderItem;
  amountPaise?: number;
  studentId?: string;
  paymentMethod?: "UPI" | "CARD" | "NET_BANKING";
  checkout?: {
    orderId: string;
    amountPaise: number;
    amountRupees: number;
    upiUri: string;
    qrImage?: string;
    pspPaymentUrl?: string;
    intentLinks?: Record<string, string>;
    vpa: string;
    merchantName: string;
  } | null;
  receipt?: Record<string, unknown>;
  feeSummary?: PortalFeeSummary;
  message?: string;
}

export interface MobileFeeOrderMutationResponse {
  success: true;
  settled?: boolean;
  order: PortalFeePaymentOrderItem;
  checkout?: {
    orderId: string;
    amountPaise: number;
    amountRupees: number;
    upiUri: string;
    qrImage?: string;
    vpa: string;
    merchantName: string;
  } | null;
  receipt?: Record<string, unknown>;
  feeSummary?: PortalFeeSummary;
  message?: string;
}

export interface MobileNoticeAttachment {
  id: string;
  name: string;
  fileUrl: string | null;
  mimeType: string | null;
  sizeKb: number | null;
}

export interface MobileSchoolNoticeItem {
  id: string;
  circularNumber: string;
  title: string;
  body: string;
  category: "NOTICE" | "CIRCULAR" | "ANNOUNCEMENT" | "HOLIDAY" | "EXAM" | "FEE" | string;
  priority: "NORMAL" | "IMPORTANT" | "URGENT" | string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED" | string;
  isPinned: boolean;
  requiresAcknowledgement: boolean;
  targetScope: "WHOLE_SCHOOL" | "CLASSES";
  targetClasses: string[];
  targetSections: string[];
  audienceRoles: string[];
  publishDate: string;
  expiryDate: string | null;
  attachments: MobileNoticeAttachment[];
  createdByName: string;
  publishedAt: string | null;
  archivedAt: string | null;
  readCount?: number;
  acknowledgementCount?: number;
  isReadByMe: boolean;
  isAcknowledgedByMe: boolean;
  isImportantByMe?: boolean;
  isArchivedByMe?: boolean;
  isExpired?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MobileCommunicationsWorkspace {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  canManageNotices: boolean;
  summary: {
    totalNotices: number;
    publishedCount: number;
    draftCount: number;
    archivedCount: number;
    pinnedCount: number;
    unreadInAppCount: number;
    acknowledgementRequiredCount: number;
  };
  notices: MobileSchoolNoticeItem[];
}

export type ExamSubmissionStatus = "SUBMITTED" | "PENDING" | "NOT_ATTEMPTED";
export type ExamSubmissionSource = "mock" | "paper";
export type ExamSubmissionExportFormat = "pdf" | "excel" | "student" | "class" | "answers";

export interface ExamSubmissionAnswerItem {
  questionId: string;
  prompt: string;
  questionType: string;
  responseText: string;
  maxMarks: number;
  obtainedMarks?: number | null;
  isCorrect?: boolean | null;
}

export interface ExamSubmissionStudentRow {
  id: string;
  examId: string;
  examSource: ExamSubmissionSource;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  rollNumber: string;
  className: string;
  sectionName: string;
  photoUrl: string | null;
  status: ExamSubmissionStatus;
  submittedAt: string | null;
  submittedLabel: string;
  questionsAttempted: number;
  totalQuestions: number;
  timeSpentMinutes: number;
  marksObtained: number | null;
  totalMarks: number;
  answers: ExamSubmissionAnswerItem[];
  teacherFeedback: string | null;
  reminderSentAt: string | null;
  reminderCount: number;
}

export interface ExamSubmissionSummaryStats {
  totalStudents: number;
  submittedCount: number;
  pendingCount: number;
  notAttemptedCount: number;
  submittedPct: number;
  pendingPct: number;
  notAttemptedPct: number;
  averageTimeMinutes: number;
}

export interface ExamSubmissionTrendPoint {
  label: string;
  count: number;
  pctOfMax: number;
}

export interface ExamSubmissionClassRow {
  className: string;
  sectionName: string;
  label: string;
  totalStudents: number;
  submittedCount: number;
  pendingCount: number;
  notAttemptedCount: number;
  submissionRatePct: number;
}

export interface ExamSubmissionExamOption {
  id: string;
  source: ExamSubmissionSource;
  examId: string;
  paperId: string | null;
  title: string;
  subjectName: string;
  className: string;
  sectionName: string;
  examType: string;
  status: string;
  scheduledDate: string;
  startTime: string | null;
  endTime: string | null;
  totalMarks: number;
  passingMarks: number;
  totalQuestions: number;
  acceptingSubmissions: boolean;
}

export interface ExamSubmissionsWorkspaceResponse {
  selectedExam: ExamSubmissionExamOption | null;
  availableExams: ExamSubmissionExamOption[];
  summary: ExamSubmissionSummaryStats;
  trend: ExamSubmissionTrendPoint[];
  trendDateLabel: string;
  classBreakdown: ExamSubmissionClassRow[];
  rows: ExamSubmissionStudentRow[];
  totalFiltered: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type StudentEvaluationStatus = "EVALUATED" | "PENDING" | "NOT_ATTEMPTED";
export type StudentEvaluationResult = "PASSED" | "FAILED" | "PENDING" | "NOT_ATTEMPTED";
export type EvaluationExportFormat = "pdf" | "excel" | "summary" | "pending";
export type EvaluationSortBy = "roll" | "name" | "status" | "marks";

export interface EvaluationQuestionDetail {
  questionId: string;
  prompt: string;
  questionType: string;
  isObjective: boolean;
  maxMarks: number;
  awardedMarks: number;
  studentResponse: string;
  answerKey: string | null;
}

export interface StudentEvaluationRow {
  id: string;
  examId: string;
  examSource: ExamSubmissionSource;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  rollNumber: string;
  className: string;
  sectionName: string;
  status: StudentEvaluationStatus;
  isDraft: boolean;
  reviewed: boolean;
  marksObtained: number | null;
  totalMarks: number;
  percentage: number | null;
  grade: string | null;
  result: StudentEvaluationResult;
  submittedLabel: string;
  evaluatedAt: string | null;
  teacherFeedback: string;
  questions: EvaluationQuestionDetail[];
}

export interface EvaluationGradeBucket {
  grade: "A+" | "A" | "B" | "C" | "D";
  rangeLabel: string;
  minScore: number;
  maxScore: number;
  count: number;
  pct: number;
  color: string;
}

export interface EvaluationOverviewStats {
  totalStudents: number;
  evaluatedCount: number;
  pendingCount: number;
  notAttemptedCount: number;
  evaluatedPct: number;
  pendingPct: number;
  notAttemptedPct: number;
  awardedMarksSum: number;
  possibleMarksSum: number;
  passedCount: number;
  failedCount: number;
  passedPct: number;
  failedPct: number;
  highestMarks: number;
  lowestMarks: number;
  averageMarks: number;
  passPercentage: number;
}

export interface EvaluationWorkspaceResponse {
  selectedExam: ExamSubmissionExamOption | null;
  availableExams: ExamSubmissionExamOption[];
  overview: EvaluationOverviewStats;
  gradeBuckets: EvaluationGradeBucket[];
  resultsPublished: boolean;
  rows: StudentEvaluationRow[];
  totalFiltered: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface MobileExamGradingBand {
  id: string;
  grade: string;
  minPercentage: number;
  maxPercentage: number;
  gradePoint: number;
  remark: string;
  isPassing: boolean;
}

export interface MobileExamGradingScale {
  roundingMode: "NONE" | "NEAREST" | "FLOOR" | "CEIL";
  overallPassPercentage: number;
  bands: MobileExamGradingBand[];
  settings?: {
    gradingMethod: "PERCENTAGE" | "GPA" | "LETTER";
    defaultTotalMarks: number;
    passGrade: string;
    failGrade: string;
    autoCalculatePercentage: boolean;
    autoAssignGrade: boolean;
    calculateGpa: boolean;
    includeInOverallResult: boolean;
  };
  updatedAt: string;
  updatedByName: string;
}

export type MobileExamTypeCategory = "Formative" | "Summative" | "Practical" | "Annual";

export interface MobileExamTypeDefinition {
  id: string;
  name: string;
  code?: string | null;
  category?: MobileExamTypeCategory;
  durationMinutes?: number | null;
  description: string | null;
  weightage: number | null;
  isActive: boolean;
  sortOrder: number;
  linkedSchedulesCount?: number;
}

export interface MobileExamCustomResultRule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  createdAt: string;
}

export interface MobileExamResultRules {
  overallMinPct: number;
  subjectMinPct: number;
  subjectWisePassing: boolean;
  graceMarksEnabled: boolean;
  maxGraceMarks: number;
  graceEligibility: "MAX_1_SUBJECT" | "MAX_2_SUBJECTS";
  attendanceEligibilityEnabled: boolean;
  minAttendancePct: number;
  absentHandling: "MARK_AB_ZERO" | "EXCLUDE_FROM_TOTAL";
  optionalSubjectExclusion: boolean;
  teacherVerificationRequired: boolean;
  adminApprovalRequired: boolean;
  customRules: MobileExamCustomResultRule[];
}

export interface MobileExamReportCardTemplate {
  id: string;
  name: string;
  schoolName: string;
  schoolAddress: string;
  description: string;
  includeRankAndAttendance: boolean;
  includeRemarks: boolean;
  includeSignatures: boolean;
  isDefault: boolean;
  status: "Active" | "Inactive";
  updatedAt: string;
}

export interface MobileExamSettingsExtended {
  defaultAcademicYear?: string;
  defaultExamType?: string;
  defaultMaxMarks?: number;
  defaultPassingMarks?: number;
  resultCalculation?: "PERCENTAGE" | "GPA" | "MANUAL";
  resultCalculationMode?: "TOTAL_MARKS" | "SUBJECT_WISE_PCT" | "WEIGHTED_AVG";
  decimalPlaces?: number;
  useGradingScale?: boolean;
  gradingScaleLabel?: string;
  gradingScalePreset?: "STANDARD_7" | "SENIOR_9" | "CUSTOM";
  gradingScaleEnabled?: boolean;
  resultRules?: MobileExamResultRules;
  reportCardTemplates?: MobileExamReportCardTemplate[];
  settingsVersion?: number;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface MobileExamSettings {
  allowTeacherMarksEntry: boolean;
  requireApprovalBeforePublish: boolean;
  lockMarksAfterPublish: boolean;
  showRankOnReportCard: boolean;
  showClassAverage: boolean;
  notifyParentsOnPublish: boolean;
  extended?: MobileExamSettingsExtended;
}

export interface MobileExamRecord {
  id: string;
  schoolId: string;
  title: string;
  examType?: "UNIT_TEST" | "TERM_EXAM" | "FINAL_EXAM" | "PRACTICAL";
  academicYear: string;
  term: string;
  classScope: string;
  startDate: string;
  endDate: string;
  description: string | null;
  status: "DRAFT" | "SCHEDULED" | "PUBLISHED";
  publishedAt: string | null;
  publishedByName: string | null;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface MobileExamPaperRecord {
  id: string;
  examId: string;
  className: string;
  sectionName: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  roomName: string | null;
  invigilatorName?: string | null;
  maxMarks: number;
  passingMarks: number;
  sortOrder: number;
}

export interface MobileExamMarkRecord {
  id: string;
  examId: string;
  paperId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  subjectName: string;
  maxMarks: number;
  passingMarks: number;
  marksObtained: number | null;
  isAbsent: boolean;
  remarks: string | null;
  updatedByName: string;
  updatedAt: string;
}

export interface MobileExamAuditChange {
  id: string;
  examId: string;
  paperId: string;
  subjectName: string;
  studentId: string;
  studentName: string;
  previousMarks: number | null;
  nextMarks: number | null;
  previousAbsent: boolean;
  nextAbsent: boolean;
  changedByName: string;
  changedAt: string;
  reason: string | null;
}

export interface MobileStudentSubjectResultLine {
  paperId: string;
  subjectName: string;
  examDate: string;
  maxMarks: number;
  passingMarks: number;
  marksObtained: number | null;
  isAbsent: boolean;
  percentage: number | null;
  grade: string;
  status: "PASS" | "FAIL" | "ABSENT" | "PENDING";
  remarks: string | null;
}

export interface MobileCalculatedStudentResult {
  examId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  totalMaxMarks: number;
  totalObtainedMarks: number;
  percentage: number;
  grade: string;
  gradePoint: number;
  overallStatus: "PASS" | "FAIL" | "INCOMPLETE";
  subjectsCount: number;
  evaluatedCount: number;
  passedSubjects: number;
  failedSubjects: number;
  absentSubjects: number;
  classRank: number | null;
  subjects: MobileStudentSubjectResultLine[];
}

export interface MobileExamRosterStudent {
  id: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  academicYear: string;
}

export interface MobileExamClassOption {
  className: string;
  sections: string[];
  subjects: string[];
}

export interface MobileExamsWorkspace {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  currentAcademicYear: string;
  terms: string[];
  classes: MobileExamClassOption[];
  students: MobileExamRosterStudent[];
  exams: MobileExamRecord[];
  papers: MobileExamPaperRecord[];
  marks: MobileExamMarkRecord[];
  gradingScale: MobileExamGradingScale;
  examSettings?: MobileExamSettings;
  examTypes?: MobileExamTypeDefinition[];
  recentChanges: MobileExamAuditChange[];
  calculatedResultsByExam: Record<string, MobileCalculatedStudentResult[]>;
}

export interface MobileSaveExamMarksInput {
  examId: string;
  paperId: string;
  reason?: string | null;
  entries: Array<{
    studentId: string;
    marksObtained: number | null;
    isAbsent: boolean;
    remarks?: string | null;
  }>;
}

export interface MobileDeleteExamMarkInput {
  examId: string;
  paperId: string;
  studentId: string;
  reason?: string | null;
}

export interface MobileImportExamMarksInput {
  examId: string;
  paperId: string;
  csvText: string;
  reason?: string | null;
}

export interface MobileImportExamMarksResponse {
  success: true;
  importedCount: number;
  skippedRows: Array<{ index: number; identifier: string; reason: string }>;
  examId?: string;
  savedMarksCount?: number;
}

export interface MobileExamSettingsResponse {
  success: true;
  settings: MobileExamSettings | null;
  examTypes: MobileExamTypeDefinition[];
}

export interface MobileUpdateExamSettingsInput {
  allowTeacherMarksEntry: boolean;
  requireApprovalBeforePublish: boolean;
  lockMarksAfterPublish: boolean;
  showRankOnReportCard: boolean;
  showClassAverage: boolean;
  notifyParentsOnPublish: boolean;
  extended?: MobileExamSettingsExtended;
  examTypes?: MobileExamTypeDefinition[];
  resultRules?: MobileExamResultRules;
  reportCardTemplates?: MobileExamReportCardTemplate[];
}

export interface MobileUpdateGradingScaleInput {
  roundingMode: "NONE" | "NEAREST" | "FLOOR" | "CEIL";
  overallPassPercentage: number;
  bands: MobileExamGradingBand[];
  settings?: MobileExamGradingScale["settings"];
}

// =============================================================================
// Question Bank API v2 (Normalized, Scalable, ImageKit / R2 Ready)
// =============================================================================

export type QuestionBankColorTone = "purple" | "blue" | "green" | "amber" | "pink" | "teal";
export type QuestionBankSetSourceScope = "MINE" | "DEPARTMENT" | "SCHOOL_BANK";
export type QuestionBankSetStatusV2 = "DRAFT" | "READY" | "PUBLISHED";

export interface QuestionBankCategoryDTO {
  id: string;
  schoolId: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  name: string;
  description: string | null;
  colorTone: QuestionBankColorTone;
  questionCount: number;
  coveragePercent: number;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionBankItemDTO {
  id: string;
  schoolId: string;
  categoryId: string | null;
  teacherId: string;
  teacherName: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  topic: string;
  prompt: string;
  questionType: TeacherQuestionType;
  difficulty: TeacherQuestionDifficulty;
  marks: number;
  options: string[];
  singleCorrect: boolean;
  correctOptionIndices: number[];
  answerKey: string | null;
  explanation: string | null;
  tags: string[];
  categoryScope: TeacherQuestionBankCategory;
  isFavorite: boolean;
  usedInExamsCount: number;
  imageProvider: "imagekit" | "r2" | "local" | "memory" | null;
  imageStorageKey: string | null;
  imageUrl: string | null;
  imageFileId: string | null;
  explanationImageProvider: "imagekit" | "r2" | "local" | "memory" | null;
  explanationImageStorageKey: string | null;
  explanationImageUrl: string | null;
  explanationImageFileId: string | null;
  sourceKind?: "bank" | "legacy_bank" | "paper";
  createdAt: string;
  updatedAt: string;
}

export interface QuestionBankSetQuestionDTO {
  id: string;
  questionId: string | null;
  sortOrder: number;
  prompt: string;
  questionType: TeacherQuestionType;
  difficulty: TeacherQuestionDifficulty;
  marks: number;
  options: string[];
  answerKey?: string | null;
  explanation?: string | null;
  imageUrl: string | null;
}

export interface QuestionBankSetDTO {
  id: string;
  schoolId: string;
  teacherId: string;
  teacherName: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  title: string;
  setType: TeacherQuestionSetType;
  sourceScope: QuestionBankSetSourceScope;
  departmentLabel: string | null;
  status: QuestionBankSetStatusV2;
  durationMinutes: number;
  totalMarks: number;
  questionsCount: number;
  instructions: string | null;
  isPublishedToStudents: boolean;
  clonedFromSetId: string | null;
  isClonedByActor: boolean;
  linkedPaperId: string | null;
  items: QuestionBankSetQuestionDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface QuestionBankWorkspaceResponse {
  success: true;
  view: "overview" | "questions" | "sets" | "shared" | "categories" | "practice";
  stats: {
    totalQuestions: number;
    usedInExams: number;
    questionSets: number;
    categories: number;
  };
  filterOptions: {
    academicYears: string[];
    classes: Array<{ className: string; sectionName: string; label: string }>;
    subjects: string[];
  };
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  questions: {
    items: QuestionBankItemDTO[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
  sets: QuestionBankSetDTO[];
  sharedSets: QuestionBankSetDTO[];
  categories: QuestionBankCategoryDTO[];
  practiceSets: QuestionBankSetDTO[];
}

// =============================================================================
// Grade & Result API (Reuses Authoritative Exams + ImageKit/R2 Export Artifacts)
// =============================================================================

export type GradeResultRoundingMode = "NONE" | "NEAREST" | "FLOOR" | "CEIL";
export type GradeResultExportFormat = "PDF" | "CSV";

export interface GradeResultBandDTO {
  id: string;
  grade: string;
  minPercentage: number;
  maxPercentage: number;
  gradePoint: number;
  remark: string;
  isPassing: boolean;
}

export interface GradeResultScaleDTO {
  roundingMode: GradeResultRoundingMode;
  overallPassPercentage: number;
  bands: GradeResultBandDTO[];
  updatedAt: string;
  updatedByName: string;
}

export interface GradeResultDistributionRow {
  grade: string;
  rangeLabel: string;
  count: number;
  isPassing: boolean;
}

export interface GradeResultSubjectSummary {
  paperId: string;
  subjectName: string;
  maxMarks: number;
  passingMarks: number;
  averagePct: number;
  highestMarks: number;
  lowestMarks: number;
  evaluatedCount: number;
  grade: string;
}

export interface GradeResultMarksEntryRow {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber: string;
  paperId: string;
  subjectName: string;
  maxMarks: number;
  passingMarks: number;
  marksObtained: number | null;
  isAbsent: boolean;
  grade: string;
  passed: boolean;
  remarks: string | null;
}

export interface GradeResultStudentRow {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber: string;
  className: string;
  sectionName: string;
  totalObtained: number;
  totalMax: number;
  percentage: number;
  grade: string;
  gradePoint: number;
  overallStatus: "PASS" | "FAIL" | "INCOMPLETE";
  classRank: number | null;
  subjects: Array<{
    paperId: string;
    subjectName: string;
    maxMarks: number;
    passingMarks: number;
    marksObtained: number | null;
    isAbsent: boolean;
    percentage: number | null;
    grade: string;
    status: "PASS" | "FAIL" | "ABSENT" | "PENDING";
  }>;
}

export interface GradeResultExportArtifactDTO {
  id: string;
  schoolId: string;
  examId: string;
  examTitle: string;
  academicYear: string;
  className: string;
  sectionName: string;
  format: GradeResultExportFormat;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  rowCount: number;
  passRatePct: number;
  classAvgPct: number;
  storageProvider: "imagekit" | "r2" | "local" | "memory";
  storageKey: string;
  fileId: string | null;
  storageUrl: string | null;
  downloadUrl: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export interface GradeResultsWorkspaceResponse {
  success: true;
  canManageGrading: boolean;
  canPublishResults: boolean;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
  };
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    examId: string;
    subjectName: string;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    classes: Array<{ className: string; sectionName: string; label: string }>;
    exams: Array<{ id: string; title: string; academicYear: string; status: string }>;
    subjects: Array<{ paperId: string; subjectName: string; maxMarks: number; passingMarks: number }>;
  };
  selectedExam: {
    id: string;
    title: string;
    academicYear: string;
    term: string;
    status: "DRAFT" | "SCHEDULED" | "PUBLISHED";
    publishedAt: string | null;
  } | null;
  stats: {
    students: number;
    passed: number;
    failed: number;
    classAverage: number;
    passRate: number;
  };
  gradeDistribution: GradeResultDistributionRow[];
  subjects: GradeResultSubjectSummary[];
  gradingScale: GradeResultScaleDTO;
  marksMatrix: GradeResultMarksEntryRow[];
  results: GradeResultStudentRow[];
  exports: GradeResultExportArtifactDTO[];
  studentResults: Array<{
    examId: string;
    examTitle: string;
    academicYear: string;
    term: string;
    publishedAt: string | null;
    result: GradeResultStudentRow;
  }>;
}

// ---- Assessments Module (Separate API, ImageKit / R2 Ready) ----

export type AssessmentType = "UNIT_TEST" | "ASSIGNMENT" | "QUIZ" | "WORKSHEET";
export type AssessmentStatus = "NOT_ASSIGNED" | "IN_PROGRESS" | "EVALUATED";
export type AssessmentSubmissionStatus = "SUBMITTED" | "LATE" | "PENDING";

export interface AssessmentDTO {
  id: string;
  schoolId: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  title: string;
  type: AssessmentType;
  totalMarks: number;
  passingMarks: number;
  dueDate: string;
  instructions: string | null;
  status: AssessmentStatus;
  assignedAt: string | null;
  submittedCount: number;
  totalStudents: number;
  averagePct: number | null;
  attachmentProvider: "imagekit" | "r2" | "local" | "memory" | null;
  attachmentStorageKey: string | null;
  attachmentUrl: string | null;
  attachmentFileId: string | null;
  attachmentFileName: string | null;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentSubmissionDTO {
  id: string;
  schoolId: string;
  assessmentId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber: string;
  status: AssessmentSubmissionStatus;
  submittedAt: string | null;
  marksObtained: number | null;
  remarks: string | null;
  attachmentProvider: "imagekit" | "r2" | "local" | "memory" | null;
  attachmentStorageKey: string | null;
  attachmentUrl: string | null;
  attachmentFileId: string | null;
  attachmentFileName: string | null;
  evaluatedByUserId: string | null;
  evaluatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentAnalyticsDTO {
  byType: Array<{
    type: AssessmentType;
    label: string;
    averagePct: number;
    count: number;
  }>;
  topPerformers: Array<{
    studentId: string;
    studentName: string;
    admissionNumber: string;
    averagePct: number;
    assessmentsCount: number;
  }>;
}

export interface StudentAssessmentItemDTO {
  assessment: AssessmentDTO;
  mySubmission: AssessmentSubmissionDTO | null;
}

export interface AssessmentsWorkspaceResponse {
  success: true;
  canManage: boolean;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    type: "ALL" | AssessmentType;
    submissionStatus: "ALL" | AssessmentSubmissionStatus;
    assessmentId: string;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    classes: Array<{ className: string; sectionName: string; label: string }>;
    subjects: string[];
  };
  stats: {
    total: number;
    assigned: number;
    evaluated: number;
    pending: number;
    inProgress: number;
    notAssigned: number;
    completionPct: number;
  };
  assessments: AssessmentDTO[];
  submissions: AssessmentSubmissionDTO[];
  analytics: AssessmentAnalyticsDTO;
  studentAssessments: StudentAssessmentItemDTO[];
}

// ---- Performance Module (Separate API, ImageKit / R2 Reports) ----

export type PerformanceReportType = "CLASS_SUMMARY" | "STUDENT_PROGRESS" | "AT_RISK";
export type PerformanceExportFormat = "PDF" | "CSV";
export type PerformanceBandFilter = "all" | "above75" | "mid" | "below60";

export interface PerformanceGradeBandDTO {
  grade: string;
  label: string;
  count: number;
  pct: number;
  tone: "success" | "blue" | "primary" | "warning" | "pink";
}

export interface PerformanceTrendPointDTO {
  id: string;
  label: string;
  fullTitle: string;
  date: string;
  averagePct: number;
  deltaLabel: string;
  deltaValue: number;
}

export interface PerformanceStudentRowDTO {
  rank: number;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber: string;
  className: string;
  sectionName: string;
  averagePct: number;
  grade: string;
  trendDelta: number;
  trendLabel: string;
  attendancePct: number | null;
  assessments: Array<{
    assessmentId: string;
    title: string;
    subjectName: string;
    percentage: number;
    marksObtained: number;
    totalMarks: number;
    dueDate: string;
  }>;
}

export interface PerformanceSubjectComparisonDTO {
  subjectName: string;
  averagePct: number;
  deltaLabel: string;
  assessmentsCount: number;
}

export interface PerformanceReportArtifactDTO {
  id: string;
  schoolId: string;
  reportType: PerformanceReportType;
  reportTitle: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  format: PerformanceExportFormat;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  rowCount: number;
  storageProvider: "imagekit" | "r2" | "local" | "memory";
  storageKey: string;
  fileId: string | null;
  storageUrl: string | null;
  downloadUrl: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export interface PerformanceWorkspaceResponse {
  success: true;
  canManage: boolean;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
  };
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    band: PerformanceBandFilter;
    sort: "rank" | "lowest";
    search: string;
    trendRange: "5" | "4" | "term";
  };
  filterOptions: {
    academicYears: string[];
    classes: Array<{ className: string; sectionName: string; label: string }>;
    subjects: string[];
  };
  stats: {
    totalStudents: number;
    classAverage: number;
    above75: number;
    mid60to74: number;
    below60: number;
    termGain: number;
    peakAvg: number;
    passRate: number;
  };
  gradeDistribution: PerformanceGradeBandDTO[];
  trend: PerformanceTrendPointDTO[];
  subjectComparison: PerformanceSubjectComparisonDTO[];
  topPerformers: PerformanceStudentRowDTO[];
  students: PerformanceStudentRowDTO[];
  exports: PerformanceReportArtifactDTO[];
  myPerformance: PerformanceStudentRowDTO | null;
}

// ---- Unified Reports Hub Module (Separate API, ImageKit / R2 Ready) ----

export type ReportsHubSection = "ACADEMIC" | "ATTENDANCE" | "OTHER";
export type ReportsHubFormat = "PDF" | "CSV";
export type ReportsHubStatus = "READY" | "PENDING" | "SCHEDULED";
export type ReportsHubCategory =
  | "STUDENT_PROGRESS"
  | "SUBJECT_WISE"
  | "EXAM_RESULT"
  | "ATTENDANCE_REGISTER"
  | "ATTENDANCE_LOW"
  | "ATTENDANCE_TERM"
  | "ASSESSMENT"
  | "GRADE"
  | "HOMEWORK"
  | "SYLLABUS"
  | "CONSOLIDATED"
  | "CUSTOM";

export interface ReportHubArtifactDTO {
  id: string;
  schoolId: string;
  category: ReportsHubCategory;
  categoryLabel: string;
  section: ReportsHubSection;
  title: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  dateRangeLabel: string;
  format: ReportsHubFormat;
  status: ReportsHubStatus;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  rowCount: number;
  downloadCount: number;
  storageProvider: "imagekit" | "r2" | "local" | "memory";
  storageKey: string;
  fileId: string | null;
  storageUrl: string | null;
  downloadUrl: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export interface ReportsHubWorkspaceResponse {
  success: true;
  canManage: boolean;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
  };
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    period: string;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    classes: Array<{ className: string; sectionName: string; label: string }>;
    subjects: string[];
    periods: string[];
  };
  stats: {
    totalStudents: number;
    generatedCount: number;
    pendingCount: number;
    notAvailableCount: number;
    downloadsCount: number;
    completionPct: number;
  };
  attendanceMetrics: {
    avgAttendancePct: number;
    workingDays: number;
    below75Count: number;
  };
  recentReports: ReportHubArtifactDTO[];
  academicReports: ReportHubArtifactDTO[];
  attendanceReports: ReportHubArtifactDTO[];
  otherReports: ReportHubArtifactDTO[];
  studentReports: Array<{
    id: string;
    title: string;
    categoryLabel: string;
    dateLabel: string;
    status: ReportsHubStatus;
  }>;
}

// ---- Student Notes Module (Separate API, ImageKit / R2 Ready) ----

export type StudentNoteFormat = "PDF" | "DOC" | "PPT" | "TXT";
export type StudentNoteStatus = "DRAFT" | "PUBLISHED" | "ASSIGNED" | "ARCHIVED";
export type StudentNoteShareScope = "PRIVATE" | "PUBLIC" | "CLASSES" | "SELECTED";

export interface StudentNoteDTO {
  id: string;
  schoolId: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  title: string;
  chapter: string;
  format: StudentNoteFormat;
  status: StudentNoteStatus;
  pageCount: number;
  sizeLabel: string;
  dueDate: string | null;
  shareScope: StudentNoteShareScope;
  shareLabel: string;
  parentsEnabled: boolean;
  downloadCount: number;
  viewCount: number;
  readCount: number;
  totalStudents: number;
  isReadByMe: boolean;
  storageProvider: "imagekit" | "r2" | "local" | "memory" | null;
  storageKey: string | null;
  fileId: string | null;
  fileUrl: string | null;
  downloadUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  archivedAt: string | null;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentNotesWorkspaceResponse {
  success: true;
  canManage: boolean;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    format: "ALL" | StudentNoteFormat;
    status: "ALL" | Exclude<StudentNoteStatus, "ARCHIVED">;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    classes: Array<{ className: string; sectionName: string; label: string }>;
    subjects: string[];
  };
  stats: {
    totalNotes: number;
    publishedCount: number;
    assignedCount: number;
    totalDownloads: number;
  };
  myNotes: StudentNoteDTO[];
  sharedNotes: StudentNoteDTO[];
  assignedNotes: StudentNoteDTO[];
  archivedNotes: StudentNoteDTO[];
  studentFeed: StudentNoteDTO[];
}

// ---- Unified Communication Hub Module (Separate API, ImageKit / R2 Ready) ----

export type CommHubTabKey = "messages" | "notices" | "circulars" | "events";
export type CommHubRecipientCategory = "GROUPS" | "STUDENTS" | "PARENTS" | "TEACHERS" | "STAFF";

export interface CommHubAttachmentDTO {
  id: string;
  scope: "MESSAGE" | "NOTICE" | "CIRCULAR";
  storageProvider: "imagekit" | "r2" | "local" | "memory";
  storageKey: string;
  fileId: string | null;
  fileUrl: string | null;
  downloadUrl: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  createdAt: string;
}

export interface CommHubRoomDTO {
  id: string;
  type: "CLASS" | "GROUP" | "DM";
  title: string;
  participantCount: number;
  roleTags: CommHubRecipientCategory[];
  lastMessagePreview: string;
  lastMessageAt: string | null;
  unreadCount: number;
  isMuted: boolean;
}

export interface CommHubRecipientDTO {
  id: string;
  category: CommHubRecipientCategory;
  targetType: "ROOM" | "USER";
  roomId: string | null;
  userId: string | null;
  label: string;
  subtitle: string;
  badgeLabel: string;
  recipientCount: number;
}

export interface CommHubNoticeDTO {
  id: string;
  circularNumber: string;
  category: string;
  title: string;
  body: string;
  publishedBy: string;
  publishDate: string;
  validUntil: string | null;
  targetAudience: string;
  requiresAcknowledgement: boolean;
  isReadByMe: boolean;
  isAcknowledgedByMe: boolean;
  attachments: Array<{
    id: string;
    name: string;
    fileUrl: string | null;
    mimeType: string | null;
    sizeKb: number | null;
  }>;
}

export interface CommHubCircularDTO {
  id: string;
  circularNumber: string;
  title: string;
  body: string;
  department: string;
  applicableTo: string;
  publishDate: string;
  validUntil: string | null;
  pageCount: number;
  downloadCount: number;
  storageProvider: "imagekit" | "r2" | "local" | "memory" | null;
  storageKey: string | null;
  fileUrl: string | null;
  downloadUrl: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  audienceRoles: string[];
  createdByName: string;
  createdByUserId: string;
  createdAt: string;
}

export interface CommHubEventDTO {
  id: string;
  title: string;
  categoryName: string;
  status: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  venueName: string | null;
  organizerName: string | null;
  description: string | null;
  isRsvpedByMe: boolean;
  rsvpCount: number;
}

export interface CommHubMessageDTO {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  isMine: boolean;
  body: string;
  subject: string | null;
  replyToMessageId: string | null;
  replyToSnippet: string | null;
  attachment: CommHubAttachmentDTO | null;
  createdAt: string;
}

export interface CommHubRoomDetailResponse {
  success: true;
  room: CommHubRoomDTO;
  participants: Array<{
    userId: string;
    userName: string;
    role: string;
  }>;
  messages: CommHubMessageDTO[];
}

export interface CommHubWorkspaceResponse {
  success: true;
  canManageCirculars: boolean;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  stats: {
    messagesCount: number;
    unreadMessagesCount: number;
    noticesCount: number;
    eventsCount: number;
    circularsCount: number;
  };
  rooms: CommHubRoomDTO[];
  recipients: CommHubRecipientDTO[];
  notices: CommHubNoticeDTO[];
  circulars: CommHubCircularDTO[];
  events: CommHubEventDTO[];
}

// ---- Dedicated Notice Board Module (Reuses Authoritative Notices + ImageKit / R2) ----

export type NoticeBoardTabKey = "all" | "important" | "myclass" | "archived";
export type NoticeBoardStatusLabel = "Important" | "Active" | "Expiring Soon" | "Archived";

export interface NoticeBoardAttachmentDTO {
  id: string;
  name: string;
  fileUrl: string | null;
  previewUrl: string | null;
  downloadUrl: string | null;
  mimeType: string | null;
  sizeKb: number | null;
  extension: string;
}

export interface NoticeBoardItemDTO {
  id: string;
  circularNumber: string;
  title: string;
  body: string;
  category: string;
  priority: "NORMAL" | "IMPORTANT" | "URGENT";
  statusLabel: NoticeBoardStatusLabel;
  isPinned: boolean;
  isExpiringSoon: boolean;
  isExpired: boolean;
  isReadByMe: boolean;
  isImportantByMe: boolean;
  isArchivedByMe: boolean;
  isAcknowledgedByMe: boolean;
  requiresAcknowledgement: boolean;
  targetScope: "WHOLE_SCHOOL" | "CLASSES";
  targetClasses: string[];
  targetSections: string[];
  targetClassesLabel: string;
  audienceRoles: string[];
  publishedBy: string;
  publishDate: string;
  expiryDate: string | null;
  updatedAt: string;
  attachments: NoticeBoardAttachmentDTO[];
}

export interface NoticeBoardWorkspaceResponse {
  success: true;
  canPublish: boolean;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  filters: {
    tab: NoticeBoardTabKey;
    academicYear: string;
    className: string;
    sectionName: string;
    category: string;
    status: string;
    priority: string;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    classes: string[];
    sections: string[];
    categories: string[];
  };
  stats: {
    total: number;
    active: number;
    expiringSoon: number;
    archived: number;
    unreadCount: number;
  };
  notices: NoticeBoardItemDTO[];
}

// ---- Dedicated Official Circulars Module (Paginated, ImageKit / R2 Ready) ----

export type CircularsTabKey = "all" | "active" | "expiring" | "archived";
export type CircularStatusLabel = "Important" | "Active" | "Expiring Soon" | "Archived";

export interface CircularAttachmentDTO {
  id: string;
  name: string;
  fileUrl: string | null;
  previewUrl: string | null;
  downloadUrl: string | null;
  mimeType: string | null;
  sizeKb: number | null;
  extension: string;
}

export interface CircularItemDTO {
  id: string;
  source: "school_circular" | "notice_circular";
  circularNumber: string;
  title: string;
  body: string;
  department: string;
  applicableTo: string;
  priority: "NORMAL" | "IMPORTANT" | "URGENT";
  statusLabel: CircularStatusLabel;
  isExpiringSoon: boolean;
  isArchived: boolean;
  isReadByMe: boolean;
  isAcknowledgedByMe: boolean;
  publishDate: string;
  validUntil: string | null;
  pageCount: number;
  downloadCount: number;
  publishedBy: string;
  audienceRoles: string[];
  attachments: CircularAttachmentDTO[];
  createdAt: string;
}

export interface CircularsWorkspaceResponse {
  success: true;
  canPublish: boolean;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  filters: {
    tab: CircularsTabKey;
    academicYear: string;
    department: string;
    status: string;
    priority: string;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    departments: string[];
  };
  stats: {
    total: number;
    active: number;
    expiringSoon: number;
    archived: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  circulars: CircularItemDTO[];
}

export type TeacherLeaveDurationOption =
  | "FULL_DAY"
  | "HALF_DAY_FIRST"
  | "HALF_DAY_SECOND"
  | "MULTIPLE_DAYS";

export type TeacherLeaveSessionFilter = "current" | "previous" | "all";

export interface TeacherLeaveBalanceKPIs {
  totalLeave: number;
  availed: number;
  pending: number;
  remaining: number;
  utilizedPct: number;
  sessionLabel: string;
}

export interface TeacherLeaveHistoryRecordDTO extends TeacherLeaveRequestItem {
  referenceCode: string;
  leaveTypeLabel: string;
  durationLabel: string;
  actionDateLabel: string;
  sessionBucket: "current" | "previous";
  resolvedAttachments: Array<
    TeacherLeaveAttachmentItem & {
      previewUrl?: string | null;
      downloadUrl?: string | null;
    }
  >;
}

export interface TeacherLeaveWorkspaceDTO {
  success: true;
  scope: "TEACHER" | "LEADERSHIP";
  currentSession: string;
  previousSession: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  kpis: TeacherLeaveBalanceKPIs;
  balance: TeacherLeaveBalanceSummary;
  policy: TeacherLeavePolicyConfig;
  recentRequests: TeacherLeaveHistoryRecordDTO[];
  items: TeacherLeaveHistoryRecordDTO[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  pendingApprovalsCount: number;
  approvalTargets: string;
  canApprove: boolean;
}

export type CalendarEventCategoryFilter =
  | "all"
  | "academic"
  | "examination"
  | "event"
  | "holiday"
  | "meeting";

export type CalendarEventStatusFilter = "all" | "upcoming" | "ongoing" | "completed";
export type CalendarEventViewTab = "calendar" | "events" | "academic" | "holiday";

export interface CalendarEventAttachmentDTO {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  sizeKb: number;
  extension: string;
  storageKey: string;
  storageProvider: "imagekit" | "r2" | "local" | "memory";
  previewUrl: string;
  downloadUrl: string;
}

export interface CalendarEventItemDTO {
  id: string;
  title: string;
  description: string;
  categoryKey: Exclude<CalendarEventCategoryFilter, "all">;
  categoryLabel: string;
  statusKey: Exclude<CalendarEventStatusFilter, "all">;
  statusLabel: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  isAllDay: boolean;
  timeLabel: string;
  dateLabel: string;
  venueName: string;
  organizerName: string;
  classScope: string;
  sectionsLabel: string;
  academicYear: string;
  attachments: CalendarEventAttachmentDTO[];
}

export interface CalendarEventsWorkspaceDTO {
  success: true;
  canWrite: boolean;
  role: string;
  academicYear: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  stats: {
    total: number;
    upcoming: number;
    ongoing: number;
    completed: number;
  };
  events: CalendarEventItemDTO[];
  upcomingEvents: CalendarEventItemDTO[];
  allFilteredEvents: CalendarEventItemDTO[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export type DutyRangeMode = "this-week" | "this-month" | "custom" | "all";

export interface DutyAssignmentDTO {
  id: string;
  referenceCode: string;
  title: string;
  category: string;
  teacherUserId: string | null;
  teacherName: string;
  assignedByName: string;
  dutyDate: string;
  dayShort: string;
  dateShort: string;
  fullDate: string;
  startTime: string;
  endTime: string;
  timeLabel: string;
  location: string;
  locationDetail: string;
  status: string;
  instructions: string;
  remarks: string;
  attachment: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    storageKey: string;
    storageProvider: string;
    previewUrl: string;
    downloadUrl: string;
  } | null;
}

export interface DutyRosterWorkspaceDTO {
  success: true;
  canManage: boolean;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  week: {
    startDate: string;
    endDate: string;
    label: string;
  };
  todayDate: string;
  todayDuties: DutyAssignmentDTO[];
  weeklyDuties: DutyAssignmentDTO[];
  summary: {
    total: number;
    completed: number;
    upcoming: number;
    pending: number;
  };
  teacherOptions: string[];
  allDuties: DutyAssignmentDTO[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// =============================================================================
// Staff Directory (Teacher Read-Only, Admin/Principal Manage)
// =============================================================================

export type StaffDirectoryCategory =
  | "Teachers"
  | "Academic"
  | "Administrative"
  | "Support Staff";

export type StaffDirectoryCategoryFilter = "all" | StaffDirectoryCategory;

export type StaffDirectorySort =
  | "name-asc"
  | "name-desc"
  | "joined-desc"
  | "joined-asc"
  | "designation"
  | "department";

export type StaffAvailabilityStatus =
  | "Online"
  | "Offline"
  | "Busy"
  | "On Leave"
  | "Do Not Disturb";

export interface StaffDirectoryDocumentDTO {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageKey: string;
  storageProvider: string;
  previewUrl: string;
  downloadUrl: string;
}

export interface StaffDirectoryMemberDTO {
  id: string;
  employeeCode: string;
  userId: string | null;
  teacherProfileId: string | null;
  name: string;
  initials: string;
  avatarUrl: string | null;
  designation: string;
  designationKey: string;
  category: StaffDirectoryCategory;
  department: string;
  email: string;
  phone: string;
  extension: string;
  availability: StaffAvailabilityStatus;
  empStatus: "Active" | "On Leave" | "Inactive";
  empType: "Full Time" | "Part Time" | "Contract" | "Temporary";
  gender: string;
  joiningDate: string | null;
  joiningLabel: string;
  qualification: string;
  experienceYears: number;
  experienceLabel: string;
  subjects: string[];
  classes: string[];
  responsibilities: string;
  workLocation: string;
  documents: StaffDirectoryDocumentDTO[];
}

export interface StaffDirectoryWorkspaceDTO {
  success: true;
  canManage: boolean;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxAvatarBytes: number;
    maxDocumentBytes: number;
  };
  categoryCounts: {
    all: number;
    Teachers: number;
    Academic: number;
    Administrative: number;
    "Support Staff": number;
  };
  filterOptions: {
    departments: string[];
    designations: string[];
  };
  items: StaffDirectoryMemberDTO[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// =============================================================================
// Library Portal (Teacher, Student, Parent Read-Only; Admin/Librarian Manage)
// =============================================================================

export type LibraryPortalViewMode = "home" | "browse" | "loans" | "requests" | "fines" | "desk";

export type LibraryPortalSort =
  | "recent"
  | "title_asc"
  | "title_desc"
  | "author_asc"
  | "year_desc"
  | "year_asc"
  | "most_borrowed"
  | "most_available";

export type LibraryPortalLoanTab = "all" | "active" | "returned" | "overdue" | "renewed";
export type LibraryPortalLoanSort =
  | "due_asc"
  | "due_desc"
  | "recent"
  | "oldest"
  | "title_asc"
  | "title_desc"
  | "returned_recent";
export type LibraryPortalRequestFilter = "all" | "pending" | "approved" | "rejected" | "cancelled";
export type LibraryPortalFineTab = "all" | "pending" | "paid";
export type LibraryPortalFineCategoryFilter = "all" | "Late Return" | "Damaged Book" | "Lost Book";
export type LibraryPortalFineSort = "recent" | "oldest" | "highest" | "lowest";

export interface LibraryPortalBookDTO {
  id: string;
  accessionCode: string;
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  categoryId: string;
  category: string;
  shelf: string;
  rack: string;
  year: number | null;
  edition: string;
  language: string;
  bookType: string;
  description: string;
  coverUrl: string | null;
  attachmentUrl: string | null;
  attachmentName: string | null;
  totalCopies: number;
  availableCopies: number;
  issuedCopies: number;
  reservedCopies: number;
  borrowCount: number;
  availability: "available" | "issued";
  createdAt: string;
}

export interface LibraryPortalTimelineDTO {
  step: string;
  date: string;
  done: boolean;
}

export interface LibraryPortalLoanDTO {
  id: string;
  loanCode: string;
  bookId: string;
  title: string;
  author: string;
  category: string;
  isbn: string;
  coverUrl: string | null;
  memberName: string;
  issueDate: string;
  dueDate: string;
  returnDate: string | null;
  status: "active" | "returned" | "overdue";
  daysRemaining: number;
  overdueDays: number;
  renewalCount: number;
  maxRenewals: number;
  renewalStatus: string;
  fineAmountPaise: number;
  finePaid: boolean;
  timeline: LibraryPortalTimelineDTO[];
}

export interface LibraryPortalRequestDTO {
  id: string;
  requestCode: string;
  bookId: string | null;
  bookTitle: string;
  author: string;
  isbn: string;
  category: string;
  reason: string;
  priority: "Normal" | "High" | "Urgent";
  additionalRemarks: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  requestedByName: string;
  requestedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewRemarks: string | null;
  expectedAvailabilityDate: string;
  coverUrl: string | null;
  timeline: LibraryPortalTimelineDTO[];
}

export interface LibraryPortalFinePolicyDTO {
  lateFeePerDayPaise: number;
  gracePeriodDays: number;
  maxLateCapPaise: number;
  paymentDueDays: number;
  disputeWindowDays: number;
  maxActiveLoans: number;
  loanPeriodDays: number;
  maxRenewals: number;
  updatedAt: string | null;
}

export interface LibraryPortalFineDisputeDTO {
  id: string;
  fineCode: string;
  loanId: string;
  category: string;
  description: string;
  status: "Pending Review" | "Resolved" | "Rejected";
  raisedByName: string;
  resolutionRemarks: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface LibraryPortalFineDTO {
  id: string;
  fineCode: string;
  loanId: string;
  loanCode: string;
  bookTitle: string;
  author: string;
  isbn: string;
  coverUrl: string | null;
  category: "Late Return" | "Damaged Book" | "Lost Book";
  reason: string;
  calculationLabel: string;
  overdueDays: number;
  chargeableDays: number;
  amountPaise: number;
  paidAmountPaise: number;
  outstandingAmountPaise: number;
  paid: boolean;
  issueDate: string;
  dueDate: string;
  returnDate: string | null;
  assessedDate: string;
  paymentDate: string | null;
  paymentMethod: string | null;
  paymentRef: string | null;
  timeline: LibraryPortalTimelineDTO[];
  disputes: LibraryPortalFineDisputeDTO[];
}

export interface LibraryPortalDeskSummaryDTO {
  activeLoans: number;
  dueToday: number;
  overdueLoans: number;
  returnedToday: number;
  totalReturned: number;
  recentReturns: LibraryPortalLoanDTO[];
}

export interface LibraryPortalWorkspaceDTO {
  success: true;
  canManageLibrary: boolean;
  viewerRole: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxCoverBytes: number;
    maxFileBytes: number;
  };
  overview: {
    totalTitles: number;
    totalCopies: number;
    availableCopies: number;
    issuedCopies: number;
    newArrivals: number;
  };
  mySummary: {
    activeLoans: number;
    nextDueInDays: number | null;
    overdueLoans: number;
    totalBorrowed: number;
    pendingRequests: number;
    totalFinesPaise: number;
    unpaidFinesPaise: number;
  };
  categories: Array<{
    id: string;
    name: string;
    count: number;
  }>;
  filterOptions: {
    categories: string[];
    languages: string[];
    bookTypes: string[];
    years: number[];
  };
  recentBooks: LibraryPortalBookDTO[];
  books: LibraryPortalBookDTO[];
  booksPagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  loans: LibraryPortalLoanDTO[];
  loanCounts: {
    all: number;
    active: number;
    returned: number;
    overdue: number;
    renewed: number;
  };
  loansPagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  requests: LibraryPortalRequestDTO[];
  requestCounts: {
    all: number;
    pending: number;
    approved: number;
    rejected: number;
    cancelled: number;
  };
  requestsPagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  fines: LibraryPortalFineDTO[];
  fineCounts: {
    all: number;
    pending: number;
    paid: number;
  };
  fineSummary: {
    totalOutstandingPaise: number;
    paidAmountPaise: number;
    pendingAmountPaise: number;
    overdueBooks: number;
  };
  finesPagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  finePolicy: LibraryPortalFinePolicyDTO;
  deskSummary: LibraryPortalDeskSummaryDTO;
}

// =============================================================================
// Documents Portal (Teacher, Student, Parent Read-Only; Admin/Principal Manage)
// =============================================================================

export type DocumentsPortalTab = "all" | "my" | "shared" | "starred" | "recent";
export type DocumentsPortalTypeFilter = "all" | "PDF" | "DOCX" | "XLSX" | "PPTX" | "IMAGE";
export type DocumentsPortalAccessFilter = "all" | "Private" | "Shared";

export interface DocumentsPortalFolderDTO {
  id: string;
  name: string;
  iconKey: "school" | "groups" | "assignment" | "campaign" | "verified_user" | "folder";
  tone: "warning" | "blue" | "lavender" | "success" | "pink";
  itemCount: number;
  createdAt: string;
}

export interface DocumentsPortalFileDTO {
  id: string;
  docCode: string;
  source: "vault" | "repository";
  name: string;
  type: "PDF" | "DOCX" | "XLSX" | "PPTX" | "IMAGE" | "TXT" | "OTHER";
  extLabel: string;
  sizeBytes: number;
  sizeLabel: string;
  uploadedAt: string;
  uploadedAtLabel: string;
  folderId: string;
  folderName: string;
  ownerName: string;
  isMyUpload: boolean;
  shared: boolean;
  permission: "Private" | "View Only" | "Download" | "Edit";
  starred: boolean;
  downloads: number;
  version: string;
  description: string;
  previewUrl: string | null;
  downloadUrl: string | null;
  activity: string[];
}

export interface DocumentsPortalWorkspaceDTO {
  success: true;
  canManageDocuments: boolean;
  viewerRole: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileBytes: number;
  };
  stats: {
    total: number;
    files: number;
    folders: number;
    starred: number;
  };
  folders: DocumentsPortalFolderDTO[];
  documents: DocumentsPortalFileDTO[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// =============================================================================
// Help & Support Hub (Teacher, Student, Parent, Admin; Drivers Denied)
// =============================================================================

export type HelpTicketStatus =
  | "Open"
  | "In Progress"
  | "Waiting for Response"
  | "Resolved"
  | "Closed";

export type HelpTicketPriority = "Low" | "Medium" | "High" | "Urgent";

export interface HelpSupportAttachmentDTO {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageKey: string;
  storageProvider: string;
  previewUrl: string;
  downloadUrl: string;
}

export interface HelpSupportTicketMessageDTO {
  id: string;
  sender: "user" | "agent";
  authorName: string;
  timeLabel: string;
  text: string;
  createdAt: string;
}

export interface HelpSupportTicketDTO {
  id: string;
  ticketCode: string;
  subject: string;
  category: string;
  priority: HelpTicketPriority;
  module: string;
  status: HelpTicketStatus;
  description: string;
  createdByUserId: string;
  createdByName: string;
  createdByRole: string;
  assignedAgentName: string;
  assignedAgentRole: string;
  attachments: HelpSupportAttachmentDTO[];
  timeline: string[];
  messages: HelpSupportTicketMessageDTO[];
  createdAt: string;
  updatedAt: string;
  createdAtLabel: string;
}

export interface HelpSupportFaqDTO {
  id: string;
  category: string;
  question: string;
  answer: string;
  helpful: number;
  notHelpful: number;
  userVote: "up" | "down" | null;
}

export interface HelpSupportGuideDTO {
  id: string;
  title: string;
  category: string;
  readTime: string;
  steps: string[];
  bookmarked: boolean;
}

export interface HelpSupportVideoDTO {
  id: string;
  title: string;
  category: string;
  duration: string;
  viewsLabel: string;
  summary: string;
  videoUrl: string | null;
}

export interface HelpSupportChatMessageDTO {
  id: string;
  sender: "user" | "agent";
  authorName: string;
  text: string;
  timeLabel: string;
  createdAt: string;
}

export interface HelpSupportContactDTO {
  phone: string;
  email: string;
  whatsapp: string;
  hoursLabel: string;
}

export interface HelpSupportWorkspaceDTO {
  success: true;
  canManageSupport: boolean;
  viewerRole: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileBytes: number;
  };
  contact: HelpSupportContactDTO;
  ticketCounts: {
    all: number;
    open: number;
    inProgress: number;
    resolved: number;
  };
  tickets: HelpSupportTicketDTO[];
  faqs: HelpSupportFaqDTO[];
  guides: HelpSupportGuideDTO[];
  videos: HelpSupportVideoDTO[];
  chatMessages: HelpSupportChatMessageDTO[];
}

// =============================================================================
// App Settings (Self-Scoped for Teacher, Student, Parent, Admin, Driver)
// =============================================================================

export type AppSettingsThemeMode = "light" | "dark" | "system";
export type AppSettingsLocaleCode = "en" | "hi" | "bn" | "ar";
export type AppSettingsTextSize = "small" | "medium" | "large";
export type AppSettingsTwoFactorMethod = "SMS OTP" | "Email OTP" | "Authenticator App";

export interface AppSettingsNotificationsDTO {
  push: boolean;
  attendance: boolean;
  schedule: boolean;
  assignments: boolean;
  exams: boolean;
  students: boolean;
  announcements: boolean;
  messages: boolean;
  leave: boolean;
}

export interface AppSettingsDeviceDTO {
  id: string;
  name: string;
  platform: string;
  lastActiveLabel: string;
  location: string;
  current: boolean;
}

export interface AppSettingsRatingDTO {
  rating: number;
  feedback: string;
  submittedAt: string;
}

export interface AppSettingsWorkspaceDTO {
  success: true;
  userId: string;
  role: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxAvatarBytes: number;
  };
  avatarUrl: string | null;
  preferences: {
    theme: AppSettingsThemeMode;
    language: AppSettingsLocaleCode;
    textSize: AppSettingsTextSize;
    autoDownload: boolean;
    cacheSizeMb: number;
  };
  notifications: AppSettingsNotificationsDTO;
  security: {
    twoFactorEnabled: boolean;
    twoFactorMethod: AppSettingsTwoFactorMethod;
    emailVerified: boolean;
    phoneVerified: boolean;
    devices: AppSettingsDeviceDTO[];
  };
  about: {
    appVersion: string;
    buildNumber: string;
    lastRating: AppSettingsRatingDTO | null;
  };
}

export type TeacherProfileGender = "Female" | "Male" | "Other";
export type TeacherProfileBloodGroup =
  | "O+"
  | "O-"
  | "A+"
  | "A-"
  | "B+"
  | "B-"
  | "AB+"
  | "AB-";
export type TeacherProfileMaritalStatus = "Married" | "Single" | "Prefer not to say";

export interface TeacherProfileActivityDTO {
  id: string;
  title: string;
  description: string;
  dateLabel: string;
  createdAt: string;
}

export interface TeacherProfileDTO {
  success: true;
  userId: string;
  role: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxPhotoBytes: number;
  };
  avatarUrl: string | null;
  personal: {
    fullName: string;
    dob: string;
    gender: TeacherProfileGender;
    bloodGroup: TeacherProfileBloodGroup;
    maritalStatus: TeacherProfileMaritalStatus;
    currentAddress: string;
  };
  contact: {
    phone: string;
    email: string;
    emergencyContact: string;
    permanentAddress: string;
  };
  employment: {
    employeeId: string;
    designation: string;
    department: string;
    joiningDate: string;
    subjects: string[];
    assignedClasses: string[];
  };
  activity: TeacherProfileActivityDTO[];
  updatedAt: string | null;
}

export interface UpdateTeacherProfilePayload {
  fullName: string;
  dob: string;
  gender: TeacherProfileGender;
  bloodGroup: TeacherProfileBloodGroup;
  maritalStatus: TeacherProfileMaritalStatus;
  currentAddress: string;
  phone: string;
  email: string;
  emergencyContact: string;
  permanentAddress?: string;
  otpCode?: string;
}
