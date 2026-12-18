import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { sessionService } from "@/server/auth/session-service";
import { resolveAuthorizedCampusRoles } from "@/server/auth/mobile-roles";
import { entitlementService } from "@/server/authorization/entitlement-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await sessionService.getSessionFromRequest(req);
    if (!session || !session.school) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Valid mobile session required." } },
        { status: 401 },
      );
    }

    const [authorizedRoles, entitlements, lifecycle] = await Promise.all([
      resolveAuthorizedCampusRoles({
        userId: session.user.id,
        schoolId: session.school.id,
        primaryRole: session.user.role,
      }),
      entitlementService.getEffectiveEntitlementsForSchool(session.school),
      Promise.resolve(entitlementService.getSubscriptionLifecycle(session.school)),
    ]);

    return NextResponse.json({
      success: true,
      user: {
        id: session.user.id,
        loginId: session.user.loginId ?? null,
        name: session.user.name,
        email: session.user.email,
        phone: session.user.phone,
        emailVerified: Boolean(session.user.emailVerified),
        phoneVerified: Boolean(session.user.phoneVerified),
        role: session.user.role,
        authorizedRoles,
        activeRole: authorizedRoles[0] ?? session.user.role,
        schoolId: session.school.id,
        mustChangePassword: Boolean(session.user.mustChangePassword),
        passwordStatus: session.user.passwordStatus || "UPDATED",
      },
      school: {
        id: session.school.id,
        name: session.school.name,
        slug: session.school.slug,
        country: session.school.country,
        logoUrl: session.school.logoUrl ?? null,
      },
      entitlements,
      lifecycle,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
