import "server-only";
import { authRepository, SchoolRecord, UserRecord } from "@/server/auth/auth-repository";
import { tenantCache } from "@/server/integrations/redis";
import { ServiceUnavailableError, TenantMismatchError, TenantNotFoundError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { captureException } from "@/lib/observability/error-reporter";
import { formatAvatarInitials, formatRoleLabel } from "@/modules/school/utils/shell-props";
import { ADMISSION_STATUS_META } from "@/modules/school/admissions/types";
import type { SchoolDashboardData } from "@/modules/school/types";
import { admissionsRepository } from "./admissions-repository";
import { roundToOneDecimal } from "./admissions-analytics";
import { communicationStore } from "./communication-store";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";

function getCurrentAcademicSession(): SchoolDashboardData["academicSession"] {
  const now = new Date();
  const formattedDate = new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(now);

  // Extract calendar date in Asia/Kolkata so session calculation is timezone-consistent
  const istParts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  }).formatToParts(now);

  const yearNum = Number(istParts.find((p) => p.type === "year")?.value || now.getFullYear());
  const monthNum = Number(istParts.find((p) => p.type === "month")?.value || now.getMonth() + 1);
  const dayNum = Number(istParts.find((p) => p.type === "day")?.value || now.getDate());

  const startYear = monthNum >= 4 ? yearNum : yearNum - 1;
  const endYear = startYear + 1;
  const term = monthNum >= 4 && monthNum <= 9 ? "Term 1" : "Term 2";

  const todayUtc = Date.UTC(yearNum, monthNum - 1, dayNum);
  const sessionEndUtc = Date.UTC(endYear, 2, 31); // March 31 of academic end year
  const daysLeft = Math.max(0, Math.ceil((sessionEndUtc - todayUtc) / (1000 * 60 * 60 * 24)));

  return {
    currentDate: formattedDate,
    year: `${startYear} – ${endYear}`,
    term,
    workingDaysLeft: daysLeft,
  };
}

const DASHBOARD_CACHE_TTL_SECONDS = 60;
const inFlightDashboardLoads = new Map<string, Promise<SchoolDashboardData>>();

function withDashboardTtlJitter(baseSeconds: number): number {
  return baseSeconds + Math.max(1, Math.round(baseSeconds * 0.15 * Math.random()));
}

async function singleFlightDashboard(
  flightKey: string,
  loader: () => Promise<SchoolDashboardData>,
): Promise<SchoolDashboardData> {
  const existing = inFlightDashboardLoads.get(flightKey);
  if (existing) {
    return existing;
  }
  const promise = loader().finally(() => {
    inFlightDashboardLoads.delete(flightKey);
  });
  inFlightDashboardLoads.set(flightKey, promise);
  return promise;
}

function formatSafeIstDate(iso: string, includeTime: boolean = false): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat(
    "en-IN",
    includeTime
      ? {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Kolkata",
        }
      : {
          day: "2-digit",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Kolkata",
        },
  ).format(parsed);
}

function isValidCachedDashboardData(
  cached: unknown,
  expectedSchoolId: string,
): cached is SchoolDashboardData {
  if (!cached || typeof cached !== "object") return false;
  const d = cached as Partial<SchoolDashboardData>;
  return Boolean(
    d.school?.id === expectedSchoolId &&
      d.currentUser &&
      d.academicSession &&
      d.kpis?.totalStudents &&
      d.kpis?.totalStaff &&
      d.kpis?.pendingAdmissions &&
      d.kpis?.feeDues &&
      d.studentOverview &&
      Array.isArray(d.studentOverview.sections) &&
      d.attendanceToday &&
      Array.isArray(d.todayTasks) &&
      d.feeCollection &&
      Array.isArray(d.feeCollection.monthlyTrends) &&
      Array.isArray(d.upcomingEvents) &&
      Array.isArray(d.recentAdmissions) &&
      Array.isArray(d.recentActivities) &&
      Array.isArray(d.classStrength) &&
      d.academicPerformance &&
      Array.isArray(d.academicPerformance.termTrends) &&
      Array.isArray(d.academicPerformance.topClasses) &&
      d.admissionFunnel &&
      d.staffOverview &&
      d.genderBreakdown &&
      Array.isArray(d.keyInsights) &&
      Array.isArray(d.notices) &&
      d.communicationSummary,
  );
}

