export type SaaSPlanValue = "ESSENTIAL" | "PROFESSIONAL" | "ENTERPRISE" | "CUSTOM";

export type AuthorizedCampusRole = "STUDENT" | "PARENT" | "TEACHER";
export type MobileAppSurface = "campus" | "driver";
export type MobileLocale = "en" | "hi" | "ar";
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
  teacherName?: string | null;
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

export interface PortalStudyResourceItem {
  id: string;
  title: string;
  resourceType?: string;
  subjectName?: string;
  className?: string;
  sectionName?: string;
  folderName?: string | null;
  description?: string | null;
  noteContent?: string | null;
  externalUrl?: string | null;
  mimeType?: string | null;
  fileName?: string | null;
  fileExtension?: string | null;
  fileSizeBytes?: number | null;
  uploadedByName?: string;
  uploadedAt?: string;
  downloadCount?: number;
  downloadUrl?: string;
  durationSeconds?: number | null;
  thumbnailUrl?: string | null;
  academicYear?: string | null;
  subject?: string;
  type?: string;
  url?: string;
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

export interface TeacherLeaveRequestItem {
  id: string;
  leaveType: string;
  fromDate?: string;
  toDate?: string;
  startDate?: string;
  endDate?: string;
  daysCount?: number;
  reason: string;
  status: string;
  reviewerName?: string | null;
  reviewerNote?: string | null;
  createdAt: string;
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
  studentLeaveRequests?: StudentLeaveApplicationItem[];
  timetableSlots?: PortalTimetableSlotItem[];
  timetable?: PortalTimetableSlotItem[];
  upcomingEvents?: PortalEventItem[];
  events?: PortalEventItem[];
  notifications?: PortalNotificationItem[];
  dailyClassLogs?: TeacherDailyClassLogItem[];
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
