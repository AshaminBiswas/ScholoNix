import "server-only";
import { randomUUID } from "node:crypto";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformAdminAuthService } from "./platform-admin-auth";
import { platformEmployeesService } from "./platform-employees-service";
import { platformPlansService } from "./platform-plans-service";
import { platformRetentionService } from "./platform-retention-service";
import { platformSalesService } from "./platform-sales-service";
import { platformService } from "./platform-service";
import {
  SAAS_PLAN_CATALOG,
  type PlatformPlanRecord,
  type PlatformSchoolEntry,
} from "@/modules/platform/types";
import type {
  CoachingStatus,
  EmployeeCoachingItem,
  EmployeeLeaderboardRow,
  EmployeePerfDepartmentRow,
  EmployeePerfFilters,
  EmployeePerfMonthlyPoint,
  EmployeePerfRange,
  EmployeePerfTier,
  EmployeePerformanceSnapshot,
} from "@/modules/platform/employee-performance-types";
import type { LogEmployeeCoachingInput } from "@/modules/platform/employee-performance-schemas";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const COACHING_AUDIT_ACTION = "PLATFORM_EMPLOYEE_COACHING_LOGGED";

interface StoredCoachingRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  topic: string;
  status: CoachingStatus;
  notes: string;
  updatedAt: string;
}

const globalForEmpPerf = globalThis as unknown as {
  __platformEmpCoachingMem?: StoredCoachingRecord[];
};

function getMemCoaching(): StoredCoachingRecord[] {
  if (!globalForEmpPerf.__platformEmpCoachingMem) {
    globalForEmpPerf.__platformEmpCoachingMem = [];
  }
  return globalForEmpPerf.__platformEmpCoachingMem;
}

export function resetPlatformEmployeePerfMemoryForTests(): void {
  globalForEmpPerf.__platformEmpCoachingMem = [];
}

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: EmployeePerfRange, nowMs = Date.now()) {
  const ist = toIstParts(nowMs);
  const endMs = istMidnightUtcMs(ist.year, ist.month, ist.day + 1);
  if (range === "fy") {
    const fyStartYear = ist.month >= 3 ? ist.year : ist.year - 1;
    return {
      startMs: istMidnightUtcMs(fyStartYear, 3, 1),
      endMs,
      label: `FY ${fyStartYear}–${String((fyStartYear + 1) % 100).padStart(2, "0")}`,
    };
  }
  if (range === "q3") {
    const qStartMonth = Math.floor(ist.month / 3) * 3;
    return {
      startMs: istMidnightUtcMs(ist.year, qStartMonth, 1),
      endMs,
      label: `Q${Math.floor(qStartMonth / 3) + 1} ${ist.year}`,
    };
  }
  const days = Number(range);
  return {
    startMs: endMs - days * DAY_MS,
    endMs,
    label: `Last ${days} Days`,
  };
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EM";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]!}${parts[parts.length - 1]![0]!}`.toUpperCase();
}

function formatCompactInr(paise: number): string {
  const rupees = paise / 100;
  if (rupees >= 10_000_000) return `₹${(rupees / 10_000_000).toFixed(2)}Cr`;
  if (rupees >= 100_000) return `₹${(rupees / 100_000).toFixed(1)}L`;
  return `₹${Math.round(rupees).toLocaleString("en-IN")}`;
}

function mapLocationToRegion(loc: string | null | undefined): string {
  if (!loc) return "Unspecified";
  const norm = loc.trim().toLowerCase();
  if (/mumbai|pune|maharashtra|ahmedabad|surat|gujarat|goa|nagpur|west/.test(norm)) return "West India";
  if (/bengaluru|bangalore|chennai|hyderabad|kochi|karnataka|tamil|telangana|kerala|andhra|south/.test(norm)) {
    return "South India";
  }
  if (/delhi|noida|gurgaon|gurugram|jaipur|chandigarh|lucknow|punjab|haryana|rajasthan|uttar|north|indore|bhopal/.test(norm)) {
    return "North India";
  }
  if (/kolkata|bengal|odisha|bhubaneswar|patna|bihar|guwahati|assam|ranchi|jharkhand|east/.test(norm)) {
    return "East & NE";
  }
  return "Unspecified";
}

