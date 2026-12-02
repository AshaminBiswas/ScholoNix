import type { StudyResourceFolderSummary, StudyResourceRecord } from "./types";

export function buildResourceFolderKey(className: string, subjectName: string): string {
  return `${className.trim().toLowerCase()}::${subjectName.trim().toLowerCase()}`;
}

export function groupResourcesIntoFolders(
  resources: StudyResourceRecord[],
): StudyResourceFolderSummary[] {
  const map = new Map<string, StudyResourceFolderSummary>();

  for (const res of resources) {
    if (res.status !== "ACTIVE") continue;
    const key = buildResourceFolderKey(res.className, res.subjectName);
    const existing = map.get(key) ?? {
      folderKey: key,
      className: res.className,
      sectionName: res.sectionName,
      subjectName: res.subjectName,
      resourceCount: 0,
      pdfCount: 0,
      notesCount: 0,
      worksheetCount: 0,
      presentationCount: 0,
      latestUploadAt: res.uploadedAt,
    };

    existing.resourceCount += 1;
    if (res.resourceType === "PDF") existing.pdfCount += 1;
    else if (res.resourceType === "NOTES") existing.notesCount += 1;
    else if (res.resourceType === "WORKSHEET") existing.worksheetCount += 1;
    else if (res.resourceType === "PRESENTATION") existing.presentationCount += 1;

    if (res.uploadedAt > existing.latestUploadAt) {
      existing.latestUploadAt = res.uploadedAt;
    }

    map.set(key, existing);
  }

  return Array.from(map.values()).sort((a, b) => {
    const cls = a.className.localeCompare(b.className);
    if (cls !== 0) return cls;
    return a.subjectName.localeCompare(b.subjectName);
  });
}

export function isResourceVisibleToStudentOrParent(params: {
  resource: Pick<StudyResourceRecord, "className" | "sectionName" | "status">;
  assignedClasses: Array<{ className: string; sectionName?: string | null }>;
}): boolean {
  if (params.resource.status !== "ACTIVE") return false;
  if (params.assignedClasses.length === 0) return false;

  const targetClass = params.resource.className.trim().toLowerCase();
  const targetSection = (params.resource.sectionName || "ALL").trim().toLowerCase();

  return params.assignedClasses.some((item) => {
    if (item.className.trim().toLowerCase() !== targetClass) return false;
    if (targetSection === "all") return true;
    return (item.sectionName ?? "A").trim().toLowerCase() === targetSection;
  });
}

export function formatFileSizeLabel(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "Note / Link";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
