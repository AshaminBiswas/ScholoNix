import type {
  AdmissionApplicationRecord,
  AdmissionDocumentType,
} from "@/modules/school/admissions/types";
import type { StudentRecord, StudentSettingRecord } from "@/modules/students/types";

export function buildFallbackStudentSettings(schoolId: string): StudentSettingRecord {
  return {
    schoolId,
    defaultSections: ["A", "B"],
    sectionsByGrade: {},
    rollNumberMode: "AUTO_ALPHA",
    requireTcOnTransfer: true,
    idCardConfig: {
      showBloodGroup: true,
      showGuardianPhone: true,
      showEmergencyContact: true,
      motto: "",
    },
    promotionConfig: {
      finalGradeForAlumni: "Class XII",
      autoAssignRollNumbers: true,
    },
  };
}

export function mapApplicationToIdCardStudent(
  app: AdmissionApplicationRecord,
  overrides?: Partial<Pick<StudentRecord, "admissionNumber" | "currentSection" | "currentGrade" | "currentAcademicYear">>,
): StudentRecord {
  return {
    id: app.id,
    schoolId: app.schoolId,
    applicationId: app.id,
    admissionNumber: overrides?.admissionNumber || app.admissionNumber || app.applicationCode,
    studentIdNumber: app.studentIdNumber || null,
    studentName: app.studentName,
    gender: app.gender || null,
    dateOfBirth: app.dateOfBirth || null,
    bloodGroup: app.bloodGroup || null,
    nationality: app.nationality || null,
    photoKey: app.studentPhotoKey || null,
    email: app.studentDetails?.email || null,
    phone: app.studentDetails?.phone || null,
    address: app.studentDetails?.address ?? null,
    guardianName: app.guardianName,
    guardianRelation: app.guardianRelation,
    guardianPhone: app.guardianPhone,
    guardianEmail: app.guardianEmail || null,
    guardianDetails: null,
    previousSchool: app.previousSchool || null,
    academicDetails: null,
    houseName: null,
    emergencyContactName: app.guardianName,
    emergencyContactPhone: app.guardianPhone,
    medicalNotes: null,
    admissionType: app.admissionType || "FRESH",
    admissionDate: app.admittedAt || app.appliedAt,
    status: "ACTIVE",
    currentAcademicYear: overrides?.currentAcademicYear || app.academicYear,
    currentGrade: overrides?.currentGrade || app.gradeApplied,
    currentSection: overrides?.currentSection || "A",
    currentRollNumber: null,
    graduationYear: null,
    inactiveReason: null,
    groupIds: [],
    enrollments: [],
    transfers: [],
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
  };
}

export async function uploadAdmittedStudentDocument(params: {
  schoolSlug: string;
  applicationId: string;
  docType: AdmissionDocumentType;
  file: File;
  existingRecord?: AdmissionApplicationRecord;
}): Promise<void> {
  const { schoolSlug, applicationId, docType, file, existingRecord } = params;
  const fd = new FormData();
  fd.append("applicationId", applicationId);
  fd.append("docType", docType);
  fd.append("file", file);

  const uploadRes = await fetch(
    `/api/school/admissions/documents?schoolSlug=${encodeURIComponent(schoolSlug)}`,
    { method: "POST", body: fd },
  );
  const uploadJson = (await uploadRes.json().catch(() => ({}))) as {
    error?: { message?: string };
    document?: Record<string, unknown>;
  };
  if (!uploadRes.ok || !uploadJson.document) {
    throw new Error(uploadJson.error?.message || "Failed to upload document.");
  }

  const prevDocs = Array.isArray(existingRecord?.uploadedDocuments)
    ? existingRecord.uploadedDocuments
    : [];
  const nextDocs = [...prevDocs.filter((d) => d.docType !== docType), uploadJson.document];

  const patchRes = await fetch(
    `/api/school/admissions/applications/${encodeURIComponent(
      applicationId,
    )}?schoolSlug=${encodeURIComponent(schoolSlug)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uploadedDocuments: nextDocs }),
    },
  );
  if (!patchRes.ok) {
    throw new Error("Failed to link uploaded document to student record.");
  }
}

export async function verifyAllStudentChecklistDocs(params: {
  schoolSlug: string;
  student: AdmissionApplicationRecord;
}): Promise<void> {
  const { schoolSlug, student } = params;
  const updatedChecklist = (student.documentsChecklist || []).map((item) => ({
    ...item,
    submitted: true,
    verified: true,
  }));
  const res = await fetch(
    `/api/school/admissions/applications/${encodeURIComponent(
      student.id,
    )}?schoolSlug=${encodeURIComponent(schoolSlug)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        verificationStatus: "VERIFIED",
        documentsChecklist: updatedChecklist,
      }),
    },
  );
  if (!res.ok) {
    throw new Error("Failed to verify documents.");
  }
}
