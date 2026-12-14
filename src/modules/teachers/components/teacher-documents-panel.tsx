"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  GraduationCap,
  HardDrive,
  IdCard,
  Info,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import type { TeacherDocumentCategory, TeacherDocumentSummary, TeacherRecord } from "../types";

export interface TeacherDocumentsPanelProps {
  teacher: TeacherRecord;
  canWrite: boolean;
  onDocumentsChanged: (nextDocs: TeacherDocumentSummary[]) => void;
  onNotify: (tone: "success" | "error", text: string) => void;
}

const CATEGORY_META: ReadonlyArray<{
  key: "ALL" | TeacherDocumentCategory;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}> = [
  { key: "ALL", label: "All Documents", icon: FileText },
  { key: "ID_PROOF", label: "Identity Proof", icon: IdCard },
  { key: "QUALIFICATION_CERTIFICATE", label: "Education", icon: GraduationCap },
  { key: "EXPERIENCE_LETTER", label: "Experience", icon: Briefcase },
  { key: "APPOINTMENT_LETTER", label: "Employment", icon: FileText },
  { key: "OTHER", label: "Other", icon: Info },
];

function categoryLabel(cat: TeacherDocumentCategory): string {
  if (cat === "ID_PROOF") return "Identity Proof";
  if (cat === "QUALIFICATION_CERTIFICATE") return "Education";
  if (cat === "EXPERIENCE_LETTER") return "Experience";
  if (cat === "APPOINTMENT_LETTER") return "Employment";
  if (cat === "RESUME") return "Resume";
  return "Other";
}

