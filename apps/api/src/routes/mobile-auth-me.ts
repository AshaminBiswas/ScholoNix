import type { FastifyInstance } from "fastify";
import { toErrorResponse } from "@/lib/errors";
import { sessionService } from "@/server/auth/session-service";
import { resolveAuthorizedCampusRoles } from "@/server/auth/mobile-roles";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { sendWebResponse, toNextRequest } from "../lib/request-bridge";

export async function registerMobileAuthMeRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/mobile/auth/me", async (request, reply) => {
    try {
      const req = toNextRequest(request);
      const session = await sessionService.getSessionFromRequest(req);
      if (!session || !session.school) {
        return reply.code(401).send({
          error: { code: "UNAUTHORIZED", message: "Valid mobile session required." },
        });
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

      return reply.code(200).send({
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
      await sendWebResponse(reply, toErrorResponse(error));
    }
  });
}
