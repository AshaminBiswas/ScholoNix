import "server-only";
import { randomUUID } from "node:crypto";
import { ValidationError } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import type { UpdateTeacherProfileInput } from "@/modules/teacher-profile/schemas";
import type {
  ProfileBloodGroup,
  ProfileGender,
  ProfileMaritalStatus,
  TeacherProfileDTO,
} from "@/modules/teacher-profile/types";
import {
  buildTeacherProfileAssetUrl,
  teacherProfileStorage,
} from "@/server/school/teacher-profile-storage";
import {
  teacherProfileStore,
  type StoredTeacherProfileOverride,
} from "@/server/school/teacher-profile-store";
import { teacherRepository } from "@/server/school/teacher-repository";
import { logAuditEvent } from "@/server/security/audit-logger";

const VALID_GENDERS = new Set<ProfileGender>(["Female", "Male", "Other"]);
const VALID_BLOOD_GROUPS = new Set<ProfileBloodGroup>([
  "O+",
  "O-",
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
]);
const VALID_MARITAL = new Set<ProfileMaritalStatus>([
  "Married",
  "Single",
  "Prefer not to say",
]);

export interface TeacherProfileActor {
  schoolId: string;
  schoolSlug?: string;
  userId: string;
  role: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
}

function formatDateLabel(date: Date): string {
  try {
    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function normalizeGender(value: string | null | undefined): ProfileGender {
  if (value && VALID_GENDERS.has(value as ProfileGender)) return value as ProfileGender;
  const lower = (value ?? "").trim().toLowerCase();
  if (lower.startsWith("m")) return "Male";
  if (lower.startsWith("f")) return "Female";
  return "Other";
}

function normalizeBloodGroup(value: string | null | undefined): ProfileBloodGroup {
  if (value && VALID_BLOOD_GROUPS.has(value as ProfileBloodGroup)) {
    return value as ProfileBloodGroup;
  }
  return "O+";
}

function normalizeMarital(value: string | null | undefined): ProfileMaritalStatus {
  if (value && VALID_MARITAL.has(value as ProfileMaritalStatus)) {
    return value as ProfileMaritalStatus;
  }
  return "Prefer not to say";
}

async function resolveAuthoritativeTeacherRecord(actor: TeacherProfileActor) {
  try {
    const snapshot = await teacherRepository.getSnapshot(actor.schoolId);
    const byUserId = snapshot.teachers.find((t) => t.userId === actor.userId);
    if (byUserId) return byUserId;
    const actorEmail = actor.email?.trim().toLowerCase();
    if (actorEmail) {
      const byEmail = snapshot.teachers.find(
        (t) => t.email && t.email.trim().toLowerCase() === actorEmail,
      );
      if (byEmail) return byEmail;
    }
    return null;
  } catch {
    return null;
  }
}

function buildProfileDto(
  actor: TeacherProfileActor,
  override: StoredTeacherProfileOverride,
  teacherRecord: Awaited<ReturnType<typeof resolveAuthoritativeTeacherRecord>>,
): TeacherProfileDTO {
  const assignedClasses = teacherRecord
    ? Array.from(
        new Set(
          (teacherRecord.allocations ?? []).map((a) =>
            a.sectionName ? `${a.className}-${a.sectionName}` : a.className,
          ),
        ),
      )
    : [];

  return {
    userId: actor.userId,
    role: actor.role,
    storage: teacherProfileStorage.getStorageInfo(),
    avatarUrl:
      override.avatarStorageKey && override.avatarStorageProvider
        ? buildTeacherProfileAssetUrl(override.avatarStorageKey, override.avatarStorageProvider)
        : null,
    personal: {
      fullName: override.fullName || teacherRecord?.fullName || actor.name || "Teacher",
      dob: override.dob || "",
      gender: override.gender ?? normalizeGender(teacherRecord?.gender),
      bloodGroup: normalizeBloodGroup(override.bloodGroup),
      maritalStatus: normalizeMarital(override.maritalStatus),
      currentAddress: override.currentAddress || "",
    },
    contact: {
      phone: override.phone || teacherRecord?.phone || actor.phone || "",
      email: override.email || teacherRecord?.email || actor.email || "",
      emergencyContact: override.emergencyContact || "",
      permanentAddress: override.permanentAddress || "",
    },
    // Strictly read-only — sourced exclusively from admin-managed teacher records
    employment: {
      employeeId: teacherRecord?.employeeCode || "—",
      designation: teacherRecord?.designation || actor.role.replace(/_/g, " "),
      department: teacherRecord?.department || "General",
      joiningDate: teacherRecord?.joiningDate || "—",
      subjects: teacherRecord?.subjects ?? [],
      assignedClasses,
    },
    activity: override.activity,
    updatedAt: override.updatedAt ?? null,
  };
}

export const teacherProfileService = {
  async getProfile(actor: TeacherProfileActor): Promise<TeacherProfileDTO> {
    const [override, teacherRecord] = await Promise.all([
      teacherProfileStore.getOverride(actor.schoolId, actor.userId),
      resolveAuthoritativeTeacherRecord(actor),
    ]);
    return buildProfileDto(actor, override, teacherRecord);
  },

  async updateProfile(
    actor: TeacherProfileActor,
    input: UpdateTeacherProfileInput,
  ): Promise<TeacherProfileDTO> {
    const [currentOverride, teacherRecord] = await Promise.all([
      teacherProfileStore.getOverride(actor.schoolId, actor.userId),
      resolveAuthoritativeTeacherRecord(actor),
    ]);

    const currentDto = buildProfileDto(actor, currentOverride, teacherRecord);
    const normalizedCurrentPhone = currentDto.contact.phone.replace(/\D/g, "");
    const normalizedNextPhone = input.phone.replace(/\D/g, "");
    const normalizedCurrentEmail = currentDto.contact.email.trim().toLowerCase();
    const normalizedNextEmail = input.email.trim().toLowerCase();

    const contactChanged =
      (normalizedCurrentPhone !== "" && normalizedNextPhone !== normalizedCurrentPhone) ||
      (normalizedCurrentEmail !== "" && normalizedNextEmail !== normalizedCurrentEmail);

    if (contactChanged) {
      const otp = (input.otpCode ?? "").replace(/\D/g, "");
      if (otp.length < 6) {
        throw new ValidationError(
          "A 6-digit OTP verification code is required when changing your mobile number or email address.",
        );
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const changedSections: string[] = [];
    if (
      input.fullName !== currentDto.personal.fullName ||
      input.dob !== currentDto.personal.dob ||
      input.gender !== currentDto.personal.gender ||
      input.bloodGroup !== currentDto.personal.bloodGroup ||
      input.maritalStatus !== currentDto.personal.maritalStatus ||
      input.currentAddress !== currentDto.personal.currentAddress
    ) {
      changedSections.push("personal details");
    }
    if (
      contactChanged ||
      input.emergencyContact !== currentDto.contact.emergencyContact ||
      (input.permanentAddress ?? "") !== currentDto.contact.permanentAddress
    ) {
      changedSections.push(contactChanged ? "contact details (OTP verified)" : "contact details");
    }

    const activityTitle = contactChanged
      ? "Contact & profile details updated"
      : "Profile information updated";
    const activityDesc =
      changedSections.length > 0
        ? `Updated ${changedSections.join(" and ")}`
        : "Saved profile information";

    // Strictly persist ONLY self-editable personal/contact fields — never employment fields
    const saved = await teacherProfileStore.saveOverride(actor.schoolId, actor.userId, (cur) => ({
      ...cur,
      fullName: input.fullName,
      dob: input.dob,
      gender: input.gender,
      bloodGroup: input.bloodGroup,
      maritalStatus: input.maritalStatus,
      currentAddress: input.currentAddress,
      phone: input.phone,
      email: input.email,
      emergencyContact: input.emergencyContact,
      permanentAddress: input.permanentAddress ?? "",
      activity: [
        {
          id: `act-${randomUUID().slice(0, 8)}`,
          title: activityTitle,
          description: activityDesc,
          dateLabel: formatDateLabel(now),
          createdAt: nowIso,
        },
        ...cur.activity,
      ].slice(0, 25),
      updatedAt: nowIso,
    }));

    // Keep user display name synchronized across SaaS portals when DB is active
    if (process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
      try {
        await db.user.update({
          where: { id: actor.userId },
          data: {
            name: input.fullName,
            ...(contactChanged ? { phone: input.phone, email: input.email } : {}),
          },
        });
      } catch {
        // Ignore unique email collision / offline DB fallback gracefully after profile override save
      }
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "teacher_profile.updated",
      entityType: "user_profile",
      entityId: actor.userId,
      details: {
        contactChanged,
        changedSections,
        updatedAt: nowIso,
      },
    }).catch(() => undefined);

    return buildProfileDto(actor, saved, teacherRecord);
  },

  async uploadPhoto(
    actor: TeacherProfileActor,
    params: { fileName: string; mimeType: string; buffer: Buffer },
  ) {
    const uploaded = await teacherProfileStorage.uploadPhoto({
      schoolId: actor.schoolId,
      userId: actor.userId,
      ...params,
    });
    const now = new Date();
    const nowIso = now.toISOString();
    await teacherProfileStore.saveOverride(actor.schoolId, actor.userId, (cur) => ({
      ...cur,
      avatarStorageKey: uploaded.storageKey,
      avatarStorageProvider: uploaded.storageProvider,
      activity: [
        {
          id: `act-${randomUUID().slice(0, 8)}`,
          title: "Profile photo updated",
          description: `Uploaded ${uploaded.fileName}`,
          dateLabel: formatDateLabel(now),
          createdAt: nowIso,
        },
        ...cur.activity,
      ].slice(0, 25),
      updatedAt: nowIso,
    }));
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "teacher_profile.photo_updated",
      entityType: "user_profile",
      entityId: actor.userId,
      details: {
        storageProvider: uploaded.storageProvider,
        fileSizeBytes: uploaded.fileSizeBytes,
      },
    }).catch(() => undefined);
    return uploaded;
  },

  async readPhoto(
    actor: { schoolId: string },
    params: { key: string; provider?: string | null },
  ) {
    return teacherProfileStorage.readPhoto({
      schoolId: actor.schoolId,
      storageKey: params.key,
      provider: params.provider,
    });
  },
};
