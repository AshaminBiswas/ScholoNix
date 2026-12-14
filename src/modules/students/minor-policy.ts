export const MINOR_STUDENT_MIN_AGE = 5;
export const MINOR_STUDENT_MAX_AGE = 16;

export const MINOR_PORTAL_RESTRICTION_MESSAGE =
  "Only students in Class IX or above with a personal email and phone number can have a separate Student App login ID and password. Below Class IX, only a Parent account is created.";

export const PERSONAL_CONTACT_REQUIRED_MESSAGE =
  "Students in Class IX or above must have their own personal email and phone number (separate from parent) to create a Student App login.";

const EARLY_YEAR_GRADE_PATTERN =
  /\b(playgroup|play\s*group|pre[-\s]?nursery|nursery|l\.?k\.?g|u\.?k\.?g|k\.?g\.?|prep|kindergarten)\b/i;
const ROMAN_1_TO_8_PATTERN = /^(class|grade|std\.?)?\s*(viii|vii|vi|iv|v|iii|ii|i)$/i;
const ROMAN_9_PLUS_PATTERN = /^(class|grade|std\.?)?\s*(xii|xi|x|ix)$/i;
const NUMERIC_GRADE_PATTERN = /\b(\d{1,2})\b/;

export function isParentOnlyGrade(grade: string | null | undefined): boolean {
  if (!grade) return false;
  const trimmed = grade.trim();
  if (!trimmed) return false;

  if (EARLY_YEAR_GRADE_PATTERN.test(trimmed)) {
    return true;
  }

  const normalized = trimmed.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  if (ROMAN_1_TO_8_PATTERN.test(normalized)) {
    return true;
  }

  const numMatch = normalized.match(NUMERIC_GRADE_PATTERN);
  if (numMatch) {
    const level = Number.parseInt(numMatch[1]!, 10);
    if (Number.isFinite(level) && level >= 1 && level <= 8) {
      return true;
    }
  }

  return false;
}

export function isClassNineOrAbove(grade: string | null | undefined): boolean {
  if (!grade) return false;
  const trimmed = grade.trim();
  if (!trimmed || isParentOnlyGrade(trimmed)) return false;

  const normalized = trimmed.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  if (ROMAN_9_PLUS_PATTERN.test(normalized)) {
    return true;
  }

  const numMatch = normalized.match(NUMERIC_GRADE_PATTERN);
  if (numMatch) {
    const level = Number.parseInt(numMatch[1]!, 10);
    if (Number.isFinite(level) && level >= 9 && level <= 12) {
      return true;
    }
  }

  return false;
}

function normalizePhoneForComparison(phone: string | null | undefined): string {
  return (phone ?? "").replace(/[\s\-().]+/g, "").trim();
}

export function hasPersonalStudentContact(params: {
  studentEmail?: string | null;
  studentPhone?: string | null;
  guardianEmail?: string | null;
  guardianPhone?: string | null;
}): boolean {
  const sEmail = (params.studentEmail ?? "").trim().toLowerCase();
  const sPhone = normalizePhoneForComparison(params.studentPhone);
  if (!sEmail || !sPhone) return false;

  const gEmail = (params.guardianEmail ?? "").trim().toLowerCase();
  const gPhone = normalizePhoneForComparison(params.guardianPhone);
  if (gEmail && sEmail === gEmail) return false;
  if (gPhone && sPhone === gPhone) return false;

  return true;
}

export function calculateStudentAgeYears(
  dateOfBirth: Date | string | null | undefined,
  referenceDate: Date = new Date(),
): number | null {
  if (!dateOfBirth) return null;
  const parsed = dateOfBirth instanceof Date ? dateOfBirth : new Date(dateOfBirth);
  if (Number.isNaN(parsed.getTime())) return null;

  let age = referenceDate.getFullYear() - parsed.getFullYear();
  const monthDiff = referenceDate.getMonth() - parsed.getMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getDate() < parsed.getDate())
  ) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

/**
 * Enforces the minor student portal restriction:
 * Students in the 5-16 years barrier (or under 17) cannot use standalone
 * Student Portal access or login IDs — only their Parents can access the portal.
 */
export function isMinorStudentRestricted(
  dateOfBirth: Date | string | null | undefined,
  referenceDate: Date = new Date(),
): boolean {
  const age = calculateStudentAgeYears(dateOfBirth, referenceDate);
  if (age === null) return false;
  return age <= MINOR_STUDENT_MAX_AGE;
}

export function isStudentPortalRestricted(params: {
  dateOfBirth?: Date | string | null;
  grade?: string | null;
  referenceDate?: Date;
}): boolean {
  if (isParentOnlyGrade(params.grade)) return true;
  if (isClassNineOrAbove(params.grade)) return false;
  return isMinorStudentRestricted(params.dateOfBirth, params.referenceDate);
}
