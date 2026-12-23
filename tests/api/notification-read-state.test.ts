import { randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { communicationService } from "@/server/school/communication-service";
import { communicationStore } from "@/server/school/communication-store";
import { portalCoreStore } from "@/server/school/portal-core-store";
import { portalService } from "@/server/school/portal-service";

describe("Fee & Portal Notification Read-State Persistence", () => {
  it("marks fee payment and reminder notifications read per user across both communicationStore and portalCoreStore", async () => {
    const schoolId = `school-${randomUUID()}`;
    const parentUserA = `parent-a-${randomBytes(3).toString("hex")}`;
    const parentUserB = `parent-b-${randomBytes(3).toString("hex")}`;
    const nowIso = new Date().toISOString();

    const feeReceiptId = randomUUID();
    const feeReminderId = randomUUID();

    // Seed fee payment notifications into communicationStore.inAppNotifications
    // (same store used by fees-service.ts for FEE_RECEIPT / FEE_REMINDER)
    await communicationStore.saveState(schoolId, (comms) => ({
      ...comms,
      inAppNotifications: [
        {
          id: feeReceiptId,
          noticeId: null,
          title: "Fee Payment Verified · REC-2026-001",
          message: "Payment of ₹4,500 has been verified.",
          category: "FEE_RECEIPT",
          targetScope: "CLASSES",
          targetClasses: ["Class V"],
          targetSections: ["A"],
          audienceRoles: ["PARENT", "STUDENT"],
          createdAt: nowIso,
          readByUserIds: [],
        },
        {
          id: feeReminderId,
          noticeId: null,
          title: "Fee Installment Reminder",
          message: "Tuition fee due next week.",
          category: "FEE_REMINDER",
          targetScope: "CLASSES",
          targetClasses: ["Class V"],
          targetSections: ["A"],
          audienceRoles: ["PARENT", "STUDENT"],
          createdAt: nowIso,
          readByUserIds: [],
        },
      ],
    }));

    // Seed a core portal notification (helpdesk) into portalCoreStore
    const ticket = await portalCoreStore.createHelpdeskRequest({
      schoolId,
      requesterUserId: parentUserA,
      requesterRole: "PARENT",
      requesterName: "Parent A",
      studentId: null,
      studentName: null,
      category: "FEES",
      subject: "Receipt copy needed",
      message: "Please share my payment receipt.",
    });
    expect(ticket.id).toBeTruthy();

    const viewerClasses = [{ className: "Class V", sectionName: "A" }];

    // Verify Parent A initially sees both fee notifications as unread
    const beforeA = await communicationService.getPublishedNoticesForPortalViewer({
      schoolId,
      userId: parentUserA,
      viewerRole: "PARENT",
      viewerClasses,
    });
    expect(beforeA.inAppNotifications.find((n) => n.id === feeReceiptId)?.isRead).toBe(false);
    expect(beforeA.inAppNotifications.find((n) => n.id === feeReminderId)?.isRead).toBe(false);

    // Mark ONLY the fee receipt notification read via portalService.markNotificationsRead
    await portalService.markNotificationsRead(
      {
        schoolId,
        schoolSlug: "test-school",
        schoolName: "Test School",
        userId: parentUserA,
        userName: "Parent A",
        role: "PARENT",
        email: null,
        phone: null,
      },
      feeReceiptId,
    );

    // Refetch Parent A -> feeReceiptId MUST now be read, feeReminderId still unread
    const afterSingleA = await communicationService.getPublishedNoticesForPortalViewer({
      schoolId,
      userId: parentUserA,
      viewerRole: "PARENT",
      viewerClasses,
    });
    expect(afterSingleA.inAppNotifications.find((n) => n.id === feeReceiptId)?.isRead).toBe(true);
    expect(afterSingleA.inAppNotifications.find((n) => n.id === feeReminderId)?.isRead).toBe(false);

    // Per-user isolation: Parent B still sees feeReceiptId as unread
    const afterSingleB = await communicationService.getPublishedNoticesForPortalViewer({
      schoolId,
      userId: parentUserB,
      viewerRole: "PARENT",
      viewerClasses,
    });
    expect(afterSingleB.inAppNotifications.find((n) => n.id === feeReceiptId)?.isRead).toBe(false);

    // Mark ALL read for Parent A -> both fee notifications AND core portal notification become read
    await portalService.markNotificationsRead(
      {
        schoolId,
        schoolSlug: "test-school",
        schoolName: "Test School",
        userId: parentUserA,
        userName: "Parent A",
        role: "PARENT",
        email: null,
        phone: null,
      },
      "ALL",
    );

    const afterAllA = await communicationService.getPublishedNoticesForPortalViewer({
      schoolId,
      userId: parentUserA,
      viewerRole: "PARENT",
      viewerClasses,
    });
    expect(afterAllA.inAppNotifications.every((n) => n.isRead)).toBe(true);

    const coreFeedA = await portalCoreStore.getFeedForUser({
      schoolId,
      userId: parentUserA,
      isLeadership: false,
    });
    expect(coreFeedA.notifications.every((n) => n.isRead)).toBe(true);

    // Parent B still unaffected
    const afterAllB = await communicationService.getPublishedNoticesForPortalViewer({
      schoolId,
      userId: parentUserB,
      viewerRole: "PARENT",
      viewerClasses,
    });
    expect(afterAllB.inAppNotifications.every((n) => !n.isRead)).toBe(true);
  });
});
