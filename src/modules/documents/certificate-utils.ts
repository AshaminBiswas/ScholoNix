import type { CertificateTemplateRecord, CertificateType } from "./types";

export function createDefaultCertificateTemplates(): CertificateTemplateRecord[] {
  const nowIso = new Date().toISOString();
  return [
    {
      type: "BONAFIDE",
      title: "Bonafide Student Certificate",
      headerLine: "TO WHOMSOEVER IT MAY CONCERN",
      bodyTemplate:
        "This is to certify that {{studentName}}, ward of {{guardianName}}, bearing Admission No. {{admissionNumber}}, is a bonafide student of {{schoolName}} studying in {{className}} (Section {{sectionName}}) for the academic session {{academicYear}}. This certificate is issued upon request for {{reason}}.",
      signatoryName: "Principal",
      signatoryTitle: "Head of Institution",
      updatedAt: nowIso,
    },
    {
      type: "CHARACTER",
      title: "Character & Conduct Certificate",
      headerLine: "OFFICIAL CHARACTER TESTIMONIAL",
      bodyTemplate:
        "This is to certify that {{studentName}}, ward of {{guardianName}} (Admission No. {{admissionNumber}}), has been a student of {{schoolName}} in {{className}} ({{academicYear}}). During the tenure at this institution, their conduct and character have been found to be {{conductNote}}.",
      signatoryName: "Principal",
      signatoryTitle: "Head of Institution",
      updatedAt: nowIso,
    },
    {
      type: "TRANSFER",
      title: "Transfer Certificate (TC)",
      headerLine: "OFFICIAL SCHOOL TRANSFER CERTIFICATE",
      bodyTemplate:
        "This is to certify that {{studentName}}, ward of {{guardianName}}, Admission No. {{admissionNumber}}, was enrolled at {{schoolName}} in {{className}} (Section {{sectionName}}, Session {{academicYear}}). Last date of attendance / leaving date: {{leavingDate}}. Reason for leaving: {{reason}}. Conduct: {{conductNote}}. All school dues stand settled as per records.",
      signatoryName: "Principal",
      signatoryTitle: "Head of Institution",
      updatedAt: nowIso,
    },
  ];
}

export function renderCertificateTemplateBody(
  bodyTemplate: string,
  vars: {
    studentName: string;
    guardianName: string;
    admissionNumber: string;
    schoolName: string;
    className: string;
    sectionName: string;
    academicYear: string;
    issueDate: string;
    leavingDate: string | null;
    reason: string;
    conductNote: string;
  },
): string {
  const replacements: Record<string, string> = {
    "{{studentName}}": vars.studentName,
    "{{guardianName}}": vars.guardianName || "Parent / Guardian",
    "{{admissionNumber}}": vars.admissionNumber,
    "{{schoolName}}": vars.schoolName,
    "{{className}}": vars.className,
    "{{sectionName}}": vars.sectionName || "A",
    "{{academicYear}}": vars.academicYear,
    "{{issueDate}}": vars.issueDate,
    "{{leavingDate}}": vars.leavingDate || vars.issueDate,
    "{{reason}}": vars.reason || "official verification purposes",
    "{{conductNote}}": vars.conductNote || "Good and satisfactory",
  };

  let out = bodyTemplate;
  for (const [token, value] of Object.entries(replacements)) {
    out = out.split(token).join(value);
  }
  return out.replace(/\s+/g, " ").trim();
}

export function formatCertificateSequence(
  type: CertificateType,
  issueDate: string,
  seq: number,
): string {
  const year = issueDate.slice(0, 4) || String(new Date().getUTCFullYear());
  const prefix = type === "BONAFIDE" ? "BON" : type === "CHARACTER" ? "CHR" : "TC";
  return `${prefix}-${year}-${String(seq).padStart(4, "0")}`;
}