function buildEmptyDashboardData(
  school: SchoolRecord,
  user?: Pick<UserRecord, "name" | "role"> | null,
): SchoolDashboardData {
  const userName = user?.name?.trim() || "School Administrator";
  const userRole = user?.role ? formatRoleLabel(user.role) : "School Admin";

  return {
    school: {
      id: school.id,
      name: school.name,
      slug: school.slug,
      uniqueId: school.uniqueId ?? null,
      code: school.code || "",
      affiliationBoard: school.affiliationBoard || "Not Specified",
      city: school.city || "",
      state: school.state || "",
    },
    currentUser: {
      name: userName,
      role: userRole,
      avatarInitials: formatAvatarInitials(userName),
    },
    academicSession: getCurrentAcademicSession(),
    kpis: {
      totalStudents: { value: 0, change: 0 },
      totalStaff: { value: 0, change: 0 },
      pendingAdmissions: { value: 0, change: 0 },
      feeDues: { value: 0, change: 0 },
    },
    studentOverview: {
      total: 0,
      sections: [],
    },
    attendanceToday: {
      rate: 0,
      present: 0,
      absent: 0,
      notMarked: 0,
    },
    todayTasks: [],
    feeCollection: {
      collectedAmount: 0,
      collectionRate: 0,
      totalFee: 0,
      pendingFee: 0,
      overdueFee: 0,
      monthlyTrends: [],
    },
    upcomingEvents: [],
    recentAdmissions: [],
    recentActivities: [],
    classStrength: [],
    academicPerformance: {
      overallPassRate: 0,
      trendVsLastTerm: 0,
      termTrends: [],
      topClasses: [],
    },
    admissionFunnel: {
      enquiries: 0,
      applications: 0,
      shortlisted: 0,
      admitted: 0,
      conversionRate: 0,
      trendVsLastYear: 0,
    },
    staffOverview: {
      total: 0,
      teaching: 0,
      teachingPercentage: 0,
      nonTeaching: 0,
      nonTeachingPercentage: 0,
      administrative: 0,
      adminPercentage: 0,
    },
    genderBreakdown: {
      total: 0,
      boys: 0,
      boysPercentage: 0,
      girls: 0,
      girlsPercentage: 0,
    },
    keyInsights: [],
    notices: [],
    communicationSummary: {
      noticesSent: 0,
      smsDelivered: 0,
      emailsDelivered: 0,
    },
    strengthSummaries: {
      students: 0,
      parents: 0,
      teachers: 0,
      staff: 0,
    },
    upcomingExaminations: [],
    pendingApprovals: [],
    unreadNotifications: [],
    recentFeePayments: [],
    todaySchedule: [],
  };
}

