import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import {
  createPlatformCampaignSchema,
  updatePlatformCampaignSchema,
} from "@/modules/platform/schemas";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

function revalidateWebsiteRoutes() {
  try {
    revalidatePath("/");
    revalidatePath("/pricing");
    revalidatePath("/register");
  } catch {
    // Revalidate is a no-op in unit tests
  }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "campaigns");
    if (!auth.authorized) return auth.response;

    const campaigns = await platformPlansService.listCampaigns();
    return NextResponse.json({ success: true, campaigns });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "campaigns:create", {
      allowedRoles: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = createPlatformCampaignSchema.parse(body);
    const campaign = await platformPlansService.createCampaign(parsed);
    revalidateWebsiteRoutes();

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_CAMPAIGN_CREATED",
      entityType: "PlatformCampaign",
      entityId: campaign.id,
      details: {
        name: campaign.name,
        slug: campaign.slug,
        promoCode: campaign.promoCode,
        applicablePlanCodes: campaign.applicablePlanCodes,
      },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, campaign }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "campaigns:update", {
      allowedRoles: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = updatePlatformCampaignSchema.parse(body);
    const campaign = await platformPlansService.updateCampaign(parsed);
    revalidateWebsiteRoutes();

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_CAMPAIGN_UPDATED",
      entityType: "PlatformCampaign",
      entityId: campaign.id,
      details: { name: campaign.name, isActive: campaign.isActive },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, campaign });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "campaigns:delete", {
      allowedRoles: ["SUPER_ADMIN"],
    });
    if (!auth.authorized) return auth.response;

    const url = new URL(req.url);
    const id = url.searchParams.get("id")?.trim() || "";
    if (!id) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION_ERROR", message: "Missing campaign id." } },
        { status: 400 },
      );
    }

    await platformPlansService.deleteCampaign(id);
    revalidateWebsiteRoutes();

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_CAMPAIGN_DELETED",
      entityType: "PlatformCampaign",
      entityId: id,
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
