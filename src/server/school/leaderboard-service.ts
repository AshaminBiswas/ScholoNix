import "server-only";
import { randomUUID } from "crypto";
import { authorize, hasPermission } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { academicsRepository } from "@/server/school/academics-repository";
import { studentRepository } from "@/server/school/student-repository";
import { parentRepository } from "@/server/school/parent-repository";
import { teacherRepository } from "@/server/school/teacher-repository";
import {
  ACHIEVEMENT_BADGE_CATALOG,
  computeRankedLeaderboard,
  resolveApprovedDisplayProfile,
  toDefaultSafeDisplayName,
} from "@/modules/leaderboard/leaderboard-utils";
import type {
  LeaderboardAchievementViewItem,
  LeaderboardSettingsRecord,
  LeaderboardWorkspaceSnapshot,
  StudentAchievementEntryRecord,
  StudentPublicRecognitionProfile,
} from "@/modules/leaderboard/types";
import type { LeaderboardActionInput } from "@/modules/leaderboard/schemas";
import { leaderboardStore } from "./leaderboard-store";

export interface LeaderboardActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  userPhone?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

function isSchoolAdminOrPrincipal(role: string): boolean {
  const upper = role.toUpperCase();
  return (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL"
  );
}

function isFacultyOrLeadership(role: string): boolean {
  const upper = role.toUpperCase();
  return (
    isSchoolAdminOrPrincipal(upper) ||
    upper === "TEACHER" ||
    upper === "STAFF"
  );
}

async function resolveViewerStudentOrClasses(actor: LeaderboardActorContext): Promise<{
  viewerStudentId: string | null;
  viewerClassName: string | null;
  teacherClassNames: string[];
}> {
  const upper = actor.role.toUpperCase();
  const actorEmail = (actor.userEmail ?? "").trim().toLowerCase();
  const actorPhone = (actor.userPhone ?? "").trim();

  if (upper === "STUDENT") {
    const snap = await studentRepository.getSnapshot(actor.schoolId).catch(() => null);
    const stu = snap?.students.find(
      (s) =>
        (actorEmail && s.email && s.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && s.phone && s.phone.trim() === actorPhone),
    );
    return {
      viewerStudentId: stu?.id ?? null,
      viewerClassName: stu?.currentGrade ?? null,
      teacherClassNames: [],
    };
  }

  if (upper === "PARENT" || upper === "GUARDIAN") {
    const [parentSnap, studentSnap] = await Promise.all([
      parentRepository.getSnapshot(actor.schoolId).catch(() => null),
      studentRepository.getSnapshot(actor.schoolId).catch(() => null),
    ]);
    const guardian = parentSnap?.guardians.find(
      (g) =>
        g.userId === actor.userId ||
        (actorEmail && g.email && g.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && g.phone && g.phone.trim() === actorPhone),
    );
    if (guardian && guardian.wards.length > 0) {
      return {
        viewerStudentId: guardian.wards[0]!.studentId,
        viewerClassName: guardian.wards[0]!.currentGrade,
        teacherClassNames: [],
      };
    }
    const matchedChild = (studentSnap?.students ?? []).find(
      (s) =>
        (actorEmail && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === actorEmail) ||
        (actorPhone && s.guardianPhone && s.guardianPhone.trim() === actorPhone),
    );
    return {
      viewerStudentId: matchedChild?.id ?? null,
      viewerClassName: matchedChild?.currentGrade ?? null,
      teacherClassNames: [],
    };
  }

  if (upper === "TEACHER") {
    const snap = await teacherRepository.getSnapshot(actor.schoolId).catch(() => null);
    const teacher = snap?.teachers.find(
      (t) =>
        t.userId === actor.userId ||
        (actorEmail && t.email && t.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && t.phone && t.phone.trim() === actorPhone),
    );
    return {
      viewerStudentId: null,
      viewerClassName: teacher?.allocations[0]?.className ?? null,
      teacherClassNames: Array.from(
        new Set((teacher?.allocations ?? []).map((a) => a.className).filter(Boolean)),
      ),
    };
  }

  return { viewerStudentId: null, viewerClassName: null, teacherClassNames: [] };
}

