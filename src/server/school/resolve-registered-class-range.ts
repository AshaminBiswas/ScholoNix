import { computeClassesInRange } from "@/modules/schools/class-range";
import { SCHOOL_CLASS_LEVELS } from "@/modules/schools/schemas/registration";
import {
  DEFAULT_ADMISSION_GRADES,
  mergeExtendedSettings,
} from "@/modules/school/admissions/types";

export interface RegisteredClassRange {
  starterClass: string;
  highestClass: string;
  grades: string[];
  hasExplicitRange: boolean;
}

const LEGACY_STORE_DEFAULT_GRADES = [
  "Class I",
  "Class II",
  "Class III",
  "Class IV",
  "Class V",
];

function arraysEqual(a: string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function isSystemDefaultGradeList(grades?: string[] | null): boolean {
  if (!Array.isArray(grades) || grades.length === 0) return true;
  return (
    arraysEqual(grades, DEFAULT_ADMISSION_GRADES) ||
    arraysEqual(grades, SCHOOL_CLASS_LEVELS) ||
    arraysEqual(grades, LEGACY_STORE_DEFAULT_GRADES)
  );
}

/**
 * Looks up the class range (`starterClass`..`highestClass`) recorded during
 * `SCHOOL_REGISTERED` audit event for a school tenant.
 */
export async function resolveRegisteredClassRange(
  tx: {
    auditLog?: {
      findFirst: (args: Record<string, unknown>) => Promise<{ details?: unknown } | null>;
    };
  },
  schoolId: string,
): Promise<RegisteredClassRange> {
  try {
    const log = await tx.auditLog?.findFirst({
      where: { schoolId, action: "SCHOOL_REGISTERED" },
      orderBy: { createdAt: "desc" },
      select: { details: true },
    });
    const details =
      log?.details && typeof log.details === "object"
        ? (log.details as Record<string, unknown>)
        : null;

    const starterClass =
      typeof details?.starterClass === "string" ? details.starterClass.trim() : "";
    const highestClass =
      typeof details?.highestClass === "string" ? details.highestClass.trim() : "";

    if (starterClass || highestClass) {
      const resolvedStarter = starterClass || "Nursery";
      const resolvedHighest = highestClass || "Class XII";
      return {
        starterClass: resolvedStarter,
        highestClass: resolvedHighest,
        grades: computeClassesInRange(resolvedStarter, resolvedHighest),
        hasExplicitRange: true,
      };
    }
  } catch {
    // Ignore audit lookup errors and fall back to defaults
  }

  return {
    starterClass: "Nursery",
    highestClass: "Class XII",
    grades: [...DEFAULT_ADMISSION_GRADES],
    hasExplicitRange: false,
  };
}

/**
 * Resolves effective enabled grades for a school tenant, automatically syncing
 * legacy uncustomized default lists (`Nursery..Class XII` or `Class I..Class V`)
 * back to the school's registered `SCHOOL_REGISTERED` range if present.
 */
export async function resolveEffectiveSchoolGrades(
  tx: {
    auditLog?: { findFirst: (args: Record<string, unknown>) => Promise<{ details?: unknown } | null> };
    admissionSetting?: { update: (args: Record<string, unknown>) => Promise<unknown> };
  },
  schoolId: string,
  admSetting?: { enabledGrades?: string[] | null; extendedConfig?: unknown } | null,
): Promise<{ grades: string[]; range: RegisteredClassRange | null }> {
  const current = admSetting?.enabledGrades ?? null;
  if (!isSystemDefaultGradeList(current)) {
    return { grades: current!, range: null };
  }

  const range = await resolveRegisteredClassRange(tx, schoolId);
  if (!range.hasExplicitRange) {
    return {
      grades: current?.length ? current : range.grades,
      range,
    };
  }

  if (admSetting && tx.admissionSetting && !arraysEqual(current ?? [], range.grades)) {
    const existingExtended =
      admSetting.extendedConfig && typeof admSetting.extendedConfig === "object"
        ? (admSetting.extendedConfig as Record<string, unknown>)
        : {};
    await tx.admissionSetting
      .update({
        where: { schoolId },
        data: {
          enabledGrades: range.grades,
          extendedConfig: mergeExtendedSettings({
            ...existingExtended,
            gradeRangeFrom: range.starterClass,
            gradeRangeTo: range.highestClass,
          }),
        },
      })
      .catch(() => {});
  }

  return { grades: range.grades, range };
}
