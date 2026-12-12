const ROMAN_CLASS_MAP: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
  XI: 11,
  XII: 12,
};

/**
 * Derives a compact 2-4 character uppercase short code from a school's name.
 * Example: "Sunrise Public School" -> "SPS", "Scholonix" -> "SCH".
 */
export function deriveSchoolShortCode(schoolName?: string | null): string {
  const words = (schoolName ?? "")
    .trim()
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return "SCH";
  if (words.length === 1) {
    const clean = words[0]!.toUpperCase();
    return clean.slice(0, Math.min(4, Math.max(3, clean.length)));
  }

  const initials = words
    .slice(0, 4)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return initials.length >= 2 ? initials : words[0]!.slice(0, 3).toUpperCase();
}

/**
 * Derives a compact uppercase class short code from a grade/class label.
 * Examples: "Nursery" -> "NUR", "LKG" -> "LKG", "Class I" -> "C1", "Class XII" -> "C12".
 */
export function deriveClassShortCode(grade?: string | null): string {
  const raw = (grade ?? "").trim();
  if (!raw) return "CLS";

  const upper = raw.toUpperCase();
  if (upper.includes("PRE") && upper.includes("NUR")) return "PRE";
  if (upper.includes("PLAY")) return "PG";
  if (upper.includes("NURSERY")) return "NUR";
  if (upper === "LKG" || upper.includes("LOWER KG")) return "LKG";
  if (upper === "UKG" || upper.includes("UPPER KG")) return "UKG";
  if (upper === "KG") return "KG";

  const digitMatch = upper.match(/(?:CLASS|GRADE|STD)?\s*(\d{1,2})\b/);
  if (digitMatch) {
    return `C${digitMatch[1]}`;
  }

  const romanMatch = upper.match(/(?:CLASS|GRADE|STD)?\s*(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\b/);
  if (romanMatch) {
    const num = ROMAN_CLASS_MAP[romanMatch[1]!];
    if (num) return `C${num}`;
  }

  const alnum = upper.replace(/[^A-Z0-9]/g, "");
  return alnum.slice(0, 4) || "CLS";
}

export function extractAcademicYearRangeTag(academicYear?: string | null): string {
  const raw = academicYear ?? "";
  const rangeMatch = raw.match(/(\d{4})\D+(\d{2,4})/);
  if (rangeMatch) {
    const startYear = rangeMatch[1]!;
    const endPart = rangeMatch[2]!.slice(-2).padStart(2, "0");
    return `${startYear}-${endPart}`;
  }
  const singleMatch = raw.match(/(\d{4})/);
  if (singleMatch) {
    const startNum = Number(singleMatch[1]!);
    const nextTwo = String((startNum + 1) % 100).padStart(2, "0");
    return `${startNum}-${nextTwo}`;
  }
  const nowYear = new Date().getFullYear();
  const nextTwo = String((nowYear + 1) % 100).padStart(2, "0");
  return `${nowYear}-${nextTwo}`;
}

/**
 * Formats an Application ID as:
 *   {SCHOOL_SHORT}{YYYY-YY}{CLASS_SHORT}{NUMERIC_DIGIT}
 * Example: SCHO2026-27NUR0001
 */
export function formatApplicationCode(params: {
  prefix?: string | null;
  schoolName?: string | null;
  academicYear?: string | null;
  gradeApplied?: string | null;
  seq: number;
}): string {
  const rawPrefix = (params.prefix ?? "").trim().toUpperCase();
  const schoolShort =
    rawPrefix && rawPrefix !== "APP"
      ? rawPrefix.replace(/[^A-Z0-9]/g, "").slice(0, 8) || deriveSchoolShortCode(params.schoolName)
      : deriveSchoolShortCode(params.schoolName);
  const yearTag = extractAcademicYearRangeTag(params.academicYear);
  const classShort = deriveClassShortCode(params.gradeApplied);
  const seqDigits = String(Math.max(1, params.seq)).padStart(4, "0");
  return `${schoolShort}${yearTag}${classShort}${seqDigits}`;
}