export const leaderboardService = {
  async getStudentPortalSummary(params: {
    schoolId: string;
    studentId: string | null;
    viewerRole: string;
  }): Promise<{
    enabled: boolean;
    periodLabel: string;
    schoolRank: number | null;
    classRank: number | null;
    totalPoints: number;
    displayName: string;
    badges: Array<{ code: string; title: string; awardDate: string }>;
  } | null> {
    if (!params.studentId) return null;
    const [state, studentSnap] = await Promise.all([
      leaderboardStore.getState(params.schoolId),
      studentRepository.getSnapshot(params.schoolId).catch(() => null),
    ]);

    const upperRole = params.viewerRole.toUpperCase();
    const isParent = upperRole === "PARENT" || upperRole === "GUARDIAN";
    const { settings } = state;

    if (!settings.enabled || settings.visibilityMode === "ADMIN_ONLY") {
      return null;
    }
    if (isParent && !settings.allowParentVisibility) {
      return null;
    }

    const activeStudents = (studentSnap?.students ?? []).filter(
      (s) => s.status !== "WITHDRAWN" && s.status !== "ALUMNI",
    );
    const targetStudent = activeStudents.find((s) => s.id === params.studentId);
    if (!targetStudent) return null;

    const schoolRanked = computeRankedLeaderboard({
      students: activeStudents,
      profilesByStudentId: state.profilesByStudentId,
      entries: state.entries,
      settings,
      viewerStudentId: params.studentId,
    });
    const classRanked = computeRankedLeaderboard({
      students: activeStudents,
      profilesByStudentId: state.profilesByStudentId,
      entries: state.entries,
      settings,
      classFilter: targetStudent.currentGrade,
      viewerStudentId: params.studentId,
    });

    const mySchool = schoolRanked.find((r) => r.studentId === params.studentId) ?? null;
    const myClass = classRanked.find((r) => r.studentId === params.studentId) ?? null;
    const profile = resolveApprovedDisplayProfile(
      targetStudent.studentName,
      state.profilesByStudentId[targetStudent.id],
    );

    return {
      enabled: true,
      periodLabel: settings.activePeriodLabel,
      schoolRank:
        settings.visibilityMode === "CLASS_ONLY" ? null : (mySchool?.rank ?? null),
      classRank: myClass?.rank ?? null,
      totalPoints: myClass?.totalPoints ?? mySchool?.totalPoints ?? 0,
      displayName: profile.displayName,
      badges: (myClass?.badges ?? []).map((b) => ({
        code: b.code,
        title: b.title,
        awardDate: b.awardDate,
      })),
    };
  },

  async getWorkspace(
    actor: LeaderboardActorContext,
    requestedClassName?: string | null,
  ): Promise<LeaderboardWorkspaceSnapshot> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "leaderboard:read",
    );

    const canAwardRecognition = hasPermission(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "leaderboard:write",
    );
    const canConfigureSettings = hasPermission(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "leaderboard:settings",
    );
    const canModerateProfiles = isFacultyOrLeadership(actor.role);

    const [state, studentSnap, acadSnap, viewerScope] = await Promise.all([
      leaderboardStore.getState(actor.schoolId),
      studentRepository.getSnapshot(actor.schoolId).catch(() => null),
      academicsRepository.getSnapshot(actor.schoolId).catch(() => null),
      resolveViewerStudentOrClasses(actor),
    ]);

    const activeStudents = (studentSnap?.students ?? []).filter(
      (s) => s.status !== "WITHDRAWN" && s.status !== "ALUMNI",
    );

    const availableClasses =
      acadSnap && acadSnap.classes.length > 0
        ? acadSnap.classes.map((c) => ({
            name: c.name,
            sections: c.sections.length > 0 ? c.sections.map((s) => s.name) : ["A", "B"],
          }))
        : Array.from(new Set(activeStudents.map((s) => s.currentGrade)))
            .sort()
            .map((name) => ({ name, sections: ["A", "B"] }));

    const { settings } = state;
    const upperRole = actor.role.toUpperCase();
    const isParentViewer = upperRole === "PARENT" || upperRole === "GUARDIAN";
    const isStudentOrParent = upperRole === "STUDENT" || isParentViewer;

    // Enforce configured school-wide visibility controls for Students / Parents
    const hiddenByPolicy =
      isStudentOrParent &&
      (!settings.enabled ||
        settings.visibilityMode === "ADMIN_ONLY" ||
        (isParentViewer && !settings.allowParentVisibility));

    if (hiddenByPolicy) {
      return {
        schoolId: actor.schoolId,
        schoolName: actor.schoolName,
        schoolSlug: actor.schoolSlug,
        canAwardRecognition: false,
        canConfigureSettings: false,
        canModerateProfiles: false,
        viewerUserId: actor.userId,
        viewerClassName: viewerScope.viewerClassName,
        isHiddenByPolicy: true,
        hiddenReason: !settings.enabled
          ? "Student leaderboard is currently paused by your school administrator."
          : isParentViewer && !settings.allowParentVisibility
            ? "Parent leaderboard visibility is disabled in school recognition settings."
            : "Student leaderboard is currently visible to faculty and administrators only.",
        settings,
        availableClasses: viewerScope.viewerClassName
          ? [{ name: viewerScope.viewerClassName, sections: ["A"] }]
          : [],
        schoolLeaderboard: [],
        classLeaderboard: [],
        selectedClassName: viewerScope.viewerClassName,
        myStanding: null,
        recentAchievements: [],
      };
    }

    const fullSchoolRanked = computeRankedLeaderboard({
      students: activeStudents,
      profilesByStudentId: state.profilesByStudentId,
      entries: state.entries,
      settings,
      viewerStudentId: viewerScope.viewerStudentId,
    });

    // Determine effective class leaderboard scope
    const defaultClass =
      viewerScope.viewerClassName ??
      availableClasses[0]?.name ??
      fullSchoolRanked[0]?.className ??
      null;
    const selectedClassName =
      isStudentOrParent && settings.visibilityMode === "CLASS_ONLY"
        ? viewerScope.viewerClassName
        : (requestedClassName?.trim() || defaultClass);

    const fullClassRanked = selectedClassName
      ? computeRankedLeaderboard({
          students: activeStudents,
          profilesByStudentId: state.profilesByStudentId,
          entries: state.entries,
          settings,
          classFilter: selectedClassName,
          viewerStudentId: viewerScope.viewerStudentId,
        })
      : [];

    const maxEntries =
      isStudentOrParent && settings.visibilityMode === "TOP_10_ONLY"
        ? Math.min(10, settings.maxDisplayCount)
        : settings.maxDisplayCount;

    const schoolLeaderboard =
      isStudentOrParent && settings.visibilityMode === "CLASS_ONLY"
        ? []
        : fullSchoolRanked.slice(0, maxEntries);
    const classLeaderboard = fullClassRanked.slice(0, maxEntries);

    const myStanding = viewerScope.viewerStudentId
      ? (() => {
          const stu = activeStudents.find((s) => s.id === viewerScope.viewerStudentId);
          if (!stu) return null;
          const mySchoolRow = fullSchoolRanked.find((r) => r.studentId === stu.id) ?? null;
          const myClassRow = fullClassRanked.find((r) => r.studentId === stu.id) ?? null;
          const profile = resolveApprovedDisplayProfile(
            stu.studentName,
            state.profilesByStudentId[stu.id],
          );
          return {
            studentId: stu.id,
            displayName: profile.displayName,
            schoolRank:
              settings.visibilityMode === "CLASS_ONLY" ? null : (mySchoolRow?.rank ?? null),
            classRank: myClassRow?.rank ?? null,
            totalPoints: myClassRow?.totalPoints ?? mySchoolRow?.totalPoints ?? 0,
            badges: (myClassRow?.badges ?? mySchoolRow?.badges ?? []).map((b) => ({
              code: b.code,
              title: b.title,
              awardDate: b.awardDate,
            })),
          };
        })()
      : null;

    const studentMap = new Map(activeStudents.map((s) => [s.id, s]));
    const visibleStudentIds = new Set(
      [...schoolLeaderboard, ...classLeaderboard].map((r) => r.studentId),
    );
    const recentAchievements: LeaderboardAchievementViewItem[] = state.entries
      .filter((entry) => {
        if (!canAwardRecognition && entry.status !== "ACTIVE") return false;
        if (isStudentOrParent && !visibleStudentIds.has(entry.studentId)) return false;
        return studentMap.has(entry.studentId);
      })
      .slice(0, 40)
      .map((entry) => {
        const stu = studentMap.get(entry.studentId)!;
        const resolved = resolveApprovedDisplayProfile(
          stu.studentName,
          state.profilesByStudentId[stu.id],
        );
        return {
          id: entry.id,
          studentId: entry.studentId,
          displayName: resolved.displayName,
          className: stu.currentGrade,
          sectionName: stu.currentSection || "A",
          title: entry.title,
          badgeCode: entry.badgeCode,
          badgeTitle: entry.badgeTitle,
          points: entry.points,
          reason: entry.reason,
          awardDate: entry.awardDate,
          awardedByUserId: entry.awardedByUserId,
          awardedByName: entry.awardedByName,
          status: entry.status,
        };
      });

    const rosterOptions = canModerateProfiles
      ? activeStudents
          .filter((stu) => {
            if (upperRole !== "TEACHER" || viewerScope.teacherClassNames.length === 0) {
              return true;
            }
            return viewerScope.teacherClassNames.some(
              (cls) => cls.trim().toLowerCase() === stu.currentGrade.trim().toLowerCase(),
            );
          })
          .map((stu) => {
            const prof = state.profilesByStudentId[stu.id];
            return {
              studentId: stu.id,
              studentName: stu.studentName,
              safeDisplayName: toDefaultSafeDisplayName(stu.studentName),
              className: stu.currentGrade,
              sectionName: stu.currentSection || "A",
              publishedDisplayName: prof?.publishedDisplayName ?? null,
              displayApproved: prof?.displayApproved ?? false,
              avatarPreset: prof?.avatarPreset ?? "STAR",
              avatarApproved: prof?.avatarApproved ?? false,
            };
          })
      : undefined;

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        schoolRows: schoolLeaderboard.length,
      },
      "Leaderboard workspace loaded",
    );

    return {
      schoolId: actor.schoolId,
      schoolName: actor.schoolName,
      schoolSlug: actor.schoolSlug,
      canAwardRecognition,
      canConfigureSettings,
      canModerateProfiles,
      viewerUserId: actor.userId,
      viewerClassName: viewerScope.viewerClassName,
      isHiddenByPolicy: false,
      hiddenReason: null,
      settings,
      availableClasses,
      schoolLeaderboard,
      classLeaderboard,
      selectedClassName,
      myStanding,
      recentAchievements,
      rosterOptions,
    };
  },

  async applyAction(
    actor: LeaderboardActorContext,
    input: LeaderboardActionInput,
  ): Promise<{
    entry?: StudentAchievementEntryRecord;
    profile?: StudentPublicRecognitionProfile;
    settings?: LeaderboardSettingsRecord;
    revokedId?: string;
  }> {
    if (input.action === "UPDATE_SETTINGS") {
      authorize(
        { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
        "leaderboard:settings",
      );
      if (input.periodEndDate && input.periodEndDate < input.periodStartDate) {
        throw new ValidationError("Period end date must be on or after start date.");
      }
      const nowIso = new Date().toISOString();
      const settings: LeaderboardSettingsRecord = {
        enabled: input.enabled,
        visibilityMode: input.visibilityMode,
        allowParentVisibility: input.allowParentVisibility,
        periodType: input.periodType,
        activePeriodLabel: input.activePeriodLabel,
        periodStartDate: input.periodStartDate,
        periodEndDate: input.periodEndDate ?? null,
        maxDisplayCount: input.maxDisplayCount,
        updatedAt: nowIso,
      };
      await leaderboardStore.saveState(actor.schoolId, (state) => ({
        ...state,
        settings,
      }));
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "LEADERBOARD_SETTINGS_UPDATED",
        entityType: "leaderboard_settings",
        entityId: actor.schoolId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          enabled: settings.enabled,
          visibilityMode: settings.visibilityMode,
          activePeriodLabel: settings.activePeriodLabel,
        },
      });
      return { settings };
    }

    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "leaderboard:write",
    );

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);
    const studentSnap = await studentRepository.getSnapshot(actor.schoolId);
    const isLeadership = isSchoolAdminOrPrincipal(actor.role);
    const viewerScope = await resolveViewerStudentOrClasses(actor);

    if (input.action === "AWARD_RECOGNITION") {
      const stu = studentSnap.students.find((s) => s.id === input.studentId);
      if (!stu || stu.status === "WITHDRAWN" || stu.status === "ALUMNI") {
        throw new NotFoundError("Active student not found in your school.");
      }

      if (
        actor.role.toUpperCase() === "TEACHER" &&
        viewerScope.teacherClassNames.length > 0 &&
        !viewerScope.teacherClassNames.some(
          (c) => c.trim().toLowerCase() === stu.currentGrade.trim().toLowerCase(),
        )
      ) {
        throw new AuthorizationError(
          `Forbidden: Teachers may only award recognition to students in their assigned classes.`,
        );
      }

      const catalogMeta = ACHIEVEMENT_BADGE_CATALOG[input.badgeCode];
      const entry: StudentAchievementEntryRecord = {
        id: randomUUID(),
        schoolId: actor.schoolId,
        studentId: stu.id,
        className: stu.currentGrade,
        sectionName: stu.currentSection || "A",
        title: input.title,
        badgeCode: input.badgeCode,
        badgeTitle: input.badgeTitle?.trim() || catalogMeta.title,
        points: input.points,
        reason: input.reason?.trim() || null,
        awardDate: input.awardDate || todayIso,
        awardedByUserId: actor.userId,
        awardedByName: actor.userName,
        awardedByRole: actor.role,
        status: "ACTIVE",
        createdAt: nowIso,
      };

      await leaderboardStore.saveState(actor.schoolId, (state) => ({
        ...state,
        entries: [entry, ...state.entries],
      }));

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "LEADERBOARD_ACHIEVEMENT_AWARDED",
        entityType: "student_achievements",
        entityId: entry.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          studentId: entry.studentId,
          badgeCode: entry.badgeCode,
          points: entry.points,
        },
      });

      return { entry };
    }

    if (input.action === "REVOKE_RECOGNITION") {
      await leaderboardStore.saveState(actor.schoolId, (state) => {
        const idx = state.entries.findIndex((e) => e.id === input.entryId);
        if (idx < 0) throw new NotFoundError("Achievement entry not found.");
        const prev = state.entries[idx]!;
        if (!isLeadership && prev.awardedByUserId !== actor.userId) {
          throw new AuthorizationError(
            "Forbidden: Teachers may only revoke recognition entries they created.",
          );
        }
        const nextEntries = [...state.entries];
        nextEntries[idx] = { ...prev, status: "REVOKED" };
        return { ...state, entries: nextEntries };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "LEADERBOARD_ACHIEVEMENT_REVOKED",
        entityType: "student_achievements",
        entityId: input.entryId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });

      return { revokedId: input.entryId };
    }

    // UPDATE_PUBLIC_PROFILE
    const stu = studentSnap.students.find((s) => s.id === input.studentId);
    if (!stu) {
      throw new NotFoundError("Student not found in your school.");
    }

    const profile: StudentPublicRecognitionProfile = {
      studentId: stu.id,
      publishedDisplayName: input.publishedDisplayName?.trim() || null,
      displayApproved: input.displayApproved,
      avatarPreset: input.avatarPreset,
      approvedAvatarUrl: input.approvedAvatarUrl?.trim() || null,
      avatarApproved: input.avatarApproved,
      updatedByName: actor.userName,
      updatedAt: nowIso,
    };

    await leaderboardStore.saveState(actor.schoolId, (state) => ({
      ...state,
      profilesByStudentId: {
        ...state.profilesByStudentId,
        [stu.id]: profile,
      },
    }));

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "LEADERBOARD_PROFILE_UPDATED",
      entityType: "leaderboard_profiles",
      entityId: stu.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        displayApproved: profile.displayApproved,
        avatarPreset: profile.avatarPreset,
        avatarApproved: profile.avatarApproved,
      },
    });

    return { profile };
  },
};
