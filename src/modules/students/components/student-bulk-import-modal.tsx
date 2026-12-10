"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import {
  detectSpoofedFileSignatureLabel,
  validateAndSanitizeFilename,
} from "@/lib/validators/input-sanitizer";

const TEMPLATE_HEADERS = [
  "studentName",
  "grade",
  "section",
  "gender",
  "dateOfBirth",
  "bloodGroup",
  "houseName",
  "guardianName",
  "guardianRelation",
  "guardianPhone",
  "guardianEmail",
  "emergencyContactName",
  "emergencyContactPhone",
  "addressLine1",
  "city",
  "state",
  "postalCode",
  "admissionNumber",
] as const;

const SAMPLE_PLACEHOLDER_ROW = [
  "Example Student Name",
  "Class V",
  "A",
  "Female",
  "2015-06-15",
  "O+",
  "Emerald House",
  "Example Guardian Name",
  "Mother",
  "+919800000001",
  "guardian.example@school.test",
  "Secondary Emergency Contact",
  "+919800000002",
  "12 Campus Link Road",
  "Bengaluru",
  "Karnataka",
  "560001",
  "",
];

const INITIAL_CSV = `${TEMPLATE_HEADERS.join(",")}\n${SAMPLE_PLACEHOLDER_ROW.map((v) =>
  v.includes(",") ? `"${v}"` : v,
).join(",")}\n`;

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseSpreadsheetMlToCsv(xmlText: string): string {
  const rowMatches = Array.from(xmlText.matchAll(/<Row[^>]*>([\s\S]*?)<\/Row>/gi));
  const lines: string[] = [];
  for (const rowMatch of rowMatches) {
    const rowBody = rowMatch[1] ?? "";
    const cellMatches = Array.from(
      rowBody.matchAll(/<Data[^>]*>([\s\S]*?)<\/Data>/gi),
    );
    if (cellMatches.length === 0) continue;
    const cols = cellMatches.map((m) =>
      (m[1] ?? "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .trim(),
    );
    lines.push(cols.map((c) => (c.includes(",") ? `"${c}"` : c)).join(","));
  }
  return lines.join("\n");
}

function buildSpreadsheetMlTemplate(): string {
  const escapeXml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const headerCells = TEMPLATE_HEADERS.map(
    (h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`,
  ).join("");
  const sampleCells = SAMPLE_PLACEHOLDER_ROW.map(
    (v) => `<Cell><Data ss:Type="String">${escapeXml(v)}</Data></Cell>`,
  ).join("");

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Students_Template">
  <Table>
   <Row>${headerCells}</Row>
   <Row>${sampleCells}</Row>
  </Table>
 </Worksheet>
</Workbook>`;
}

interface ParsedRowPreview {
  rowNum: number;
  payload: Record<string, unknown>;
  studentName: string;
  grade: string;
  section: string;
  guardianName: string;
  errors: string[];
}

function validateParsedImportRows(
  rawText: string,
  defaultAcademicYear: string,
): { rows: ParsedRowPreview[]; headerError: string | null } {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      rows: [],
      headerError: "Include header row plus at least one student data row.",
    };
  }

  const headers = parseCsvLine(lines[0]!).map((h) => h.trim());
  if (!headers.includes("studentName") || !headers.includes("grade")) {
    return {
      rows: [],
      headerError: "Header row must include at least 'studentName' and 'grade' columns.",
    };
  }

  const rows: ParsedRowPreview[] = lines.slice(1).map((line, idx) => {
    const vals = parseCsvLine(line);
    const rawMap: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (vals[i] !== undefined && vals[i] !== "") {
        rawMap[h] = vals[i]!;
      }
    });

    const errors: string[] = [];
    const studentName = rawMap.studentName || "";
    const grade = rawMap.grade || "";
    const section = rawMap.section || "A";
    const guardianName = rawMap.guardianName || "";
    const guardianPhone = rawMap.guardianPhone || "";
    const email = rawMap.email || "";
    const guardianEmail = rawMap.guardianEmail || "";
    const gender = rawMap.gender || "";
    const dob = rawMap.dateOfBirth || "";

    if (!studentName) errors.push("Missing studentName");
    if (!grade) errors.push("Missing grade");
    if (!guardianName) errors.push("Missing guardianName");
    if (!guardianPhone || guardianPhone.length < 6) {
      errors.push("Missing/invalid guardianPhone");
    }
    if (gender && !["Male", "Female", "Other"].includes(gender)) {
      errors.push("gender must be Male, Female, or Other");
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push("Invalid student email");
    }
    if (guardianEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardianEmail)) {
      errors.push("Invalid guardianEmail");
    }
    if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      errors.push("dateOfBirth must be YYYY-MM-DD");
    }

    const address: Record<string, string> = {};
    if (rawMap.addressLine1) address.addressLine1 = rawMap.addressLine1;
    if (rawMap.addressLine2) address.addressLine2 = rawMap.addressLine2;
    if (rawMap.city) address.city = rawMap.city;
    if (rawMap.state) address.state = rawMap.state;
    if (rawMap.postalCode) address.postalCode = rawMap.postalCode;

    const payload: Record<string, unknown> = {
      studentName,
      grade,
      section,
      academicYear: rawMap.academicYear || defaultAcademicYear,
      guardianName,
      guardianRelation: rawMap.guardianRelation || "Parent",
      guardianPhone,
      ...(guardianEmail ? { guardianEmail } : {}),
      ...(email ? { email } : {}),
      ...(gender ? { gender } : {}),
      ...(dob ? { dateOfBirth: dob } : {}),
      ...(rawMap.bloodGroup ? { bloodGroup: rawMap.bloodGroup } : {}),
      ...(rawMap.houseName ? { houseName: rawMap.houseName } : {}),
      ...(rawMap.emergencyContactName
        ? { emergencyContactName: rawMap.emergencyContactName }
        : {}),
      ...(rawMap.emergencyContactPhone
        ? { emergencyContactPhone: rawMap.emergencyContactPhone }
        : {}),
      ...(rawMap.admissionNumber ? { admissionNumber: rawMap.admissionNumber } : {}),
      ...(rawMap.rollNumber ? { rollNumber: rawMap.rollNumber } : {}),
      ...(Object.keys(address).length > 0 ? { address } : {}),
    };

    return {
      rowNum: idx + 2,
      payload,
      studentName: studentName || "(Blank Name)",
      grade: grade || "—",
      section,
      guardianName: guardianName || "—",
      errors,
    };
  });

  return { rows, headerError: null };
}

