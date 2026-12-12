import {
  SCHOOL_CLASS_LEVELS,
  type SchoolClassLevel,
} from "./schemas/registration";

/**
 * Returns the ordered list of class names between `starterClass` and `highestClass`
 * (inclusive) from `SCHOOL_CLASS_LEVELS`.
 */
export function computeClassesInRange(
  starterClass?: string | null,
  highestClass?: string | null,
): string[] {
  const startIdx = starterClass
    ? SCHOOL_CLASS_LEVELS.indexOf(starterClass as SchoolClassLevel)
    : -1;
  const endIdx = highestClass
    ? SCHOOL_CLASS_LEVELS.indexOf(highestClass as SchoolClassLevel)
    : -1;

  if (startIdx >= 0 && endIdx >= startIdx) {
    return SCHOOL_CLASS_LEVELS.slice(startIdx, endIdx + 1) as string[];
  }
  if (startIdx >= 0) {
    return SCHOOL_CLASS_LEVELS.slice(startIdx) as string[];
  }
  if (endIdx >= 0) {
    return SCHOOL_CLASS_LEVELS.slice(0, endIdx + 1) as string[];
  }
  return [...SCHOOL_CLASS_LEVELS];
}

/**
 * Computes the current academic year label (e.g. "2026-27") matching admissions/academics.
 */
export function getRegistrationAcademicYearLabel(now = new Date()): string {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const startYear = month >= 4 ? year : year - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}
