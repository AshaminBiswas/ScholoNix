import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as tasksGet, POST as tasksPost } from "@/app/api/platform/tasks/route";
import { PATCH as taskPatch } from "@/app/api/platform/tasks/[taskId]/route";
import { POST as projectPost } from "@/app/api/platform/projects/route";
import { resetPlatformTasksMemoryForTests } from "@/server/platform/platform-tasks-service";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import type { TasksWorkspaceSnapshot } from "@/modules/platform/tasks-types";

function makeSession(role: "SUPER_ADMIN" | "OPERATIONS" | "SUPPORT_AGENT") {
  const now = new Date();
  return {
    id: `sess-tsk-${role}`,
    mfaVerified: true,
    admin: {
      id: `pa-${role.toLowerCase()}`,
      name: `Test ${role}`,
      email: `${role.toLowerCase()}@scholonix.example`,
      phone: "+919000000001",
      role,
      status: "ACTIVE" as const,
      department: "Operations",
      lastLoginAt: now.toISOString(),
      createdByAdminId: null,
      mustChangePassword: false,
      passwordChangedAt: now.toISOString(),
      emailVerifiedAt: now.toISOString(),
      phoneVerifiedAt: now.toISOString(),
      twoFactorEnabled: true,
      createdAt: now.toISOString(),
    },
  };
}

describe("Tasks & Projects APIs and Strict Workflow State Machine", () => {
  beforeEach(() => {
    resetPlatformTasksMemoryForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enforces 401 auth and 403 RBAC on project creation and approval decisions", async () => {
    expect((await tasksGet(new NextRequest("http://localhost/api/platform/tasks"))).status).toBe(401);

    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (
        await projectPost(
          new NextRequest("http://localhost/api/platform/projects", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ name: "Support Project" }),
          }),
        )
      ).status,
    ).toBe(403);
  });

  it("executes full approval workflow diagram + direct-complete path + rejects illegal transitions", async () => {
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValue(
      makeSession("SUPER_ADMIN") as never,
    );

    // 1. Create Project
    const pRes = await projectPost(
      new NextRequest("http://localhost/api/platform/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Onboarding Sprint",
          department: "Customer Success",
        }),
      }),
    );
    expect(pRes.status).toBe(201);
    const project = ((await pRes.json()) as { data: { id: string } }).data;

    // 2. Create Task with approvalRequired = true
    const tRes = await tasksPost(
      new NextRequest("http://localhost/api/platform/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Prepare onboarding checklist",
          projectId: project.id,
          assigneeId: "pa-super_admin",
          assigneeName: "Test SUPER_ADMIN",
          department: "Customer Success",
          priority: "HIGH",
          approvalRequired: true,
          dueDate: "2026-12-31",
          estimatedHours: 6,
        }),
      }),
    );
    expect(tRes.status).toBe(201);
    const taskId = ((await tRes.json()) as { data: { id: string } }).data.id;

    // Illegal jump TO_DO -> SUBMIT_WORK rejected (400)
    expect(
      (
        await taskPatch(
          new NextRequest(`http://localhost/api/platform/tasks/${taskId}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "SUBMIT_WORK" }),
          }),
          { params: Promise.resolve({ taskId }) },
        )
      ).status,
    ).toBe(400);

    // TO_DO -> IN_PROGRESS
    const startRes = await taskPatch(
      new NextRequest(`http://localhost/api/platform/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "START_WORK" }),
      }),
      { params: Promise.resolve({ taskId }) },
    );
    expect(((await startRes.json()) as { data: { status: string } }).data.status).toBe("IN_PROGRESS");

    // IN_PROGRESS -> SUBMIT_WORK (approvalRequired=true => UNDER_REVIEW)
    const submitRes = await taskPatch(
      new NextRequest(`http://localhost/api/platform/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "SUBMIT_WORK" }),
      }),
      { params: Promise.resolve({ taskId }) },
    );
    expect(((await submitRes.json()) as { data: { status: string } }).data.status).toBe("UNDER_REVIEW");

    // SUPPORT_AGENT cannot APPROVE -> 403
    vi.spyOn(platformAdminAuthService, "getSessionFromRequest").mockResolvedValueOnce(
      makeSession("SUPPORT_AGENT") as never,
    );
    expect(
      (
        await taskPatch(
          new NextRequest(`http://localhost/api/platform/tasks/${taskId}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "APPROVE" }),
          }),
          { params: Promise.resolve({ taskId }) },
        )
      ).status,
    ).toBe(403);

    // UNDER_REVIEW -> REQUEST_CHANGES -> CHANGES_REQUESTED
    const reqChanges = await taskPatch(
      new NextRequest(`http://localhost/api/platform/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "REQUEST_CHANGES", reviewNote: "Add SLA sign-off" }),
      }),
      { params: Promise.resolve({ taskId }) },
    );
    expect(((await reqChanges.json()) as { data: { status: string } }).data.status).toBe("CHANGES_REQUESTED");

    // CHANGES_REQUESTED -> IN_PROGRESS -> UNDER_REVIEW -> APPROVE -> COMPLETED
    await taskPatch(
      new NextRequest(`http://localhost/api/platform/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "START_WORK" }),
      }),
      { params: Promise.resolve({ taskId }) },
    );
    await taskPatch(
      new NextRequest(`http://localhost/api/platform/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "SUBMIT_WORK" }),
      }),
      { params: Promise.resolve({ taskId }) },
    );
    const approved = await taskPatch(
      new NextRequest(`http://localhost/api/platform/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "APPROVE" }),
      }),
      { params: Promise.resolve({ taskId }) },
    );
    expect(((await approved.json()) as { data: { status: string } }).data.status).toBe("COMPLETED");

    // Direct-complete task (approvalRequired = false)
    const directRes = await tasksPost(
      new NextRequest("http://localhost/api/platform/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Daily DB ping check",
          assigneeId: "pa-super_admin",
          assigneeName: "Test SUPER_ADMIN",
          department: "DevOps",
          priority: "LOW",
          approvalRequired: false,
          recurrence: "DAILY",
          dueDate: "2026-12-31",
          estimatedHours: 1,
        }),
      }),
    );
    const directId = ((await directRes.json()) as { data: { id: string } }).data.id;
    await taskPatch(
      new NextRequest(`http://localhost/api/platform/tasks/${directId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "START_WORK" }),
      }),
      { params: Promise.resolve({ taskId: directId }) },
    );
    const directSubmit = await taskPatch(
      new NextRequest(`http://localhost/api/platform/tasks/${directId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "SUBMIT_WORK" }),
      }),
      { params: Promise.resolve({ taskId: directId }) },
    );
    expect(((await directSubmit.json()) as { data: { status: string } }).data.status).toBe("COMPLETED");

    // Snapshot verification
    const snapRes = await tasksGet(new NextRequest("http://localhost/api/platform/tasks"));
    expect(snapRes.status).toBe(200);
    expect(snapRes.headers.get("cache-control")).toBe("no-store");
    const snap = ((await snapRes.json()) as { data: TasksWorkspaceSnapshot }).data;
    expect(snap.kpis.totalTasks).toBe(2);
    expect(snap.kpis.completedCount).toBe(2);
    expect(snap.kpis.recurringCount).toBe(1);
    expect(snap.projects[0]?.completedCount).toBe(1);
  });
});