export function StudentBulkImportModal({
  open,
  academicYear,
  onClose,
  onImport,
}: {
  open: boolean;
  academicYear: string;
  onClose: () => void;
  onImport: (rows: Array<Record<string, unknown>>) => Promise<void>;
}) {
  const [csvText, setCsvText] = useState(INITIAL_CSV);
  const [importing, setImporting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const preview = useMemo(
    () => validateParsedImportRows(csvText, academicYear),
    [csvText, academicYear],
  );
  const validRows = useMemo(
    () => preview.rows.filter((r) => r.errors.length === 0),
    [preview.rows],
  );
  const invalidRows = useMemo(
    () => preview.rows.filter((r) => r.errors.length > 0),
    [preview.rows],
  );

  if (!open) return null;

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErr(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const nameCheck = validateAndSanitizeFilename(file.name, "import");
    if (!nameCheck.ok || !["csv", "xls", "txt"].includes(nameCheck.extension)) {
      setErr(
        !nameCheck.ok
          ? nameCheck.error
          : "Only .csv, .xls (SpreadsheetML XML), or .txt files are allowed.",
      );
      return;
    }
    if (file.size <= 0 || file.size > 2 * 1024 * 1024) {
      setErr("Template file must be non-empty and under 2 MB.");
      return;
    }
    if (typeof file.slice === "function" && typeof file.slice(0, 4096).arrayBuffer === "function") {
      const head = new Uint8Array(await file.slice(0, Math.min(file.size, 4096)).arrayBuffer());
      if (head.includes(0x00)) {
        setErr("Binary file detected. Do not rename binary files to CSV/XLS.");
        return;
      }
      const spoofed = detectSpoofedFileSignatureLabel(head);
      if (spoofed) {
        setErr(`Security check failed: file appears to be a ${spoofed}.`);
        return;
      }
    }
    const text = await file.text();
    if (/<\s*(?:!doctype|!entity|script|iframe|svg)\b/i.test(text.slice(0, 8192))) {
      setErr("Uploaded file contains disallowed active HTML, SVG, or XML entity declarations.");
      return;
    }
    if (nameCheck.extension === "xls" || text.includes("<Workbook")) {
      const converted = parseSpreadsheetMlToCsv(text);
      if (!converted.trim()) {
        setErr(
          "Could not extract rows from Excel XML file. Please save/export as CSV or use the downloaded Excel template.",
        );
        return;
      }
      setCsvText(converted);
    } else {
      setCsvText(text);
    }
  };

  const handleCommitImport = async () => {
    setErr(null);
    if (preview.headerError) {
      setErr(preview.headerError);
      return;
    }
    if (validRows.length === 0) {
      setErr("Fix row validation errors before importing.");
      return;
    }
    setImporting(true);
    try {
      await onImport(validRows.map((r) => r.payload));
      onClose();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Bulk import failed.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bulk Import Students CSV or Excel"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-[20px] border border-[#E2E8F0]/95 surface-glass-chrome p-4 sm:p-4 shadow-2xl space-y-4 dark:border-[#334155]">
        <div className="flex items-start justify-between gap-3 border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B]">
          <div>
            <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Bulk Import Students (CSV & Excel Templates)
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Download a validated template, upload your completed sheet, verify row checks, and commit safely.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk import modal"
            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F6F2FF] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#162036]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Template Downloads + File Picker */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F7F9FC] bg-[#F6F2FF]/80 p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  INITIAL_CSV,
                  "scholonix-students-template.csv",
                  "text/csv;charset=utf-8",
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            >
              <Download className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" />
              <span>CSV Template</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  buildSpreadsheetMlTemplate(),
                  "scholonix-students-template.xls",
                  "application/vnd.ms-excel;charset=utf-8",
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Excel (.xls) Template</span>
            </button>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xls,.xml,.txt"
              onChange={handleFilePicked}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6F2FF] px-3 py-1.5 text-xs font-extrabold text-[#4666E5] hover:bg-[#E4D8FD] cursor-pointer dark:bg-[#1D1538] dark:text-[#D8C8FE]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload CSV / Excel</span>
            </button>
          </div>
        </div>

        {err && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
            {err}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
            CSV / Sheet Data Editor
          </label>
          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-xl border border-[#CBD5E1] bg-[#F6F2FF] p-3 font-mono text-[11px] text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E5E9FA]"
          />
        </div>

        {/* Live Validation Summary & Preview Table */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span className="text-[#0F172A] dark:text-[#F8FAFC]">
              Validation Preview ({preview.rows.length} row{preview.rows.length === 1 ? "" : "s"})
            </span>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                {validRows.length} Valid
              </span>
              {invalidRows.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                  <AlertTriangle className="h-3 w-3" />
                  {invalidRows.length} Needs Attention
                </span>
              )}
            </div>
          </div>

          {preview.headerError ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
              {preview.headerError}
            </p>
          ) : (
            <div className="max-h-44 overflow-y-auto rounded-xl border border-[#F7F9FC] dark:border-[#1E293B]">
              <table className="min-w-full text-left text-[11px]">
                <thead className="bg-[#F6F2FF] text-[10px] font-extrabold uppercase text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Student</th>
                    <th className="px-3 py-2">Class / Sec</th>
                    <th className="px-3 py-2">Guardian</th>
                    <th className="px-3 py-2">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                  {preview.rows.slice(0, 25).map((r) => (
                    <tr key={r.rowNum}>
                      <td className="px-3 py-1.5 font-mono text-[#64748B] dark:text-[#94A3B8]">
                        #{r.rowNum}
                      </td>
                      <td className="px-3 py-1.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {r.studentName}
                      </td>
                      <td className="px-3 py-1.5 text-[#475569] dark:text-[#94A3B8]">
                        {r.grade} - {r.section}
                      </td>
                      <td className="px-3 py-1.5 text-[#475569] dark:text-[#94A3B8]">
                        {r.guardianName}
                      </td>
                      <td className="px-3 py-1.5">
                        {r.errors.length === 0 ? (
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            Ready
                          </span>
                        ) : (
                          <span className="font-semibold text-rose-700 dark:text-rose-300">
                            {r.errors.join("; ")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F7F9FC] dark:border-[#1E293B]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#E2E8F0]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || validRows.length === 0}
            onClick={handleCommitImport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
          >
            {importing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            <span>Import {validRows.length} Validated Student(s)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
