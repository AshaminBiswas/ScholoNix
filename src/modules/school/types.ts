export interface StudentSectionBreakdown {
  label: string;
  count: number;
  percentage: number;
  color: string;
}

export interface AttendanceStats {
  rate: number;
  present: number;
  absent: number;
  notMarked: number;
}

export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  category: string;
}

export interface FeeCollectionData {
  collectedAmount: number;
  collectionRate: number;
  totalFee: number;
  pendingFee: number;
  overdueFee: number;
  monthlyTrends: Array<{
    month: string;
    collected: number;
    due: number;
  }>;
}

export interface SchoolEvent {
  id: string;
  date: string;
  day: string;
  month: string;
  title: string;
  time: string;
  category: "PTM" | "Event" | "Finance" | "Academic" | "Sports";
  badgeBg: string;
  badgeText: string;
}

export interface AdmissionApplicant {
  id: string;
  name: string;
  classApplied: string;
  status: "Under Review" | "Documents Pending" | "Approved" | "Waitlisted";
  statusColor: string;
  statusBg: string;
  appliedOn: string;
  initials: string;
  avatarBg: string;
}

export interface SchoolActivity {
  id: string;
  description: string;
  timestamp: string;
  type: "admission" | "timetable" | "notice" | "payment" | "exam";
}

export interface QuickActionItem {
  id: string;
  title: string;
  icon: string;
  href: string;
}

export interface ClassStrengthItem {
  range: string;
  count: number;
}

export interface AcademicPerformanceData {
  overallPassRate: number;
  trendVsLastTerm: number;
  termTrends: Array<{
    term: string;
    percentage: number;
  }>;
  topClasses: Array<{
    rank: number;
    className: string;
    score: number;
  }>;
}

export interface AdmissionFunnelData {
  enquiries: number;
  applications: number;
  shortlisted: number;
  admitted: number;
  conversionRate: number;
  trendVsLastYear: number;
}

export interface StaffBreakdown {
  total: number;
  teaching: number;
  teachingPercentage: number;
  nonTeaching: number;
  nonTeachingPercentage: number;
  administrative: number;
  adminPercentage: number;
}

export interface GenderBreakdown {
  total: number;
  boys: number;
  boysPercentage: number;
  girls: number;
  girlsPercentage: number;
}

export interface KeyInsight {
  id: string;
  metric: string;
  changeText: string;
  highlightText: string;
  periodText: string;
  type: "positive" | "warning" | "neutral";
}

export interface NoticeItem {
  id: string;
  title: string;
  summary: string;
  date: string;
  iconType: "calendar" | "info" | "bell";
}

export interface StrengthSummariesData {
  students: number;
  parents: number;
  teachers: number;
  staff: number;
}

export interface UpcomingExamWidgetItem {
  id: string;
  title: string;
  date: string;
  classScope: string;
  eventType: string;
}

export interface PendingApprovalItem {
  id: string;
  title: string;
  category: "Admissions" | "Staff Leave" | "Attendance" | "Documents";
  count: number;
  href: string;
}

export interface DashboardNotificationItem {
  id: string;
  title: string;
  message: string;
  timeLabel: string;
  severity: "info" | "warning" | "urgent";
  unread: boolean;
  href?: string;
}

export interface RecentFeePaymentItem {
  id: string;
  receiptNumber: string;
  studentName: string;
  admissionNumber: string;
  classLabel: string;
  paymentDate: string;
  paymentMode: string;
  feeHead: string;
  amountRupees: number;
  status: "Paid" | "Partially Paid";
}

export interface CalendarDateMarker {
  day: number;
  eventType: string;
  title: string;
}

export interface CurrentMonthCalendarData {
  year: number;
  monthIndex: number;
  monthLabel: string;
  daysInMonth: number;
  firstDayWeekday: number;
  todayDay: number;
  markers: CalendarDateMarker[];
}

export interface TodayScheduleItem {
  id: string;
  timeLabel: string;
  title: string;
  locationLabel: string;
  status: "Completed" | "Ongoing" | "Upcoming";
}

export interface SchoolDashboardData {
  school: {
    id: string;
    name: string;
    slug: string;
    uniqueId?: string | null;
    code: string;
    affiliationBoard: string;
    city: string;
    state: string;
  };
  currentUser: {
    name: string;
    role: string;
    avatarInitials: string;
  };
  academicSession: {
    currentDate: string;
    year: string;
    term: string;
    workingDaysLeft: number;
  };
  kpis: {
    totalStudents: { value: number; change: number };
    totalStaff: { value: number; change: number };
    pendingAdmissions: { value: number; change: number };
    feeDues: { value: number; change: number };
  };
  studentOverview: {
    total: number;
    sections: StudentSectionBreakdown[];
  };
  attendanceToday: AttendanceStats;
  todayTasks: TaskItem[];
  feeCollection: FeeCollectionData;
  upcomingEvents: SchoolEvent[];
  recentAdmissions: AdmissionApplicant[];
  recentActivities: SchoolActivity[];
  classStrength: ClassStrengthItem[];
  academicPerformance: AcademicPerformanceData;
  admissionFunnel: AdmissionFunnelData;
  staffOverview: StaffBreakdown;
  genderBreakdown: GenderBreakdown;
  keyInsights: KeyInsight[];
  notices: NoticeItem[];
  communicationSummary: {
    noticesSent: number;
    smsDelivered: number;
    emailsDelivered: number;
  };
  strengthSummaries?: StrengthSummariesData;
  upcomingExaminations?: UpcomingExamWidgetItem[];
  pendingApprovals?: PendingApprovalItem[];
  unreadNotifications?: DashboardNotificationItem[];
  recentFeePayments?: RecentFeePaymentItem[];
  currentMonthCalendar?: CurrentMonthCalendarData;
  todaySchedule?: TodayScheduleItem[];
}