function buildPlanPriceMap(plans: PlatformPlanRecord[]) {
  const map = new Map<string, { monthly: number; yearlyEq: number }>();
  for (const [tier, cat] of Object.entries(SAAS_PLAN_CATALOG)) {
    map.set(tier, { monthly: cat.monthlyPaise, yearlyEq: cat.yearlyMonthlyEquivalentPaise });
  }
  for (const p of plans) {
    if (!p.isCustomPricing && p.monthlyPaise > 0) {
      const yearlyEq = p.yearlyPaise > 0 ? Math.round(p.yearlyPaise / 12) : p.monthlyPaise;
      map.set(p.code.toUpperCase(), { monthly: p.monthlyPaise, yearlyEq });
      if (!map.has(p.basePlanTier) || p.code.toLowerCase() === p.basePlanTier.toLowerCase()) {
        map.set(p.basePlanTier, { monthly: p.monthlyPaise, yearlyEq });
      }
    }
  }
  return map;
}

function schoolMrrPaise(
  entry: PlatformSchoolEntry,
  priceMap: Map<string, { monthly: number; yearlyEq: number }>,
): number {
  const codeKey = entry.school.planCode?.toUpperCase();
  const pricing = (codeKey && priceMap.get(codeKey)) || priceMap.get(entry.school.plan) || {
    monthly: 0,
    yearlyEq: 0,
  };
  return entry.school.billingCycle === "YEARLY" ? pricing.yearlyEq : pricing.monthly;
}

function isActivePaying(e: PlatformSchoolEntry): boolean {
  return (
    e.school.status === "ACTIVE" &&
    e.school.subscriptionStatus !== "CANCELED" &&
    e.school.subscriptionStatus !== "TRIALING"
  );
}

function roleToDepartment(role: string): string {
  switch (role) {
    case "SUPPORT_AGENT":
      return "Support Ops";
    case "BILLING_MANAGER":
      return "Finance & Billing";
    case "OPERATIONS":
      return "Operations";
    case "SUPER_ADMIN":
      return "Executive Leadership";
    default:
      return "General";
  }
}

