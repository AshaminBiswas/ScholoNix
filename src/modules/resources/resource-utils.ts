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
      videoCount: 0,
      archiveCount: 0,
      latestUploadAt: res.uploadedAt,
    };

    existing.resourceCount += 1;
    if (res.resourceType === "PDF") existing.pdfCount += 1;
    else if (res.resourceType === "NOTES") existing.notesCount += 1;
    else if (res.resourceType === "WORKSHEET") existing.worksheetCount += 1;
    else if (res.resourceType === "PRESENTATION") existing.presentationCount += 1;
    else if (res.resourceType === "VIDEO") existing.videoCount = (existing.videoCount ?? 0) + 1;
    else if (res.resourceType === "ARCHIVE") existing.archiveCount = (existing.archiveCount ?? 0) + 1;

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

function classListMatches(
  targetClass: string,
  targetSection: string,
  assignedClasses: Array<{ className: string; sectionName?: string | null }>,
): boolean {
  const clsLower = targetClass.trim().toLowerCase();
  const secLower = (targetSection || "ALL").trim().toLowerCase();
  return assignedClasses.some((item) => {
    if (item.className.trim().toLowerCase() !== clsLower) return false;
    if (secLower === "all") return true;
    return (item.sectionName ?? "A").trim().toLowerCase() === secLower;
  });
}

export function isResourceVisibleToStudentOrParent(params: {
  resource: Pick<
    StudyResourceRecord,
    | "className"
    | "sectionName"
    | "status"
    | "visibility"
    | "shareMode"
    | "targetClasses"
    | "targetStudentIds"
    | "availableFrom"
    | "expiresAt"
    | "allowView"
  >;
  assignedClasses: Array<{ className: string; sectionName?: string | null }>;
  studentIds?: string[];
  now?: Date;
}): boolean {
  const { resource, assignedClasses } = params;
  if (resource.status !== "ACTIVE") return false;
  if (resource.allowView === false) return false;

  const visibility = resource.visibility ?? "PUBLISHED";
  if (visibility === "DRAFT") return false;

  const nowDate = (params.now ?? new Date()).toISOString().slice(0, 10);
  if (visibility === "SCHEDULED" && resource.availableFrom) {
    const availDay = resource.availableFrom.slice(0, 10);
    if (availDay > nowDate) return false;
  }
  if (resource.expiresAt) {
    const expDay = resource.expiresAt.slice(0, 10);
    if (expDay < nowDate) return false;
  }

  if (resource.shareMode === "SELECTED_STUDENTS" && resource.targetStudentIds?.length) {
    if (params.studentIds && params.studentIds.length > 0) {
      return params.studentIds.some((id) => resource.targetStudentIds!.includes(id));
    }
    return false;
  }

  if (assignedClasses.length === 0) return false;

  if (resource.shareMode === "MULTIPLE_CLASSES" && resource.targetClasses?.length) {
    return resource.targetClasses.some((tc) =>
      classListMatches(tc.className, tc.sectionName, assignedClasses),
    );
  }

  return classListMatches(resource.className, resource.sectionName, assignedClasses);
}

export function formatFileSizeLabel(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "Note / Link";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
