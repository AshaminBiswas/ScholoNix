import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import {
  websiteCmsPatchSchema,
  websiteCmsUpsertSchema,
  type CmsContentKind,
} from "@/modules/platform/website-cms-types";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { websiteCmsService } from "@/server/platform/website-cms-service";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

function revalidateCmsRoutes() {
  try {
    revalidatePath("/faqs");
    revalidatePath("/faqs/[slug]", "page");
    revalidatePath("/help");
    revalidatePath("/help/[slug]", "page");
    revalidatePath("/blog");
    revalidatePath("/blog/[slug]", "page");
    revalidatePath("/guides");
    revalidatePath("/guides/[slug]", "page");
    revalidatePath("/sitemap.xml");
  } catch {
    // Safe no-op outside Next.js runtime (e.g., unit tests)
  }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "website-cms", {
      allowedRoles: allowedRolesFor("WEBSITE_CMS_VIEW"),
    });
    if (!auth.authorized) return auth.response;

    const cms = await websiteCmsService.getAdminStore();
    return NextResponse.json({
      success: true,
      cms,
      counts: {
        faqs: cms.faqs.length,
        helpArticles: cms.helpArticles.length,
        blogPosts: cms.blogPosts.length,
        guides: cms.guides.length,
        drafts:
          cms.faqs.filter((i) => !i.isPublished).length +
          cms.helpArticles.filter((i) => !i.isPublished).length +
          cms.blogPosts.filter((i) => !i.isPublished).length +
          cms.guides.filter((i) => !i.isPublished).length,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "website-cms:create", {
      allowedRoles: allowedRolesFor("WEBSITE_CMS_MANAGE"),
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = websiteCmsUpsertSchema.parse(body);
    const cms = await websiteCmsService.saveItem(parsed.kind, parsed.data);
    revalidateCmsRoutes();

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_WEBSITE_CMS_UPDATED",
      entityType: "WebsiteCms",
      entityId: parsed.kind,
      details: { operation: "upsert", kind: parsed.kind, id: parsed.data.id ?? parsed.data.slug ?? "new" },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, cms }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "website-cms:update", {
      allowedRoles: allowedRolesFor("WEBSITE_CMS_MANAGE"),
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = websiteCmsPatchSchema.parse(body);

    let cms;
    let operation = "upsert";
    if ("action" in parsed && parsed.action === "toggle_publish") {
      cms = await websiteCmsService.togglePublish(parsed.kind, parsed.id, parsed.isPublished);
      operation = "toggle_publish";
    } else if ("action" in parsed && parsed.action === "reset_defaults") {
      cms = await websiteCmsService.resetDefaults();
      operation = "reset_defaults";
    } else if ("kind" in parsed) {
      cms = await websiteCmsService.saveItem(parsed.kind, parsed.data);
    } else {
      return NextResponse.json(
        { success: false, error: { message: "Invalid CMS update payload." } },
        { status: 400 },
      );
    }

    revalidateCmsRoutes();

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_WEBSITE_CMS_UPDATED",
      entityType: "WebsiteCms",
      entityId: "default",
      details: { operation },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, cms });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "website-cms:delete", {
      allowedRoles: allowedRolesFor("WEBSITE_CMS_MANAGE"),
    });
    if (!auth.authorized) return auth.response;

    const url = new URL(req.url);
    const kind = url.searchParams.get("kind")?.trim() as CmsContentKind;
    const id = url.searchParams.get("id")?.trim() || "";
    if (!id || !["faqs", "help", "blog", "guides"].includes(kind)) {
      return NextResponse.json(
        { success: false, error: { message: "Provide valid kind (faqs|help|blog|guides) and id." } },
        { status: 400 },
      );
    }

    const cms = await websiteCmsService.deleteItem(kind, id);
    revalidateCmsRoutes();

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_WEBSITE_CMS_UPDATED",
      entityType: "WebsiteCms",
      entityId: kind,
      details: { operation: "delete", kind, id },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, cms });
  } catch (error) {
    return toErrorResponse(error);
  }
}
