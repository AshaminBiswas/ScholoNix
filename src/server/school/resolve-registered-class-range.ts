import { computeClassesInRange } from "@/modules/schools/class-range";
import { DEFAULT_ADMISSION_GRADES } from "@/modules/school/admissions/types";

export interface RegisteredClassRange {
  starterClass: string;
  highestClass: string;
  grades: string[];
  hasExplicitRange: boolean;
}

/**
 * Looks up the class range (`starterClass`..`highestClass`) recorded during
 * `SCHOOL_REGISTERED` audit event for a school tenant.
 */
export async function resolveRegisteredClassRange(
  tx: {
    auditLog?: {
      findFirst: (args: any) => Promise<{ details?: unknown } | null>;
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
