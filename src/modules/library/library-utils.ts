import type { BookCategoryRecord, CirculationRecord, CirculationStatus } from "./types";

export function createDefaultBookCategories(schoolId: string): BookCategoryRecord[] {
  const nowIso = new Date().toISOString();
  const seeds = [
    {
      id: "cat-academic",
      code: "ACAD",
      name: "Academic Textbooks",
      description: "Core curriculum textbooks and syllabus workbooks.",
    },
    {
      id: "cat-science",
      code: "SCI",
      name: "Science & Technology",
      description: "Physics, chemistry, biology, and computing titles.",
    },
    {
      id: "cat-fiction",
      code: "FIC",
      name: "Literature & Fiction",
      description: "Novels, short stories, classics, and language readers.",
    },
    {
      id: "cat-reference",
      code: "REF",
      name: "Reference & Encyclopedias",
      description: "Dictionaries, atlases, exam guides, and reference volumes.",
    },
  ];

  return seeds.map((item) => ({
    ...item,
    schoolId,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export function formatLibraryCardNumber(issueDate: string, seq: number): string {
  const year = issueDate.slice(0, 4) || String(new Date().getUTCFullYear());
  return `LIB-${year}-${String(seq).padStart(4, "0")}`;
}

export function formatCirculationRef(issueDate: string, seq: number): string {
  const year = issueDate.slice(0, 4) || String(new Date().getUTCFullYear());
  return `CIR-${year}-${String(seq).padStart(4, "0")}`;
}

export function formatAccessionCode(seq: number): string {
  return `ACC-${String(seq).padStart(5, "0")}`;
}

export function computeOverdueDays(dueDate: string, compareDate: string): number {
  const dueMs = Date.parse(`${dueDate}T00:00:00Z`);
  const cmpMs = Date.parse(`${compareDate}T00:00:00Z`);
  if (!Number.isFinite(dueMs) || !Number.isFinite(cmpMs) || cmpMs <= dueMs) {
    return 0;
  }
  return Math.floor((cmpMs - dueMs) / 86_400_000);
}

export function withLiveCirculationStatus(
  record: CirculationRecord,
  todayIso: string,
): CirculationRecord {
  if (record.returnDate) {
    return {
      ...record,
      status: "RETURNED",
      overdueDays: computeOverdueDays(record.dueDate, record.returnDate),
    };
  }
  const overdueDays = computeOverdueDays(record.dueDate, todayIso);
  const status: CirculationStatus = overdueDays > 0 ? "OVERDUE" : "ISSUED";
  return {
    ...record,
    status,
    overdueDays,
  };
}
