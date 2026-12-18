export const TEACHER_CARD =
  "rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#2E2A69] dark:bg-[#111827]";

export const TEACHER_SUBTLE =
  "rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#2E2A69] dark:bg-[#1E1B4B]/55";

export const TEACHER_INPUT =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#8B5CF6] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/20 dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]";

export const TEACHER_PRIMARY_BTN =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 disabled:opacity-50 cursor-pointer";

export const TEACHER_SECONDARY_BTN =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#8B5CF6] hover:bg-[#F5F3FF] disabled:opacity-50 cursor-pointer dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6]";

export function deriveTeacherClassOptions(
  classAssignments: Array<{ className: string; sectionName?: string; subjectName?: string }>,
  rosterStudents: Array<{ className: string; sectionName: string }>,
): Array<{ key: string; className: string; sectionName: string }> {
  const map = new Map<string, { key: string; className: string; sectionName: string }>();

  for (const a of classAssignments) {
    const cls = a.className.trim();
    const sec = (a.sectionName || "A").trim() || "A";
    const key = `${cls}::${sec}`;
    if (!map.has(key)) map.set(key, { key, className: cls, sectionName: sec });
  }

  for (const r of rosterStudents) {
    const cls = r.className.trim();
    const sec = (r.sectionName || "A").trim() || "A";
    const key = `${cls}::${sec}`;
    if (!map.has(key)) map.set(key, { key, className: cls, sectionName: sec });
  }

  return Array.from(map.values());
}

export function deriveTeacherSubjects(
  subjects: string[],
  classAssignments: Array<{ subjectName: string }>,
): string[] {
  const set = new Set<string>();
  for (const s of subjects) {
    if (s.trim()) set.add(s.trim());
  }
  for (const a of classAssignments) {
    if (a.subjectName.trim()) set.add(a.subjectName.trim());
  }
  return Array.from(set);
}
