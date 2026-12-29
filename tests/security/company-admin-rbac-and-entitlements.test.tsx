// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { NextRequest } from "next/server";
import {
  DEFAULT_EXTENDED_COMMS_QUOTAS,
  FEATURE_MODULE_KEYS,
  resolveEffectiveRoleCapability,
  resolveEffectiveTenantEntitlements,
} from "@/modules/platform/feature-engine";
import {
  canAccessPlatformTab,
  canPlatformRole,
} from "@/modules/platform/rbac-matrix";
import { PlatformTabErrorBoundary } from "@/modules/platform/components/platform-tab-error-boundary";
import * as requireAdminMod from "@/server/platform/require-platform-admin";
import { platformService } from "@/server/platform/platform-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { db } from "@/server/database/client";
import { POST as PROVISION_SCHOOL } from "@/app/api/platform/schools/route";
import { DELETE as DELETE_SCHOOL } from "@/app/api/platform/schools/[schoolId]/route";
import { PATCH as UPDATE_INVOICE } from "@/app/api/platform/billing/route";
import { POST as PREVIEW_FEATURE_ENGINE } from "@/app/api/platform/feature-engine/preview/route";

describe("Company Admin Panel: RBAC Matrix, Role-Based Entitlements, O(1) Cache & Crash Isolation", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("enforces strict internal Company Admin RBAC matrix on both UI helper and API routes", async () => {
    expect(canPlatformRole("SUPPORT_AGENT", "SCHOOL_DELETE")).toBe(false);
    expect(canPlatformRole("SUPPORT_AGENT", "BILLING_MUTATE")).toBe(false);
    expect(canPlatformRole("OPERATIONS", "SCHOOL_PROVISION")).toBe(true);
    expect(canPlatformRole("OPERATIONS", "SCHOOL_DELETE")).toBe(false);
    expect(canPlatformRole("BILLING_MANAGER", "BILLING_MUTATE")).toBe(true);
    expect(canPlatformRole("BILLING_MANAGER", "SCHOOL_PROVISION")).toBe(false);
    expect(canPlatformRole("SUPER_ADMIN", "SCHOOL_DELETE")).toBe(true);

    expect(canAccessPlatformTab("SUPPORT_AGENT", "admins")).toBe(false);
    expect(canAccessPlatformTab("SUPPORT_AGENT", "audit")).toBe(false);
    expect(canAccessPlatformTab("SUPPORT_AGENT", "support")).toBe(true);
    expect(canAccessPlatformTab("BILLING_MANAGER", "payroll")).toBe(true);
    expect(canAccessPlatformTab("SUPER_ADMIN", "admins")).toBe(true);

    // Ensure routes actually pass allowedRoles to requirePlatformSuperAdmin
    const spy = vi.spyOn(requireAdminMod, "requirePlatformSuperAdmin").mockResolvedValue({
      authorized: false,
      response: new Response(JSON.stringify({ error: { code: "FORBIDDEN" } }), {
        status: 403,
      }) as never,
    });

    const resProv = await PROVISION_SCHOOL(
      new NextRequest("http://localhost:3000/api/platform/schools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(resProv.status).toBe(403);
    expect(spy.mock.calls[0]?.[2]?.allowedRoles).toEqual(["SUPER_ADMIN", "OPERATIONS"]);

    const resDel = await DELETE_SCHOOL(
      new NextRequest("http://localhost:3000/api/platform/schools/s-1", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ schoolId: "s-1" }) },
    );
    expect(resDel.status).toBe(403);
    expect(spy.mock.calls[1]?.[2]?.allowedRoles).toEqual(["SUPER_ADMIN"]);

    const resInv = await UPDATE_INVOICE(
      new NextRequest("http://localhost:3000/api/platform/billing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(resInv.status).toBe(403);
    expect(spy.mock.calls[2]?.[2]?.allowedRoles).toEqual(["SUPER_ADMIN", "BILLING_MANAGER"]);
  });

  it("resolves unified 34-module catalog, role-based capabilities, overrides, and kill switches", () => {
    expect(FEATURE_MODULE_KEYS.length).toBeGreaterThanOrEqual(34);
    expect(DEFAULT_EXTENDED_COMMS_QUOTAS.PROFESSIONAL.maxChatAttachmentMb).toBe(100);

    const essential = resolveEffectiveTenantEntitlements({ planTier: "ESSENTIAL" });
    expect(essential.modules.commsP2pCalls).toBe(true);
    expect(essential.modules.commsVoiceNotes).toBe(true);
    expect(essential.modules.commsGroupCalls).toBe(false);
    expect(essential.modules.commsWhatsapp).toBe(false);
    expect(essential.modules.customDomain).toBe(false);

    const teacherCap = resolveEffectiveRoleCapability({
      entitlements: essential,
      role: "TEACHER",
      moduleKey: "communications",
    });
    expect(teacherCap.canCall).toBe(true);
    expect(teacherCap.canVoiceNote).toBe(true);
    expect(teacherCap.canUploadFiles).toBe(true);

    // Per-school role override disables parent voice notes cleanly
    const parentOverride = resolveEffectiveRoleCapability({
      entitlements: essential,
      role: "PARENT",
      moduleKey: "communications",
      roleOverride: { canVoiceNote: false, canCall: false },
    });
    expect(parentOverride.canVoiceNote).toBe(false);
    expect(parentOverride.canCall).toBe(false);
    expect(parentOverride.canRead).toBe(true);

    // Global kill switch immediately blocks capability even on Enterprise
    const enterprise = resolveEffectiveTenantEntitlements({ planTier: "ENTERPRISE" });
    const killed = resolveEffectiveRoleCapability({
      entitlements: enterprise,
      role: "ADMIN",
      moduleKey: "commsGroupCalls",
      killSwitchKeys: new Set(["commsGroupCalls"]),
    });
    expect(killed.canRead).toBe(false);
    expect(killed.canCall).toBe(false);
  });

  it("invalidates plan entitlements in O(1) without scanning db.school.findMany()", async () => {
    const findManySpy = vi.spyOn(db.school, "findMany");
    await entitlementService.invalidateEntitlementsForPlan({
      code: "professional",
      basePlanTier: "PROFESSIONAL",
    });
    expect(findManySpy).not.toHaveBeenCalled();
  });

  it("returns impact preview with grandfather recommendation before disabling plan modules", async () => {
    vi.spyOn(requireAdminMod, "requirePlatformSuperAdmin").mockResolvedValue({
      authorized: true,
      session: {
        user: {
          id: "adm-1",
          name: "Super Admin",
          email: "admin@scholonix.example",
          role: "PLATFORM_SUPER_ADMIN",
          platformRole: "SUPER_ADMIN",
          source: "platform_admins",
        },
      },
    });
    vi.spyOn(platformService, "listSchools").mockResolvedValue([
      {
        school: {
          id: "s-1",
          name: "Alpha School",
          plan: "PROFESSIONAL",
          planCode: "professional",
          status: "ACTIVE",
        },
        counts: { studentCount: 420 },
      },
      {
        school: {
          id: "s-2",
          name: "Beta School",
          plan: "ESSENTIAL",
          planCode: "essential",
          status: "ACTIVE",
        },
        counts: { studentCount: 150 },
      },
    ] as never);

    const res = await PREVIEW_FEATURE_ENGINE(
      new NextRequest("http://localhost:3000/api/platform/feature-engine/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planCode: "professional",
          basePlanTier: "PROFESSIONAL",
          disablingModules: ["commsGroupCalls"],
        }),
      }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      preview: {
        activeMatchingSchools: number;
        affectedStudents: number;
        recommendGrandfather: boolean;
        recommendedApplyMode: string;
      };
    };
    expect(json.preview.activeMatchingSchools).toBe(1);
    expect(json.preview.affectedStudents).toBe(420);
    expect(json.preview.recommendGrandfather).toBe(true);
    expect(json.preview.recommendedApplyMode).toBe("NEW_AND_RENEWALS");
  });

  it("isolates individual tab crashes inside PlatformTabErrorBoundary", () => {
    const consoleErr = vi.spyOn(console, "error").mockImplementation(() => {});
    const BrokenTab = () => {
      throw new Error("Simulated widget failure");
    };
    render(
      <PlatformTabErrorBoundary resetKey="billing">
        <BrokenTab />
      </PlatformTabErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("This module encountered a temporary error");
    expect(screen.getByRole("button", { name: /Retry Module/i })).toBeInTheDocument();
    consoleErr.mockRestore();
  });
});