export const platformEmployeePerformanceService = {
  async loadCoachingSessions(): Promise<Map<string, StoredCoachingRecord>> {
    const map = new Map<string, StoredCoachingRecord>();
    if (process.env.NODE_ENV === "test") {
      for (const rec of getMemCoaching()) {
        map.set(rec.employeeId, rec);
      }
      return map;
    }

    try {
      const logs = await platformService.listAuditLogs({ q: COACHING_AUDIT_ACTION });
      // Logs come newest-first typically; keep latest per employeeId by updatedAt
      for (const log of logs) {
        if (log.action !== COACHING_AUDIT_ACTION) continue;
        const d = (log.metadata ?? {}) as Record<string, unknown>;
        const employeeId = typeof d.employeeId === "string" ? d.employeeId : log.entityId;
        if (!employeeId) continue;
        const updatedAt = typeof d.updatedAt === "string" ? d.updatedAt : log.createdAt;
        const existing = map.get(employeeId);
        if (existing && Date.parse(existing.updatedAt) >= Date.parse(updatedAt)) continue;
        const rawStatus = typeof d.status === "string" ? d.status : "SCHEDULED";
        const status: CoachingStatus =
          rawStatus === "COMPLETED" || rawStatus === "CANCELLED" ? rawStatus : "SCHEDULED";
        map.set(employeeId, {
          id: log.id,
          employeeId,
          employeeName: typeof d.employeeName === "string" ? d.employeeName : "Team Member",
          topic: typeof d.topic === "string" ? d.topic : "1:1 Performance Coaching",
          status,
          notes: typeof d.notes === "string" ? d.notes : "",
          updatedAt,
        });
      }
    } catch {
      // Gracefully fall back to empty map if audit store unreachable
    }
    return map;
  },

  async logCoachingSession(
    input: LogEmployeeCoachingInput,
    actorId: string,
  ): Promise<StoredCoachingRecord> {
    const updatedAt = new Date().toISOString();
    const record: StoredCoachingRecord = {
      id: randomUUID(),
      employeeId: input.employeeId,
      employeeName: input.employeeName,
      topic: input.topic,
      status: input.status,
      notes: input.notes,
      updatedAt,
    };

    if (process.env.NODE_ENV === "test") {
      const list = getMemCoaching();
      const idx = list.findIndex((r) => r.employeeId === input.employeeId);
      if (idx >= 0) list[idx] = record;
      else list.unshift(record);
    }

    await logAuditEvent({
      schoolId: "platform",
      actorId,
      action: COACHING_AUDIT_ACTION,
      entityType: "PlatformEmployee",
      entityId: input.employeeId,
      details: {
        employeeId: record.employeeId,
        employeeName: record.employeeName,
        topic: record.topic,
        status: record.status,
        notes: record.notes,
        updatedAt: record.updatedAt,
      },
    });

    return record;
  },

  async getEmployeePerformanceSnapshot(
    filters: EmployeePerfFilters,
  ): Promise<EmployeePerformanceSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);
    const inWindowIso = (iso: string | null | undefined) => {
      if (!iso) return false;
      const t = Date.parse(iso);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    };

    const [
      employees,
      admins,
      schools,
      plans,
      tickets,
      crmDeals,
      monthlyQuotaPaise,
      retentionActions,
      coachingMap,
    ] = await Promise.all([
      platformEmployeesService.listEmployees().catch(() => []),
      platformAdminAuthService.listAdmins().catch(() => []),
      platformService.listSchools().catch(() => []),
      platformPlansService.listPlans().catch(() => []),
      platformService.listSupportTickets().catch(() => []),
      platformSalesService.loadCrmDeals().catch(() => []),
      platformSalesService.loadMonthlyQuotaPaise().catch(() => null),
      platformRetentionService.loadRetentionActions().catch(() => new Map()),
      this.loadCoachingSessions(),
    ]);

    const priceMap = buildPlanPriceMap(plans);
    const payingSchools = schools.filter(isActivePaying);
    const totalArrPaise = payingSchools.reduce((s, e) => s + schoolMrrPaise(e, priceMap) * 12, 0);
    const onboardingCompletedCount = schools.filter((e) => e.school.onboardingDone).length;
    const onboardingCompletionPct =
      schools.length > 0 ? round1((onboardingCompletedCount / schools.length) * 100) : 0;

    // Build deduplicated roster (HR employees + unlinked platform admins)
    const linkedAdminIds = new Set(
      employees.map((e) => e.linkedAdminId).filter((x): x is string => Boolean(x)),
    );
    const adminById = new Map(admins.map((a) => [a.id, a]));

    interface BaseRosterEntry {
      id: string;
      employeeCode: string;
      name: string;
      role: string;
      department: string;
      region: string;
      status: "ACTIVE" | "ON_LEAVE" | "INACTIVE" | "INVITED" | "SUSPENDED";
      source: "EMPLOYEE" | "ADMIN_ONLY";
      mfaEnabled: boolean | null;
      notes: string | null;
    }

    const roster: BaseRosterEntry[] = employees.map((emp) => ({
      id: emp.id,
      employeeCode: emp.employeeCode,
      name: emp.fullName,
      role: emp.designation || "Team Member",
      department: emp.department || "General",
      region: mapLocationToRegion(emp.workLocation),
      status: emp.status,
      source: "EMPLOYEE",
      mfaEnabled: emp.linkedAdminId ? (adminById.get(emp.linkedAdminId)?.twoFactorEnabled ?? null) : null,
      notes: emp.notes,
    }));

    for (const adm of admins) {
      if (linkedAdminIds.has(adm.id)) continue;
      roster.push({
        id: `adm-${adm.id}`,
        employeeCode: `ADM-${adm.id.slice(0, 4).toUpperCase()}`,
        name: adm.name,
        role: adm.role.replaceAll("_", " "),
        department: adm.department || roleToDepartment(adm.role),
        region: "Unspecified",
        status: adm.status === "ACTIVE" ? "ACTIVE" : "SUSPENDED",
        source: "ADMIN_ONLY",
        mfaEnabled: adm.twoFactorEnabled,
        notes: null,
      });
    }

    const activeFteCount = roster.filter((r) => r.status === "ACTIVE").length;
    const onLeaveCount = roster.filter((r) => r.status === "ON_LEAVE").length;
    const revenuePerFtePaise =
      activeFteCount > 0 ? Math.round(totalArrPaise / activeFteCount) : null;

    // Deals & Sales attribution in window
    const dealsInWindow = crmDeals.filter((d) => inWindowIso(d.closedAt || d.createdAt));
    const wonDealsInWindow = dealsInWindow.filter((d) => d.stage === "CLOSED_WON");
    const totalWonArrInWindow = wonDealsInWindow.reduce((s, d) => s + d.amountPaise, 0);
    const hasMonthlyQuota = monthlyQuotaPaise !== null && monthlyQuotaPaise > 0;
    const teamQuotaAttainmentPct = hasMonthlyQuota
      ? round1((totalWonArrInWindow / monthlyQuotaPaise) * 100)
      : null;

    const cycleDays: number[] = [];
    for (const d of wonDealsInWindow) {
      const start = Date.parse(d.createdAt);
      const end = Date.parse(d.closedAt || d.createdAt);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        cycleDays.push((end - start) / DAY_MS);
      }
    }
    const avgDealCycleDays =
      cycleDays.length > 0 ? round1(cycleDays.reduce((a, b) => a + b, 0) / cycleDays.length) : null;

    // Support Tickets & SLA (resolved <= 24 hours)
    const ticketsInWindow = tickets.filter((t) => inWindowIso(t.createdAt));
    const resolvedTickets = ticketsInWindow.filter(
      (t) => (t.status === "RESOLVED" || t.status === "CLOSED") && Boolean(t.resolvedAt),
    );
    let withinSlaCount = 0;
    const resHours: number[] = [];
    for (const t of resolvedTickets) {
      const start = Date.parse(t.createdAt);
      const end = Date.parse(t.resolvedAt!);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        const hrs = (end - start) / 3_600_000;
        resHours.push(hrs);
        if (hrs <= 24) withinSlaCount += 1;
      }
    }
    const supportSlaPct =
      resHours.length > 0 ? round1((withinSlaCount / resHours.length) * 100) : null;
    const avgResolutionHours =
      resHours.length > 0 ? round1(resHours.reduce((a, b) => a + b, 0) / resHours.length) : null;
    const ratedTickets = ticketsInWindow.filter((t) => typeof t.rating === "number" && t.rating > 0);
    const avgTicketRating =
      ratedTickets.length > 0
        ? round1(ratedTickets.reduce((s, t) => s + (t.rating ?? 0), 0) / ratedTickets.length)
        : null;

    // Per-owner sales & retention attribution maps
    const salesByOwner = new Map<string, { wonArr: number; wonCount: number; totalCount: number }>();
    for (const d of dealsInWindow) {
      const key = d.repName.trim().toLowerCase();
      if (!key) continue;
      const cur = salesByOwner.get(key) ?? { wonArr: 0, wonCount: 0, totalCount: 0 };
      cur.totalCount += 1;
      if (d.stage === "CLOSED_WON") {
        cur.wonCount += 1;
        cur.wonArr += d.amountPaise;
      }
      salesByOwner.set(key, cur);
    }

    const retByCsm = new Map<string, { total: number; saved: number; churned: number }>();
    let managedSchoolsTotal = 0;
    let retainedSchoolsTotal = 0;
    for (const act of retentionActions.values()) {
      const key = act.csmOwner.trim().toLowerCase();
      if (!key || key === "unassigned") continue;
      managedSchoolsTotal += 1;
      const cur = retByCsm.get(key) ?? { total: 0, saved: 0, churned: 0 };
      cur.total += 1;
      if (act.status === "SAVED") cur.saved += 1;
      if (act.status === "CHURNED") cur.churned += 1;
      else retainedSchoolsTotal += 1;
      retByCsm.set(key, cur);
    }
    const avgCsmRetentionPct =
      managedSchoolsTotal > 0 ? round1((retainedSchoolsTotal / managedSchoolsTotal) * 100) : null;

    // Build Leaderboard Rows
    let repsAtTargetCount = 0;
    let salesRepsTotal = 0;

    const allRows: EmployeeLeaderboardRow[] = roster.map((entry) => {
      const nameKey = entry.name.trim().toLowerCase();
      const salesStats = salesByOwner.get(nameKey);
      const retStats = retByCsm.get(nameKey);
      const coaching = coachingMap.get(entry.id);

      let primaryOutputLabel = "Platform Ops";
      let attainmentLabel = "—";
      let attainmentPct: number | null = null;
      let qualityLabel = entry.mfaEnabled === null ? "HR Record" : entry.mfaEnabled ? "MFA Verified" : "MFA Pending";
      let tier: EmployeePerfTier = "ON_TRACK";
      let reviewNote = entry.notes?.trim() || `Assigned to ${entry.department}.`;

      const wonArrPaise = salesStats?.wonArr ?? 0;
      const wonDealsCount = salesStats?.wonCount ?? 0;
      const managedSchoolsCount = retStats?.total ?? 0;
      const savedSchoolsCount = retStats?.saved ?? 0;

      if (salesStats && (salesStats.totalCount > 0 || wonArrPaise > 0)) {
        salesRepsTotal += 1;
        const winRate =
          salesStats.totalCount > 0 ? round1((salesStats.wonCount / salesStats.totalCount) * 100) : 0;
        primaryOutputLabel = `${formatCompactInr(wonArrPaise)} ARR`;
        qualityLabel = `${winRate}% Win Rate`;
        if (hasMonthlyQuota) {
          attainmentPct = round1((wonArrPaise / monthlyQuotaPaise) * 100);
          attainmentLabel = `${attainmentPct}%`;
          if (attainmentPct >= 100) {
            repsAtTargetCount += 1;
            tier = "TOP_PERFORMER";
          } else if (attainmentPct < 85) {
            tier = "COACHING";
          } else {
            tier = "ON_TRACK";
          }
        } else {
          attainmentLabel = `${wonDealsCount} Won`;
          if (wonDealsCount >= 2) tier = "TOP_PERFORMER";
        }
        reviewNote = `${wonDealsCount}/${salesStats.totalCount} deals won (${formatCompactInr(wonArrPaise)} ARR) in ${win.label}.`;
      } else if (retStats && retStats.total > 0) {
        const retPct = round1(((retStats.total - retStats.churned) / retStats.total) * 100);
        primaryOutputLabel = `${retStats.total} Schools`;
        attainmentPct = retPct;
        attainmentLabel = `${retPct}% Retained`;
        qualityLabel = `${retStats.saved} Saved`;
        if (retPct >= 95 && retStats.churned === 0) tier = "TOP_PERFORMER";
        else if (retPct < 85) tier = "COACHING";
        else tier = "ON_TRACK";
        reviewNote = `Managing ${retStats.total} retention accounts (${retStats.saved} saved, ${retStats.churned} churned).`;
      } else if (entry.department.toLowerCase().includes("support")) {
        primaryOutputLabel = `${resolvedTickets.length} Team Resolved`;
        attainmentPct = supportSlaPct;
        attainmentLabel = supportSlaPct === null ? "—" : `${supportSlaPct}% Team SLA`;
        qualityLabel = avgTicketRating === null ? "No ratings yet" : `${avgTicketRating}/5 CSAT`;
        if (supportSlaPct !== null && supportSlaPct >= 95) tier = "TOP_PERFORMER";
        else if (supportSlaPct !== null && supportSlaPct < 80) tier = "COACHING";
        reviewNote = "Team-level SLA metrics shown (per-ticket assignee column is not configured yet).";
      } else if (entry.status === "ON_LEAVE" || entry.status === "INACTIVE" || entry.status === "SUSPENDED") {
        primaryOutputLabel = entry.status.replaceAll("_", " ");
        attainmentLabel = "—";
      }

      if (coaching && coaching.status === "SCHEDULED" && tier === "ON_TRACK") {
        reviewNote = `${reviewNote} 1:1 scheduled: ${coaching.topic}.`;
      }

      return {
        id: entry.id,
        employeeCode: entry.employeeCode,
        name: entry.name,
        initials: initialsOf(entry.name),
        role: entry.role,
        department: entry.department,
        region: entry.region,
        status: entry.status,
        source: entry.source,
        primaryOutputLabel,
        attainmentLabel,
        attainmentPct,
        qualityLabel,
        tier,
        wonArrPaise,
        wonDealsCount,
        managedSchoolsCount,
        savedSchoolsCount,
        mfaEnabled: entry.mfaEnabled,
        reviewNote,
        coachingStatus: coaching?.status ?? null,
      };
    });

    // Departments Index
    const deptMap = new Map<string, { total: number; active: number; onLeave: number }>();
    for (const row of allRows) {
      const cur = deptMap.get(row.department) ?? { total: 0, active: 0, onLeave: 0 };
      cur.total += 1;
      if (row.status === "ACTIVE") cur.active += 1;
      if (row.status === "ON_LEAVE") cur.onLeave += 1;
      deptMap.set(row.department, cur);
    }
    const departments: EmployeePerfDepartmentRow[] = Array.from(deptMap.entries())
      .map(([department, counts]) => {
        const sharePct = allRows.length > 0 ? round1((counts.total / allRows.length) * 100) : 0;
        let goalLabel = `${counts.active}/${counts.total} Active`;
        if (department.toLowerCase().includes("support") && supportSlaPct !== null) {
          goalLabel = `${supportSlaPct}% SLA`;
        } else if (department.toLowerCase().includes("success") && avgCsmRetentionPct !== null) {
          goalLabel = `${avgCsmRetentionPct}% Retained`;
        } else if (department.toLowerCase().includes("sales") && teamQuotaAttainmentPct !== null) {
          goalLabel = `${teamQuotaAttainmentPct}% Quota`;
        }
        return {
          department,
          totalCount: counts.total,
          activeCount: counts.active,
          onLeaveCount: counts.onLeave,
          sharePct,
          goalLabel,
          barPct: counts.total > 0 ? Math.round((counts.active / counts.total) * 100) : 0,
        };
      })
      .sort((a, b) => b.totalCount - a.totalCount);

    // 6-Month Series (IST)
    const istEnd = toIstParts(win.endMs - 1);
    const monthlySeries: EmployeePerfMonthlyPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(istEnd.year, istEnd.month - i, 1));
      const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
      const bStart = istMidnightUtcMs(dt.getUTCFullYear(), dt.getUTCMonth(), 1);
      const bEnd = Math.min(win.endMs, istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1));

      const bucketWonArr = crmDeals
        .filter((d) => d.stage === "CLOSED_WON")
        .filter((d) => {
          const t = Date.parse(d.closedAt || d.createdAt);
          return Number.isFinite(t) && t >= bStart && t < bEnd;
        })
        .reduce((s, d) => s + d.amountPaise, 0);
      const cumArr = payingSchools
        .filter((e) => {
          const t = Date.parse(e.school.createdAt);
          return Number.isFinite(t) && t < bEnd;
        })
        .reduce((s, e) => s + schoolMrrPaise(e, priceMap) * 12, 0);

      monthlySeries.push({
        key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
        label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        quotaAttainmentPct: hasMonthlyQuota ? round1((bucketWonArr / monthlyQuotaPaise) * 100) : null,
        revenuePerFtePaise: activeFteCount > 0 && cumArr > 0 ? Math.round(cumArr / activeFteCount) : null,
      });
    }

    // Top performers (ranked strictly by real output)
    const topPerformers = [...allRows]
      .filter((r) => r.status === "ACTIVE")
      .sort((a, b) => {
        if (b.wonArrPaise !== a.wonArrPaise) return b.wonArrPaise - a.wonArrPaise;
        if (b.savedSchoolsCount !== a.savedSchoolsCount) return b.savedSchoolsCount - a.savedSchoolsCount;
        return (b.attainmentPct ?? -1) - (a.attainmentPct ?? -1);
      })
      .slice(0, 3);

    // Coaching Queue (flagged coaching employees + logged coaching sessions)
    const coachingQueue: EmployeeCoachingItem[] = [];
    const seenCoachEmp = new Set<string>();
    for (const row of allRows) {
      const existing = coachingMap.get(row.id);
      if (existing) {
        seenCoachEmp.add(row.id);
        coachingQueue.push({
          id: existing.id,
          employeeId: row.id,
          employeeName: row.name,
          topic: existing.topic,
          reason: row.reviewNote,
          status: existing.status,
          notes: existing.notes,
          updatedAt: existing.updatedAt,
        });
      } else if (row.tier === "COACHING") {
        seenCoachEmp.add(row.id);
        coachingQueue.push({
          id: `rec-${row.id}`,
          employeeId: row.id,
          employeeName: row.name,
          topic: `${row.department} Attainment Review`,
          reason: row.reviewNote,
          status: "RECOMMENDED",
          notes: "",
          updatedAt: null,
        });
      }
    }
    for (const rec of coachingMap.values()) {
      if (seenCoachEmp.has(rec.employeeId)) continue;
      coachingQueue.push({
        id: rec.id,
        employeeId: rec.employeeId,
        employeeName: rec.employeeName,
        topic: rec.topic,
        reason: rec.notes || "Logged 1:1 coaching session.",
        status: rec.status,
        notes: rec.notes,
        updatedAt: rec.updatedAt,
      });
    }

    // Apply Filters to Leaderboard
    const availableDepartments = Array.from(new Set(allRows.map((r) => r.department))).sort((a, b) =>
      a.localeCompare(b),
    );
    const availableRegions = Array.from(new Set(allRows.map((r) => r.region))).sort((a, b) =>
      a.localeCompare(b),
    );

    const qLower = filters.q.trim().toLowerCase();
    const filteredRows = allRows.filter((row) => {
      if (filters.department !== "ALL" && row.department !== filters.department) return false;
      if (filters.region !== "ALL" && row.region !== filters.region) return false;
      if (filters.tier !== "ALL" && row.tier !== filters.tier) return false;
      if (qLower) {
        const hit =
          row.name.toLowerCase().includes(qLower) ||
          row.role.toLowerCase().includes(qLower) ||
          row.department.toLowerCase().includes(qLower) ||
          row.region.toLowerCase().includes(qLower) ||
          row.employeeCode.toLowerCase().includes(qLower);
        if (!hit) return false;
      }
      return true;
    });

    return {
      generatedAtIso: new Date(nowMs).toISOString(),
      timezone: "Asia/Kolkata",
      window: {
        label: win.label,
        startIso: new Date(win.startMs).toISOString(),
        endIso: new Date(win.endMs).toISOString(),
      },
      filters,
      availableDepartments,
      availableRegions,
      dataFlags: {
        hasHrEmployees: employees.length > 0,
        hasMonthlyQuota,
        hasCrmDeals: dealsInWindow.length > 0,
        hasTicketRatings: ratedTickets.length > 0,
        hasEnpsSurvey: false,
      },
      kpis: {
        revenuePerFtePaise,
        totalArrPaise,
        activeFteCount,
        teamQuotaAttainmentPct,
        repsAtTargetCount,
        salesRepsTotal,
        avgCsmRetentionPct,
        managedSchoolsTotal,
        supportSlaPct,
        avgResolutionHours,
        onboardingCompletionPct,
        totalSchoolsCount: schools.length,
        employeeEnps: null,
      },
      efficiencyStrip: {
        totalHeadcount: allRows.length,
        onLeaveCount,
        mfaAdoptedAdmins: admins.filter((a) => a.twoFactorEnabled).length,
        totalAdmins: admins.length,
        avgDealCycleDays,
        ticketsInWindow: ticketsInWindow.length,
        ticketsResolvedInWindow: resolvedTickets.length,
        avgTicketRating,
      },
      monthlySeries,
      departments,
      topPerformers,
      coachingQueue,
      employees: {
        totalInScope: allRows.length,
        matchingCount: filteredRows.length,
        rows: filteredRows,
      },
    };
  },
};