function categoryBadgeCls(cat: TeacherDocumentCategory): string {
  if (cat === "ID_PROOF") {
    return "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300";
  }
  if (cat === "QUALIFICATION_CERTIFICATE") {
    return "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300";
  }
  if (cat === "EXPERIENCE_LETTER") {
    return "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300";
  }
  if (cat === "APPOINTMENT_LETTER") {
    return "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300";
  }
  return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

export function TeacherDocumentsPanel({
  teacher,
  canWrite,
  onDocumentsChanged,
  onNotify,
}: TeacherDocumentsPanelProps) {
  const docs = useMemo(() => teacher.documents ?? [], [teacher.documents]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [categoryFilter, setCategoryFilter] = useState<"ALL" | TeacherDocumentCategory>("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Upload form
  const [docType, setDocType] = useState<TeacherDocumentCategory>("ID_PROOF");
  const [docTitle, setDocTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<TeacherDocumentSummary | null>(null);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: docs.length };
    for (const d of docs) {
      counts[d.category] = (counts[d.category] ?? 0) + 1;
    }
    return counts;
  }, [docs]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((d) => {
      if (categoryFilter !== "ALL" && d.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.fileName.toLowerCase().includes(q) ||
        categoryLabel(d.category).toLowerCase().includes(q)
      );
    });
  }, [docs, categoryFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredDocs.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedDocs = filteredDocs.slice((safePage - 1) * pageSize, safePage * pageSize);

  const storageUsedMb = useMemo(() => {
    const bytes = docs.reduce((acc, d) => acc + (d.sizeBytes || 0), 0);
    return Number((bytes / (1024 * 1024)).toFixed(2));
  }, [docs]);

  const storagePct = Math.min(100, Math.round((storageUsedMb / 500) * 1000) / 10);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    if (!docTitle.trim() || !selectedFile) {
      onNotify("error", "Please enter a document title and choose a file.");
      return;
    }
    if (selectedFile.size > 10 * 1024 * 1024) {
      onNotify("error", "Maximum file size is 10 MB.");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.set("title", docTitle.trim());
      fd.set("category", docType);
      fd.set("file", selectedFile);

      const res = await fetch(`/api/school/teachers/${teacher.id}/documents`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.document) {
        onNotify("error", json?.error?.message || "Failed to upload document.");
        return;
      }

      onDocumentsChanged([json.document as TeacherDocumentSummary, ...docs]);
      setDocTitle("");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      onNotify("success", "Document uploaded successfully.");
    } catch {
      onNotify("error", "Network error while uploading document.");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (docId: string) => {
    if (!canWrite) return;
    const res = await fetch(`/api/school/teachers/${teacher.id}/documents?documentId=${docId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      onNotify("error", "Unable to remove document.");
      return;
    }
    onDocumentsChanged(docs.filter((d) => d.id !== docId));
    onNotify("success", "Document deleted.");
  };

  const handleExportCsv = () => {
    const header = ["Title", "Category", "File Name", "Uploaded By", "Uploaded At"];
    const lines = [
      header.join(","),
      ...filteredDocs.map((d) =>
        [
          `"${d.title.replace(/"/g, '""')}"`,
          `"${categoryLabel(d.category)}"`,
          `"${d.fileName.replace(/"/g, '""')}"`,
          `"${d.uploadedByName.replace(/"/g, '""')}"`,
          `"${d.uploadedAt}"`,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${teacher.employeeCode}-documents.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Documents
            </h2>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Manage teacher&apos;s identity, educational, employment and other important documents.
            </p>
          </div>
        </div>
        {!canWrite && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Read-Only Role Access
          </span>
        )}
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {CATEGORY_META.map((cat) => {
          const Icon = cat.icon;
          const isActive = categoryFilter === cat.key;
          const count = categoryCounts[cat.key] ?? 0;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => {
                setCategoryFilter(cat.key);
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                isActive
                  ? "border-transparent bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-sm"
                  : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#FAF9FE] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#CBD5E1]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
              <span>{cat.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-[#F1F5F9] text-[#475569] dark:bg-[#1E293B] dark:text-[#94A3B8]"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Three-Column Workspace */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 3 Columns: Upload Document */}
        <div className="xl:col-span-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-2 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <Upload className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            <div>
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Upload Document
              </h3>
              <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                Add a new document for the teacher.
              </p>
            </div>
          </div>

          <form onSubmit={handleUpload} className="mt-3.5 space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                Document Type <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={!canWrite}
                value={docType}
                onChange={(e) => setDocType(e.target.value as TeacherDocumentCategory)}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                <option value="ID_PROOF">Identity Proof</option>
                <option value="QUALIFICATION_CERTIFICATE">Education</option>
                <option value="EXPERIENCE_LETTER">Experience</option>
                <option value="APPOINTMENT_LETTER">Employment</option>
                <option value="RESUME">Resume</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                Document Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                disabled={!canWrite}
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g., Aadhaar Card"
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
            </div>

            <div
              onClick={() => canWrite && fileInputRef.current?.click()}
              className={`rounded-2xl border-2 border-dashed border-[#D8DDF4] bg-[#FAF9FE] p-4 text-center dark:border-[#334155] dark:bg-[#0B1221] ${
                canWrite ? "cursor-pointer hover:border-[#7A38E5]" : "opacity-60"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                disabled={!canWrite}
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <Upload className="mx-auto h-5 w-5 text-[#7A38E5]" aria-hidden="true" />
              <p className="mt-1.5 text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1]">
                {selectedFile ? selectedFile.name : "Click to browse file"}
              </p>
              <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                PDF, JPG, PNG (Max 10 MB)
              </p>
            </div>

            {canWrite && (
              <button
                type="submit"
                disabled={uploading}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)] transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {uploading ? "Uploading..." : "Upload Document"}
              </button>
            )}
          </form>
        </div>

        {/* Middle 6 Columns: Documents List */}
        <div className="xl:col-span-6 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div>
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Documents List
              </h3>
              <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                View, verify and manage all uploaded documents.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search documents..."
                  className="w-40 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] py-1.5 pl-9 pr-2.5 text-xs dark:border-[#334155] dark:bg-[#070C18]"
                />
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1F2] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#35395E] hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#4666E5]" />
                Export
              </button>
            </div>
          </div>

          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-[#F1F5F9] text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 px-1.5">#</th>
                  <th className="py-2 px-1.5">Document Title</th>
                  <th className="py-2 px-1.5">Type</th>
                  <th className="py-2 px-1.5">Uploaded On</th>
                  <th className="py-2 px-1.5">Status</th>
                  <th className="py-2 px-1.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {paginatedDocs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-center text-[#94A3B8]">
                      No documents found.
                    </td>
                  </tr>
                ) : (
                  paginatedDocs.map((doc, idx) => (
                    <tr key={doc.id}>
                      <td className="py-2.5 px-1.5 font-bold">
                        {(safePage - 1) * pageSize + idx + 1}
                      </td>
                      <td className="py-2.5 px-1.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {doc.title}
                        <span className="block text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                          {doc.fileName}
                        </span>
                      </td>
                      <td className="py-2.5 px-1.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${categoryBadgeCls(
                            doc.category,
                          )}`}
                        >
                          {categoryLabel(doc.category)}
                        </span>
                      </td>
                      <td className="py-2.5 px-1.5 text-[#475569] dark:text-[#94A3B8]">
                        {new Date(doc.uploadedAt).toLocaleDateString()}
                      </td>
                      <td className="py-2.5 px-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified
                        </span>
                      </td>
                      <td className="py-2.5 px-1.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            aria-label={`View ${doc.title}`}
                            className="text-[#4666E5] cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(doc.id)}
                              aria-label={`Delete ${doc.title}`}
                              className="text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2.5 text-[11px] dark:border-[#1E293B]">
            <span className="text-[#64748B] dark:text-[#94A3B8]">
              Showing {filteredDocs.length === 0 ? 0 : (safePage - 1) * pageSize + 1} –{" "}
              {Math.min(safePage * pageSize, filteredDocs.length)} of {filteredDocs.length} documents
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-6 w-6 items-center justify-center rounded-md border border-[#E2E8F0] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-6 w-6 items-center justify-center rounded-md border border-[#E2E8F0] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Right 3 Columns: Verification + Storage + Guidelines */}
        <div className="xl:col-span-3 space-y-4">
          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <ShieldCheck className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Document Verification
              </h3>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-emerald-50 p-2 dark:bg-emerald-950/40">
                <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600" />
                <p className="mt-1 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {docs.length}
                </p>
                <p className="text-[10px] text-emerald-700 dark:text-emerald-300">Verified</p>
              </div>
              <div className="rounded-xl bg-amber-50 p-2 dark:bg-amber-950/40">
                <Clock className="mx-auto h-4 w-4 text-amber-600" />
                <p className="mt-1 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">0</p>
                <p className="text-[10px] text-amber-700 dark:text-amber-300">Pending</p>
              </div>
              <div className="rounded-xl bg-rose-50 p-2 dark:bg-rose-950/40">
                <XCircle className="mx-auto h-4 w-4 text-rose-600" />
                <p className="mt-1 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">0</p>
                <p className="text-[10px] text-rose-700 dark:text-rose-300">Rejected</p>
              </div>
            </div>
          </div>

          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-2">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Storage Usage
              </h3>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {storageUsedMb} MB of 500 MB used
              </span>
              <span className="font-bold text-[#7A38E5]">{storagePct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE6FF] dark:bg-[#1E293B]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#1FA2FF]"
                style={{ width: `${Math.max(2, storagePct)}%` }}
              />
            </div>
          </div>

          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-2">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-[#4666E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Document Guidelines
              </h3>
            </div>
            <ul className="space-y-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] list-disc pl-4">
              <li>Upload clear and valid documents only.</li>
              <li>Supported formats: PDF, JPG, PNG.</li>
              <li>Maximum file size: 10 MB per document.</li>
              <li>Keep academic and employment certificates verified.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">{previewDoc.title}</h3>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p>File: {previewDoc.fileName}</p>
            <p>Category: {categoryLabel(previewDoc.category)}</p>
            <p>Uploaded By: {previewDoc.uploadedByName}</p>
            <p>Uploaded At: {new Date(previewDoc.uploadedAt).toLocaleString()}</p>
          </div>
        </div>
      )}
    </div>
  );
}
