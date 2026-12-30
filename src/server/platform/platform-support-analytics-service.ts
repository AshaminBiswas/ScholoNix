import "server-only";
import { platformService } from "./platform-service";
import type {
  PlatformTicketPriorityValue,
  PlatformTicketSourceValue,
} from "@/modules/platform/types";
import type {
  SupportAnalyticsFilters,
  SupportAnalyticsSnapshot,
  SupportChannelRow,
  SupportModuleHotspot,
  SupportMonthlyPoint,
  SupportRange,
  SupportTicketRow,
} from "@/modules/platform/support-analytics-types";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: SupportRange, nowMs = Date.now()) {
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

const SLA_HOURS_BY_PRIORITY: Record<PlatformTicketPriorityValue, number> = {
  URGENT: 4,
  HIGH: 12,
  MEDIUM: 24,
  LOW: 48,
};

const SOURCE_LABELS: Record<PlatformTicketSourceValue, string> = {
  PORTAL_SUPPORT: "In-App Portal",
  CONTACT_FORM: "Website Contact",
  FEEDBACK_FORM: "Feedback Form",
};

function isResolvedStatus(status: string): boolean {
  return status === "RESOLVED" || status === "CLOSED";
}

export const platformSupportAnalyticsService = {
  async getSupportSnapshot(
    filters: SupportAnalyticsFilters,
  ): Promise<SupportAnalyticsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);
    const inWindowIso = (iso: string) => {
      const t = Date.parse(iso);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    };

    const [rawTickets, schools] = await Promise.all([
      platformService.listSupportTickets().catch(() => []),
      platformService.listSchools().catch(() => []),
    ]);

    const activeSchoolsCount = schools.filter((s) => s.school.status === "ACTIVE").length;

    const windowedTickets = rawTickets.filter((t) => inWindowIso(t.createdAt));

    const enriched: SupportTicketRow[] = windowedTickets.map((t) => {
      const createdMs = Date.parse(t.createdAt);
      const resolvedMs = t.resolvedAt ? Date.parse(t.resolvedAt) : NaN;
      const targetHours = SLA_HOURS_BY_PRIORITY[t.priority] ?? 24;
      const endMs = isResolvedStatus(t.status) && Number.isFinite(resolvedMs) ? resolvedMs : nowMs;
      const ageHours = Number.isFinite(createdMs) ? Math.max(0, round1((endMs - createdMs) / HOUR_MS)) : 0;
      const isResolved = isResolvedStatus(t.status);
      const isSlaBreached = ageHours > targetHours;
      const isSlaRisk = !isResolved && ageHours >= targetHours * 0.75;
      const slaRemainingMinutes = !isResolved
        ? Math.round((targetHours - ageHours) * 60)
        : null;

      return {
        id: t.id,
        referenceCode: t.referenceCode,
        schoolId: t.schoolId,
        schoolName: t.schoolName || t.senderName || "External Enquiry",
        subject: t.subject,
        message: t.message,
        module: t.module?.trim() || t.category?.trim() || "General",
        category: t.category,
        priority: t.priority,
        source: t.source,
        channelLabel: SOURCE_LABELS[t.source] ?? t.source,
        status: t.status,
        rating: typeof t.rating === "number" ? t.rating : null,
        sentiment: t.sentiment,
        slaTargetHours: targetHours,
        ageHours,
        isSlaRisk,
        isSlaBreached,
        slaRemainingMinutes,
        resolutionNotes: t.resolutionNotes,
        resolvedAt: t.resolvedAt,
        createdAt: t.createdAt,
      };
    });

    // Apply primary scope filters (module, priority, source) for KPI + chart rollups
    const scoped = enriched.filter((t) => {
      if (filters.module !== "ALL" && t.module !== filters.module) return false;
      if (filters.priority !== "ALL" && t.priority !== filters.priority) return false;
      if (filters.source !== "ALL" && t.source !== filters.source) return false;
      return true;
    });

    const resolvedRows = scoped.filter((t) => isResolvedStatus(t.status));
    const resolvedWithTs = resolvedRows.filter((t) => Boolean(t.resolvedAt));
    const openBacklogCount = scoped.filter((t) => !isResolvedStatus(t.status)).length;
    const activeUrgentHighCount = scoped.filter(
      (t) => !isResolvedStatus(t.status) && (t.priority === "URGENT" || t.priority === "HIGH"),
    ).length;

    const slaMetCount = resolvedWithTs.filter((t) => t.ageHours <= t.slaTargetHours).length;
    const slaCompliancePct =
      resolvedWithTs.length > 0 ? round1((slaMetCount / resolvedWithTs.length) * 100) : null;
    const avgResolutionHours =
      resolvedWithTs.length > 0
        ? round1(resolvedWithTs.reduce((s, t) => s + t.ageHours, 0) / resolvedWithTs.length)
        : null;

    const ratedRows = scoped.filter((t) => t.rating !== null && t.rating > 0);
    const positiveRatings = ratedRows.filter((t) => (t.rating ?? 0) >= 4).length;
    const csatPct =
      ratedRows.length > 0 ? round1((positiveRatings / ratedRows.length) * 100) : null;
    const avgRating =
      ratedRows.length > 0
        ? round1(ratedRows.reduce((s, t) => s + (t.rating ?? 0), 0) / ratedRows.length)
        : null;

    // Module hotspots (computed across date+priority+source so users can click any module)
    const moduleSource = enriched.filter((t) => {
      if (filters.priority !== "ALL" && t.priority !== filters.priority) return false;
      if (filters.source !== "ALL" && t.source !== filters.source) return false;
      return true;
    });
    const modMap = new Map<string, { count: number; openCount: number }>();
    for (const t of moduleSource) {
      const cur = modMap.get(t.module) ?? { count: 0, openCount: 0 };
      cur.count += 1;
      if (!isResolvedStatus(t.status)) cur.openCount += 1;
      modMap.set(t.module, cur);
    }
    const modules: SupportModuleHotspot[] = Array.from(modMap.entries())
      .map(([mod, v]) => ({
        module: mod,
        count: v.count,
        openCount: v.openCount,
        sharePct: moduleSource.length > 0 ? round1((v.count / moduleSource.length) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    // Channel breakdown
    const channelKeys: PlatformTicketSourceValue[] = [
      "PORTAL_SUPPORT",
      "CONTACT_FORM",
      "FEEDBACK_FORM",
    ];
    const channels: SupportChannelRow[] = channelKeys.map((src) => {
      const rows = scoped.filter((t) => t.source === src);
      const res = rows.filter((t) => isResolvedStatus(t.status) && Boolean(t.resolvedAt));
      const rat = rows.filter((t) => t.rating !== null && t.rating > 0);
      return {
        source: src,
        label: SOURCE_LABELS[src],
        count: rows.length,
        sharePct: scoped.length > 0 ? round1((rows.length / scoped.length) * 100) : 0,
        avgResolutionHours:
          res.length > 0 ? round1(res.reduce((s, r) => s + r.ageHours, 0) / res.length) : null,
        csatPct:
          rat.length > 0
            ? round1((rat.filter((r) => (r.rating ?? 0) >= 4).length / rat.length) * 100)
            : null,
      };
    });

    // 6-Month Series (IST) across all raw tickets matching module/priority/source
    const istEnd = toIstParts(win.endMs - 1);
    const monthlySeries: SupportMonthlyPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(istEnd.year, istEnd.month - i, 1));
      const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
      const bStart = istMidnightUtcMs(dt.getUTCFullYear(), dt.getUTCMonth(), 1);
      const bEnd = Math.min(win.endMs, istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1));

      const bucketRaw = rawTickets.filter((t) => {
        const ms = Date.parse(t.createdAt);
        if (!Number.isFinite(ms) || ms < bStart || ms >= bEnd) return false;
        const mod = t.module?.trim() || t.category?.trim() || "General";
        if (filters.module !== "ALL" && mod !== filters.module) return false;
        if (filters.priority !== "ALL" && t.priority !== filters.priority) return false;
        if (filters.source !== "ALL" && t.source !== filters.source) return false;
        return true;
      });
      const bRes = bucketRaw.filter((t) => isResolvedStatus(t.status) && Boolean(t.resolvedAt));
      const bSlaMet = bRes.filter((t) => {
        const hrs = (Date.parse(t.resolvedAt!) - Date.parse(t.createdAt)) / HOUR_MS;
        return hrs <= (SLA_HOURS_BY_PRIORITY[t.priority] ?? 24);
      }).length;
      const bRated = bucketRaw.filter((t) => typeof t.rating === "number" && t.rating > 0);
      const bPos = bRated.filter((t) => (t.rating ?? 0) >= 4).length;

      monthlySeries.push({
        key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
        label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        totalTickets: bucketRaw.length,
        resolvedTickets: bRes.length,
        slaCompliancePct: bRes.length > 0 ? round1((bSlaMet / bRes.length) * 100) : null,
        csatPct: bRated.length > 0 ? round1((bPos / bRated.length) * 100) : null,
      });
    }

    // Active Escalations (unresolved URGENT / HIGH or SLA Risk)
    const escalations = scoped
      .filter((t) => !isResolvedStatus(t.status) && (t.isSlaRisk || t.priority === "URGENT" || t.priority === "HIGH"))
      .sort((a, b) => {
        const remA = a.slaRemainingMinutes ?? 999999;
        const remB = b.slaRemainingMinutes ?? 999999;
        return remA - remB;
      })
      .slice(0, 5);

    // Final Table filtering (status + search query)
    const qLower = filters.q.trim().toLowerCase();
    const filteredRows = scoped
      .filter((t) => {
        if (filters.status === "SLA_RISK") {
          if (!t.isSlaRisk) return false;
        } else if (filters.status !== "ALL" && t.status !== filters.status) {
          return false;
        }
        if (qLower) {
          const hit =
            t.referenceCode.toLowerCase().includes(qLower) ||
            t.schoolName.toLowerCase().includes(qLower) ||
            t.subject.toLowerCase().includes(qLower) ||
            t.module.toLowerCase().includes(qLower);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const availableModules = Array.from(new Set(enriched.map((t) => t.module))).sort((a, b) =>
      a.localeCompare(b),
    );

    return {
      generatedAtIso: new Date(nowMs).toISOString(),
      timezone: "Asia/Kolkata",
      window: {
        label: win.label,
        startIso: new Date(win.startMs).toISOString(),
        endIso: new Date(win.endMs).toISOString(),
      },
      filters,
      availableModules,
      dataFlags: {
        hasResolvedTimestamps: resolvedWithTs.length > 0,
        hasRatings: ratedRows.length > 0,
        hasFirstResponseTelemetry: false,
        hasBotDeflectionTelemetry: false,
      },
      kpis: {
        totalTickets: scoped.length,
        resolvedCount: resolvedRows.length,
        openBacklogCount,
        slaCompliancePct,
        firstResponseMinutes: null,
        avgResolutionHours,
        fcrRatePct: null,
        csatPct,
        avgRating,
        ratedCount: ratedRows.length,
      },
      opsStrip: {
        activeSchoolsCount,
        activeUrgentHighCount,
        botDeflectionPct: null,
        reopenRatePct: null,
        costPerTicketPaise: null,
      },
      monthlySeries,
      modules,
      channels,
      escalations,
      tickets: {
        totalInScope: scoped.length,
        matchingCount: filteredRows.length,
        rows: filteredRows,
      },
    };
  },
};