async function withDashboardTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function buildLiveDashboardData(
  school: SchoolRecord,
  user?: Pick<UserRecord, "name" | "role"> | null,
): Promise<SchoolDashboardData> {
  const base = buildEmptyDashboardData(school, user);

  const shouldQueryDb = process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl();
  const nowIstParts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  }).formatToParts(new Date());
  const istYear = Number(nowIstParts.find((p) => p.type === "year")?.value || new Date().getUTCFullYear());
  const istMonth = Number(nowIstParts.find((p) => p.type === "month")?.value || new Date().getUTCMonth() + 1) - 1;
  const istDay = Number(nowIstParts.find((p) => p.type === "day")?.value || new Date().getUTCDate());

  const todayStart = new Date(Date.UTC(istYear, istMonth, istDay));
  const todayEnd = new Date(Date.UTC(istYear, istMonth, istDay + 1));
  const monthStart = new Date(Date.UTC(istYear, istMonth, 1));
  const monthEnd = new Date(Date.UTC(istYear, istMonth + 1, 1));
  const nineMonthsAgo = new Date(Date.UTC(istYear, istMonth - 8, 1));

  const [summaryResult, aggResult] = await Promise.allSettled([
    withDashboardTimeout(
      admissionsRepository.getDashboardAggregateSummary(school.id),
      7500,
      "admissionsRepository.getDashboardAggregateSummary",
    ),
    shouldQueryDb
      ? withDashboardTimeout(
          db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT set_config('app.current_school_id', ${school.id}, true)`;
            const [
              studentCount,
              parentCount,
              teacherCount,
              staffCount,
              gradeGroups,
              genderGroups,
              todayAttendance,
              feeLedgerAgg,
              feePaidAgg,
              recentFeePayments,
              paymentTrendRows,
              calendarEvents,
              monthCalendarEvents,
              pendingLeavesCount,
              pendingCorrectionsCount,
            ] = await Promise.all([
              tx.student.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
              tx.guardian.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
              tx.teacherProfile.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
              tx.staffMember.count({
                where: { schoolId: school.id, status: { not: "INACTIVE" } },
              }),
              tx.student.groupBy({
                by: ["currentGrade"],
                where: { schoolId: school.id, status: "ACTIVE" },
                _count: { _all: true },
              }),
              tx.student.groupBy({
                by: ["gender"],
                where: { schoolId: school.id, status: "ACTIVE" },
                _count: { _all: true },
              }),
              tx.studentAttendanceRecord.groupBy({
                by: ["status"],
                where: {
                  schoolId: school.id,
                  attendanceDate: { gte: todayStart, lt: todayEnd },
                },
                _count: { _all: true },
              }),
              tx.admissionFeeLedger.aggregate({
                where: { schoolId: school.id },
                _sum: { totalFeePaise: true, concessionPaise: true },
              }),
              tx.admissionFeePayment.aggregate({
                where: { schoolId: school.id },
                _sum: { amountPaise: true },
              }),
              tx.admissionFeePayment.findMany({
                where: { schoolId: school.id },
                orderBy: { paymentDate: "desc" },
                take: 12,
                select: {
                  id: true,
                  receiptNumber: true,
                  feeHead: true,
                  amountPaise: true,
                  paymentDate: true,
                  paymentMode: true,
                  application: {
                    select: {
                      studentName: true,
                      admissionNumber: true,
                      applicationCode: true,
                      gradeApplied: true,
                    },
                  },
                },
              }),
              tx.admissionFeePayment.findMany({
                where: { schoolId: school.id, paymentDate: { gte: nineMonthsAgo } },
                select: { paymentDate: true, amountPaise: true },
                take: 2500,
              }),
              tx.schoolCalendarEvent.findMany({
                where: { schoolId: school.id, startDate: { gte: todayStart } },
                orderBy: { startDate: "asc" },
                take: 12,
              }),
              tx.schoolCalendarEvent.findMany({
                where: {
                  schoolId: school.id,
                  startDate: { lt: monthEnd },
                  endDate: { gte: monthStart },
                },
                orderBy: { startDate: "asc" },
                take: 60,
                select: {
                  id: true,
                  title: true,
                  eventType: true,
                  startDate: true,
                  endDate: true,
                  isAllDay: true,
                  startTime: true,
                  classScope: true,
                },
              }),
              tx.staffLeaveRequest.count({
                where: { schoolId: school.id, status: "PENDING" },
              }),
              tx.attendanceCorrectionLog.count({
                where: { schoolId: school.id, createdAt: { gte: todayStart } },
              }),
            ]);

            return {
              studentCount,
              parentCount,
              teacherCount,
              staffCount,
              gradeGroups,
              genderGroups,
              todayAttendance,
              feeLedgerAgg,
              feePaidAgg,
              recentFeePayments,
              paymentTrendRows,
              calendarEvents,
              monthCalendarEvents,
              pendingLeavesCount,
              pendingCorrectionsCount,
            };
          }),
          7500,
          "schoolDashboard.liveAggregates",
        )
      : Promise.resolve(null),
  ]);

  if (summaryResult.status === "rejected") {
    const err = summaryResult.reason;
    if (err instanceof ServiceUnavailableError) {
      logger.warn(
        { schoolId: school.id, error: err.message },
        "[DashboardService] Admissions summary unavailable; returning base dashboard",
      );
      return base;
    }
    logger.warn(
      { schoolId: school.id, error: err instanceof Error ? err.message : String(err) },
      "[DashboardService] Admissions summary failed or timed out; continuing with partial data",
    );
  }

  try {
    if (summaryResult.status === "fulfilled") {
      const summary = summaryResult.value;
      const totalApps = summary.totalApplications;
      const admittedCount = summary.admittedCount;
      const conversionRate = totalApps > 0 ? roundToOneDecimal((admittedCount / totalApps) * 100) : 0;

      base.kpis.totalStudents = {
        value: Math.max(summary.activeStudentsCount, admittedCount),
        change: 0,
      };
      base.kpis.totalStaff = {
        value: summary.activeStaffCount,
        change: 0,
      };
      base.kpis.pendingAdmissions = {
        value: summary.pendingApplications,
        change: 0,
      };
      base.admissionFunnel = {
        enquiries: summary.enquiriesCount,
        applications: totalApps,
        shortlisted: summary.shortlistedPipeline,
        admitted: admittedCount,
        conversionRate,
        trendVsLastYear: 0,
      };
      base.recentAdmissions = summary.recentApplications.map((app) => {
        const mappedStatus =
          app.status === "ADMITTED"
            ? "Approved"
            : app.status === "DOCUMENTS_PENDING"
              ? "Documents Pending"
              : app.status === "REJECTED"
                ? "Waitlisted"
                : "Under Review";
        const meta = ADMISSION_STATUS_META[app.status] ?? ADMISSION_STATUS_META.UNDER_REVIEW;
        return {
          id: app.id,
          name: app.studentName,
          classApplied: app.gradeApplied,
          status: mappedStatus,
          statusColor: meta.textClass,
          statusBg: `${meta.bgClass} ${meta.borderClass}`,
          appliedOn: formatSafeIstDate(app.appliedAt, false),
          initials: formatAvatarInitials(app.studentName),
          avatarBg: "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]",
        };
      });
      base.recentActivities = summary.recentActivities.map((act) => ({
        id: act.id,
        description: act.summary,
        timestamp: formatSafeIstDate(act.createdAt, true),
        type: "admission",
      }));
    }

    // Apply live cross-module tenant aggregates (students, parents, teachers, staff, attendance, fees, calendar, approvals)
    if (shouldQueryDb && aggResult.status === "fulfilled" && aggResult.value) {
      try {
        const agg = aggResult.value;

        const effectiveStudents = Math.max(agg.studentCount, base.kpis.totalStudents.value);
        const effectiveStaff = Math.max(agg.staffCount, base.kpis.totalStaff.value);
        base.kpis.totalStudents.value = effectiveStudents;
        base.kpis.totalStaff.value = effectiveStaff;
        base.strengthSummaries = {
          students: effectiveStudents,
          parents: agg.parentCount,
          teachers: agg.teacherCount,
          staff: effectiveStaff,
        };
        base.staffOverview = {
          total: effectiveStaff,
          teaching: agg.teacherCount,
          teachingPercentage:
            effectiveStaff > 0 ? Math.round((agg.teacherCount / effectiveStaff) * 100) : 0,
          nonTeaching: Math.max(0, effectiveStaff - agg.teacherCount),
          nonTeachingPercentage:
            effectiveStaff > 0
              ? Math.round((Math.max(0, effectiveStaff - agg.teacherCount) / effectiveStaff) * 100)
              : 0,
          administrative: 0,
          adminPercentage: 0,
        };

        // Class strength breakdown
        base.classStrength = agg.gradeGroups
          .map((g) => ({
            range: g.currentGrade,
            count: g._count._all,
          }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8);

        // Gender breakdown from real Student.gender rows
        let boys = 0;
        let girls = 0;
        for (const g of agg.genderGroups) {
          const val = String(g.gender || "").trim().toLowerCase();
          if (val === "male" || val === "boy" || val === "boys" || val === "m") {
            boys += g._count._all;
          } else if (val === "female" || val === "girl" || val === "girls" || val === "f") {
            girls += g._count._all;
          }
        }
        const genderTotal = boys + girls;
        base.genderBreakdown = {
          total: effectiveStudents,
          boys,
          boysPercentage: genderTotal > 0 ? Math.round((boys / genderTotal) * 100) : 0,
          girls,
          girlsPercentage: genderTotal > 0 ? Math.round((girls / genderTotal) * 100) : 0,
        };

        // Today's student attendance
        const present =
          agg.todayAttendance.find((a) => a.status === "PRESENT")?._count._all ?? 0;
        const absent =
          agg.todayAttendance.find((a) => a.status === "ABSENT")?._count._all ?? 0;
        const leave =
          agg.todayAttendance.find((a) => a.status === "LEAVE")?._count._all ?? 0;
        const markedTotal = present + absent + leave;
        base.attendanceToday = {
          present,
          absent: absent + leave,
          notMarked: Math.max(0, effectiveStudents - markedTotal),
          rate: markedTotal > 0 ? roundToOneDecimal((present / markedTotal) * 100) : 0,
        };

        // Fee collection & pending dues
        const totalFeeRupees = Math.round(
          Math.max(
            0,
            (agg.feeLedgerAgg._sum.totalFeePaise ?? 0) -
              (agg.feeLedgerAgg._sum.concessionPaise ?? 0),
          ) / 100,
        );
        const collectedRupees = Math.round((agg.feePaidAgg._sum.amountPaise ?? 0) / 100);
        const pendingRupees = Math.max(0, totalFeeRupees - collectedRupees);

        // Monthly trends aggregated strictly from real AdmissionFeePayment rows
        const monthlyBuckets = new Map<string, number>();
        for (const p of agg.paymentTrendRows) {
          const dt = new Date(p.paymentDate);
          if (Number.isNaN(dt.getTime())) continue;
          const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
          monthlyBuckets.set(key, (monthlyBuckets.get(key) ?? 0) + p.amountPaise);
        }
        const monthlyTrends: SchoolDashboardData["feeCollection"]["monthlyTrends"] = [];
        if (monthlyBuckets.size > 0) {
          for (let offset = 8; offset >= 0; offset -= 1) {
            const slot = new Date(Date.UTC(istYear, istMonth - offset, 1));
            const key = `${slot.getUTCFullYear()}-${String(slot.getUTCMonth() + 1).padStart(2, "0")}`;
            const label = slot.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
            monthlyTrends.push({
              month: label,
              collected: Math.round((monthlyBuckets.get(key) ?? 0) / 100),
              due: 0,
            });
          }
        }

        base.feeCollection = {
          totalFee: totalFeeRupees,
          collectedAmount: collectedRupees,
          pendingFee: pendingRupees,
          overdueFee: 0,
          collectionRate:
            totalFeeRupees > 0 ? roundToOneDecimal((collectedRupees / totalFeeRupees) * 100) : 0,
          monthlyTrends,
        };
        base.kpis.feeDues.value = pendingRupees;
        base.studentOverview.total = effectiveStudents;

        base.recentFeePayments = agg.recentFeePayments.map((p) => ({
          id: p.id,
          receiptNumber: p.receiptNumber,
          studentName: p.application.studentName,
          admissionNumber: p.application.admissionNumber || p.application.applicationCode,
          classLabel: p.application.gradeApplied,
          paymentDate: formatSafeIstDate(p.paymentDate.toISOString(), false),
          paymentMode: p.paymentMode || "Online",
          feeHead: p.feeHead,
          amountRupees: Math.round(p.amountPaise / 100),
          status: "Paid",
        }));

        // Current IST month calendar markers & Today's Schedule
        const daysInMonth = new Date(Date.UTC(istYear, istMonth + 1, 0)).getUTCDate();
        const firstDayWeekday = new Date(Date.UTC(istYear, istMonth, 1)).getUTCDay();
        const monthLabel = new Date(Date.UTC(istYear, istMonth, 1)).toLocaleString("en-US", {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        });
        const markers: NonNullable<SchoolDashboardData["currentMonthCalendar"]>["markers"] = [];
        const todaySchedule: NonNullable<SchoolDashboardData["todaySchedule"]> = [];
        for (const ev of agg.monthCalendarEvents) {
          const evStart = ev.startDate;
          const evEnd = ev.endDate;
          if (evStart.getUTCFullYear() === istYear && evStart.getUTCMonth() === istMonth) {
            markers.push({
              day: evStart.getUTCDate(),
              eventType: ev.eventType,
              title: ev.title,
            });
          }
          if (evStart < todayEnd && evEnd >= todayStart) {
            todaySchedule.push({
              id: ev.id,
              timeLabel: ev.isAllDay ? "All Day" : ev.startTime || "Scheduled",
              title: ev.title,
              locationLabel: ev.classScope || ev.eventType,
              status: "Ongoing",
            });
          }
        }
        base.currentMonthCalendar = {
          year: istYear,
          monthIndex: istMonth,
          monthLabel,
          daysInMonth,
          firstDayWeekday,
          todayDay: istDay,
          markers,
        };
        base.todaySchedule = todaySchedule.slice(0, 6);

        // Upcoming examinations & school calendar events / notices
        const examEvents = agg.calendarEvents.filter((e) => e.eventType === "EXAM");
        const otherEvents = agg.calendarEvents.filter((e) => e.eventType !== "EXAM");
        base.upcomingExaminations = examEvents.slice(0, 4).map((e) => ({
          id: e.id,
          title: e.title,
          date: formatSafeIstDate(e.startDate.toISOString(), false),
          classScope: e.classScope || "All Classes",
          eventType: e.eventType,
        }));
        base.upcomingEvents = otherEvents.slice(0, 5).map((e) => {
          const d = e.startDate;
          return {
            id: e.id,
            date: formatSafeIstDate(d.toISOString(), false),
            day: String(d.getUTCDate()).padStart(2, "0"),
            month: d.toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
            title: e.title,
            time: e.isAllDay ? "All Day" : e.startTime || "Scheduled",
            category:
              e.eventType === "PTM"
                ? "PTM"
                : e.eventType === "ACTIVITY"
                  ? "Sports"
                  : "Academic",
            badgeBg: "bg-[#F6F2FF] dark:bg-[#1D1538]",
            badgeText: "text-[#5B21B6] dark:text-[#C4B5FD]",
          };
        });
        const commsState = await communicationStore.getState(school.id).catch(() => null);
        const publishedCirculars = (commsState?.notices ?? []).filter(
          (n) => n.status === "PUBLISHED",
        );
        const eventNotices = agg.calendarEvents.slice(0, 4).map((e) => ({
          id: e.id,
          title: e.title,
          summary: e.description || `${e.eventType} scheduled`,
          date: formatSafeIstDate(e.startDate.toISOString(), false),
          iconType: (e.eventType === "EXAM" ? "calendar" : "bell") as "calendar" | "bell",
        }));
        const circularNotices = publishedCirculars.slice(0, 4).map((c) => ({
          id: c.id,
          title: `${c.isPinned ? "[Pinned] " : ""}${c.title}`,
          summary: c.body.slice(0, 120),
          date: c.publishDate,
          iconType: "bell" as const,
        }));
        base.notices = [...circularNotices, ...eventNotices].slice(0, 6);
        base.communicationSummary = {
          ...base.communicationSummary,
          noticesSent: publishedCirculars.length,
        };

        // Pending approvals & unread notifications
        const approvals: NonNullable<SchoolDashboardData["pendingApprovals"]> = [];
        const notifications: NonNullable<SchoolDashboardData["unreadNotifications"]> = [];

        const pendingAdmissionsCount = base.kpis.pendingAdmissions.value;
        if (pendingAdmissionsCount > 0) {
          approvals.push({
            id: "appr-admissions",
            title: `${pendingAdmissionsCount} Admissions waiting review`,
            category: "Admissions",
            count: pendingAdmissionsCount,
            href: `/${school.slug}/admissions?tab=admitted`,
          });
          notifications.push({
            id: "notif-admissions",
            title: "Pending Admission Reviews",
            message: `${pendingAdmissionsCount} student application(s) await verification.`,
            timeLabel: "Active",
            severity: "warning",
            unread: true,
            href: `/${school.slug}/admissions?tab=admitted`,
          });
        }
        if (agg.pendingLeavesCount > 0) {
          approvals.push({
            id: "appr-leaves",
            title: `${agg.pendingLeavesCount} Staff leave request(s)`,
            category: "Staff Leave",
            count: agg.pendingLeavesCount,
            href: `/${school.slug}/staff/leaves`,
          });
          notifications.push({
            id: "notif-leaves",
            title: "Staff Leave Requests",
            message: `${agg.pendingLeavesCount} staff leave application(s) require approval.`,
            timeLabel: "Pending",
            severity: "urgent",
            unread: true,
            href: `/${school.slug}/staff/leaves`,
          });
        }
        if (agg.pendingCorrectionsCount > 0) {
          approvals.push({
            id: "appr-attendance",
            title: `${agg.pendingCorrectionsCount} Attendance correction(s) today`,
            category: "Attendance",
            count: agg.pendingCorrectionsCount,
            href: `/${school.slug}/attendance/corrections`,
          });
        }
        if (pendingRupees > 0) {
          notifications.push({
            id: "notif-dues",
            title: "Fee Dues Summary",
            message: `₹${pendingRupees.toLocaleString("en-IN")} total pending fee balance.`,
            timeLabel: "Current",
            severity: "info",
            unread: true,
            href: `/${school.slug}/admissions?tab=admitted`,
          });
        }

        base.pendingApprovals = approvals;
        base.unreadNotifications = notifications;
      } catch (aggErr) {
        logger.warn(
          { schoolId: school.id, err: aggErr },
          "[DashboardService] Live tenant aggregates partially skipped",
        );
      }
    } else {
      base.strengthSummaries = {
        students: base.kpis.totalStudents.value,
        parents: 0,
        teachers: 0,
        staff: base.kpis.totalStaff.value,
      };
    }

    return base;
  } catch (err) {
    captureException(err, {
      schoolId: school.id,
      tags: { area: "buildLiveDashboardData.map" },
    });
    return base;
  }
}

export const schoolDashboardService = {
  getSafeFallbackDashboardData(
    school: SchoolRecord,
    user?: Pick<UserRecord, "name" | "role"> | null,
  ): SchoolDashboardData {
    return buildEmptyDashboardData(school, user);
  },

  /**
   * Fast path: builds or fetches tenant-cached dashboard state directly from the
   * already-verified session school & user records (0 redundant DB round-trips).
   */
  async getDashboardDataFromSession(
    school: SchoolRecord,
    user: Pick<UserRecord, "id" | "name" | "role" | "schoolId">,
  ): Promise<{ data: SchoolDashboardData; cacheHit: boolean }> {
    if (!school?.id) {
      throw new TenantNotFoundError("Registered school not found.");
    }
    if (user.role !== "PLATFORM_SUPER_ADMIN" && user.schoolId !== school.id) {
      throw new TenantMismatchError("Access denied: requested school belongs to another tenant.");
    }

    const cacheKey = `dashboard:v2:${user.id}`;
    const cached = await tenantCache.get<SchoolDashboardData>(school.id, cacheKey);
    if (isValidCachedDashboardData(cached, school.id)) {
      return { data: cached, cacheHit: true };
    }

    const fresh = await singleFlightDashboard(`${school.id}:${cacheKey}`, async () => {
      const data = await buildLiveDashboardData(school, user);
      await tenantCache.set(school.id, cacheKey, data, withDashboardTtlJitter(DASHBOARD_CACHE_TTL_SECONDS));
      return data;
    });
    return { data: fresh, cacheHit: false };
  },

  /**
   * Returns tenant-scoped dashboard state for the registered school.
   * Rejects missing schools and cross-tenant user access.
   */
  async getDashboardData(schoolId: string, currentUserId?: string): Promise<SchoolDashboardData> {
    if (!schoolId?.trim()) {
      throw new TenantNotFoundError("School tenant identifier is required.");
    }

    const school = await authRepository.findSchoolById(schoolId);
    if (!school) {
      throw new TenantNotFoundError("Registered school not found.");
    }

    const user = currentUserId ? await authRepository.findUserById(currentUserId) : null;
    if (user && user.role !== "PLATFORM_SUPER_ADMIN" && user.schoolId !== school.id) {
      throw new TenantMismatchError("Access denied: requested school belongs to another tenant.");
    }

    const cacheKey = user ? `dashboard:v2:${user.id}` : "dashboard:v2:anon";
    const cached = await tenantCache.get<SchoolDashboardData>(school.id, cacheKey);
    if (isValidCachedDashboardData(cached, school.id)) {
      return cached;
    }

    return singleFlightDashboard(`${school.id}:${cacheKey}`, async () => {
      const fresh = await buildLiveDashboardData(school, user);
      await tenantCache.set(school.id, cacheKey, fresh, withDashboardTtlJitter(DASHBOARD_CACHE_TTL_SECONDS));
      return fresh;
    });
  },

  /**
   * Returns only the schools the authenticated user is authorized to view.
   * Non-platform users are strictly scoped to their own tenant school.
   */
  async getSchoolsForUser(
    user: Pick<UserRecord, "role" | "schoolId">,
    sessionSchool?: SchoolRecord | null,
  ): Promise<SchoolRecord[]> {
    if (user.role === "PLATFORM_SUPER_ADMIN") {
      return authRepository.getAllSchools();
    }

    const ownSchoolId = sessionSchool?.id || user.schoolId;
    if (!ownSchoolId) {
      return [];
    }

    const ownSchool =
      sessionSchool && sessionSchool.id === ownSchoolId
        ? sessionSchool
        : await authRepository.findSchoolById(ownSchoolId);

    return ownSchool ? [ownSchool] : [];
  },
};
