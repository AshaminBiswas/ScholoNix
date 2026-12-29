import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import {
  DEFAULT_PLAN_ROLE_MATRIX,
  FEATURE_MODULE_KEYS,
  normalizePlanCode,
  normalizePlanTier,
} from "@/modules/platform/feature-engine";
import { platformService } from "@/server/platform/platform-service";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";

export const dynamic = "force-dynamic";

const previewSchema = z.object({
  planCode: z.string().min(1).max(64).optional(),
  basePlanTier: z.enum(["ESSENTIAL", "PROFESSIONAL", "ENTERPRISE", "CUSTOM"]).optional(),
  disablingModules: z.array(z.string().min(1).max(64)).max(60).default([]),
});

/**
 * Read-only blast-radius preview before saving a plan or feature-flag change.
 * Lets Company Admin see how many active schools & students are affected and
 * recommends grandfathering when active tenants would lose enabled modules.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "feature-engine:preview", {
      allowedRoles: allowedRolesFor("FEATURE_ENGINE_PREVIEW"),
    });
    if (!auth.authorized) return auth.response;

    const parsed = previewSchema.parse(await req.json());
    const targetCode = parsed.planCode ? normalizePlanCode(parsed.planCode) : "";
    const targetTier = parsed.basePlanTier ? normalizePlanTier(parsed.basePlanTier) : "";

    const schools = await platformService.listSchools({});
    const matching = schools.filter((entry) => {
      const sCode = normalizePlanCode(entry.school.planCode || entry.school.plan);
      const sTier = normalizePlanTier(entry.school.plan);
      if (targetCode && sCode === targetCode) return true;
      if (!targetCode && targetTier && sTier === targetTier) return true;
      return false;
    });

    const activeMatching = matching.filter(
      (entry) => String(entry.school.status || "").toUpperCase() === "ACTIVE",
    );
    const affectedStudents = activeMatching.reduce(
      (sum, entry) => sum + Number(entry.counts?.studentCount ?? 0),
      0,
    );
    const validDisabling = parsed.disablingModules.filter((m) =>
      (FEATURE_MODULE_KEYS as readonly string[]).includes(m),
    );
    const recommendGrandfather = activeMatching.length > 0 && validDisabling.length > 0;

    return NextResponse.json({
      success: true,
      preview: {
        targetPlanCode: targetCode || null,
        targetPlanTier: targetTier || null,
        totalMatchingSchools: matching.length,
        activeMatchingSchools: activeMatching.length,
        affectedStudents,
        disablingModules: validDisabling,
        recommendGrandfather,
        recommendedApplyMode: recommendGrandfather ? "NEW_AND_RENEWALS" : "IMMEDIATE",
        sampleSchools: activeMatching.slice(0, 10).map((entry) => ({
          id: entry.school.id,
          name: entry.school.name,
          status: entry.school.status,
        })),
        defaultRoleMatrix: DEFAULT_PLAN_ROLE_MATRIX,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
