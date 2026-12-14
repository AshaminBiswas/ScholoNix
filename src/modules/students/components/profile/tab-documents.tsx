"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  FolderOpen,
  HardDrive,
  Printer,
  ShieldCheck,
  Upload,
  XCircle,
  Zap,
} from "lucide-react";
import type { StudentDossier360Data } from "@/modules/students/dossier-types";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { SharedProfileRemarksCard } from "./shared-remarks-card";

const REQUIRED_DOCUMENTS = [
  "Birth Certificate",
  "Aadhaar Card",
  "Photograph",
  "Previous School TC",
  "Address Proof",
  "Medical Certificate",
];

const CATEGORIES = [
  "All Documents",
  "Admission Documents",
  "Identity Proofs",
  "Academic Records",
  "Certificates",
  "Other Documents",
] as const;

function verificationPillClasses(status: string): string {
  if (status === "VERIFIED") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60";
  }
  if (status === "REJECTED") {
    return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60";
  }
  return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60";
}

export function TabDocuments({
  dossier,
  canEdit,
  onMutate,
}: {
  dossier: StudentDossier360Data;
  canEdit: boolean;
  onMutate: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const s = dossier.student;
  const [selectedCategory, setSelectedCategory] = useState<string>("All Documents");
  const [verificationFilter, setVerificationFilter] = useState<
    "ALL" | "VERIFIED" | "PENDING" | "REJECTED"
  >("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [uploading, setUploading] = useState(false);
  const [docName, setDocName] = useState("Birth Certificate");
  const [docType, setDocType] = useState("Identity Proofs");
  const [fileName, setFileName] = useState("Birth_Certificate.pdf");
  const [saving, setSaving] = useState(false);

  const total = dossier.documents.length;
  const verifiedCount = dossier.documents.filter((d) => d.status === "VERIFIED").length;
  const pendingCount = dossier.documents.filter((d) => d.status === "PENDING").length;
  const rejectedCount = dossier.documents.filter((d) => d.status === "REJECTED").length;
  const totalBytes = dossier.documents.reduce((acc, d) => acc + (d.fileSizeBytes || 256000), 0);
  const usedMb = Math.round((totalBytes / (1024 * 1024)) * 10) / 10;
  const storagePct = Math.min(100, Math.round((usedMb / 100) * 100));

  const filteredDocs = useMemo(() => {
    return dossier.documents.filter((d) => {
      if (selectedCategory !== "All Documents") {
        const t = (d.documentType || "").toLowerCase();
        const cat = selectedCategory.toLowerCase();
        if (!t.includes(cat.split(" ")[0]!)) return false;
      }
      if (verificationFilter !== "ALL" && d.status !== verificationFilter) {
        return false;
      }
      return true;
    });
  }, [dossier.documents, selectedCategory, verificationFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredDocs.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedDocs = filteredDocs.slice((safePage - 1) * pageSize, safePage * pageSize);

  const categoryCounts = useMemo(() => {
    return CATEGORIES.map((cat) => {
      if (cat === "All Documents") return { cat, count: dossier.documents.length };
      const key = cat.split(" ")[0]!.toLowerCase();
      const count = dossier.documents.filter((d) =>
        (d.documentType || "").toLowerCase().includes(key),
      ).length;
      return { cat, count };
    });
  }, [dossier.documents]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docName.trim() || !fileName.trim()) return;
    setSaving(true);
    try {
      await onMutate({
        action: "ADD_DOCUMENT",
        documentName: docName.trim(),
        documentType: docType,
        isRequired: REQUIRED_DOCUMENTS.includes(docName.trim()),
        fileName: fileName.trim(),
        fileSizeBytes: 512000,
      });
      setUploading(false);
    } finally {
      setSaving(false);
    }
  };

  const controlCls =
    "rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1D45] focus:border-[#7A38E5] focus:outline-none dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9]";

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          <h3 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">Documents</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Document Type Filter"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setPage(1);
            }}
            className={controlCls}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                Document Type: {c === "All Documents" ? "All" : c}
              </option>
            ))}
          </select>
          <select
            aria-label="Verification Filter"
            value={verificationFilter}
            onChange={(e) => {
              setVerificationFilter(e.target.value as typeof verificationFilter);
              setPage(1);
            }}
            className={controlCls}
          >
            <option value="ALL">Verification: All</option>
            <option value="VERIFIED">Verified</option>
            <option value="PENDING">Pending</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
      </div>

      {/* Row 1: 5 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className={`${STUDENT_CARD_SURFACE} p-3.5 flex items-center gap-3`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] dark:bg-[#1D183D]">
            <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
              Total Documents
            </p>
            <p className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">{total}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 flex items-center gap-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">Verified</p>
            <p className="text-lg font-black text-emerald-700 dark:text-emerald-300">
              {verifiedCount}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 flex items-center gap-3 dark:border-amber-900/60 dark:bg-amber-950/30">
          <Clock className="h-6 w-6 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="text-[10px] font-bold text-amber-800 dark:text-amber-300">Pending</p>
            <p className="text-lg font-black text-amber-700 dark:text-amber-300">
              {pendingCount}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-3.5 flex items-center gap-3 dark:border-rose-900/60 dark:bg-rose-950/30">
          <XCircle className="h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" />
          <div>
            <p className="text-[10px] font-bold text-rose-800 dark:text-rose-300">Rejected</p>
            <p className="text-lg font-black text-rose-700 dark:text-rose-300">
              {rejectedCount}
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3.5 space-y-1.5 col-span-2 sm:col-span-1`}>
          <div className="flex items-center justify-between text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            <span className="flex items-center gap-1">
              <HardDrive className="h-3.5 w-3.5 text-[#7A38E5]" />
              Storage Used
            </span>
            <span>{storagePct}%</span>
          </div>
          <p className="text-xs font-black text-[#08093B] dark:text-[#F3F5FF]">
            {usedMb} MB / 100 MB
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DFE3F5] dark:bg-[#232746]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
              style={{ width: `${Math.max(4, storagePct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Row 2: Upload & Categories (Left) + Document List Table (Center) + Verification & Quick Actions (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Upload Document + Document Categories */}
        <div className="lg:col-span-3 space-y-4">
          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <Upload className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Upload Document</span>
            </h4>

            <div className="rounded-2xl border-2 border-dashed border-[#CAD0EB] bg-[#F5F7FD] p-4 text-center space-y-2 dark:border-[#313761] dark:bg-[#10122A]">
              <Upload className="mx-auto h-6 w-6 text-[#7A38E5]" />
              <p className="text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                Supported: PDF, JPG, PNG | Max size: 10 MB
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setUploading((v) => !v)}
                  className="inline-flex items-center justify-center rounded-xl border border-[#D6DBF0] bg-white px-3 py-1.5 text-xs font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#A78BFA]"
                >
                  {uploading ? "Close Form" : "Browse / Add File"}
                </button>
              )}
            </div>

            {uploading && canEdit && (
              <form onSubmit={handleUpload} className="space-y-2 pt-1">
                <input
                  type="text"
                  required
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  placeholder="Document Name"
                  className={`${controlCls} w-full`}
                />
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className={`${controlCls} w-full`}
                >
                  {CATEGORIES.filter((c) => c !== "All Documents").map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="filename.pdf"
                  className={`${controlCls} w-full`}
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Uploading..." : "Save Document"}
                </button>
              </form>
            )}
          </div>

          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <FolderOpen className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Document Categories</span>
            </h4>
            <div className="space-y-1">
              {categoryCounts.map(({ cat, count }) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      setPage(1);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      active
                        ? "bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#A78BFA]"
                        : "text-[#4D5072] hover:bg-[#F5F7FD] dark:text-[#9EA4C8] dark:hover:bg-[#10122A]"
                    }`}
                  >
                    <span className="truncate">{cat}</span>
                    <span>{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Center: Document List Table */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-6 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <FileText className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Document List ({filteredDocs.length})</span>
          </h4>

          <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#F5F7FD] text-[10px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                <tr>
                  <th className="px-2 py-2">#</th>
                  <th className="px-2 py-2">Document Name</th>
                  <th className="px-2 py-2">Category</th>
                  <th className="px-2 py-2">File Name</th>
                  <th className="px-2 py-2">Uploaded</th>
                  <th className="px-2 py-2">Status</th>
                  <th className="px-2 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {pagedDocs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-center text-xs text-[#76799C] dark:text-[#9EA4C8]">
                      No documents found in this category.
                    </td>
                  </tr>
                ) : (
                  pagedDocs.map((doc, idx) => (
                    <tr key={doc.id} className="hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]">
                      <td className="px-2 py-2 font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                        {(safePage - 1) * pageSize + idx + 1}
                      </td>
                      <td className="px-2 py-2 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {doc.documentName}
                      </td>
                      <td className="px-2 py-2 text-[#4D5072] dark:text-[#9EA4C8]">
                        {doc.documentType}
                      </td>
                      <td className="px-2 py-2 font-mono text-[10.5px] text-[#7A38E5] truncate max-w-[120px] dark:text-[#A78BFA]">
                        {doc.fileName}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap">
                        {doc.verifiedAt ? doc.verifiedAt.slice(0, 10) : doc.uploadedByName}
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[9.5px] font-extrabold ${verificationPillClasses(doc.status)}`}
                        >
                          {doc.status}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right whitespace-nowrap space-x-1">
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onMutate({
                                  action: "VERIFY_DOCUMENT",
                                  documentId: doc.id,
                                  status: "VERIFIED",
                                })
                              }
                              title="Verify document"
                              className="rounded p-1 text-emerald-600 hover:bg-emerald-50 cursor-pointer dark:hover:bg-emerald-950/50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onMutate({
                                  action: "VERIFY_DOCUMENT",
                                  documentId: doc.id,
                                  status: "REJECTED",
                                  remarks: "Re-upload readable copy",
                                })
                              }
                              title="Reject document"
                              className="rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer dark:hover:bg-rose-950/50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
            <div className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-[#CAD0EB] bg-white px-2 py-0.5 text-[11px] font-bold dark:border-[#313761] dark:bg-[#10122A]"
              >
                {[10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <span>
              {filteredDocs.length === 0
                ? "0 of 0"
                : `${(safePage - 1) * pageSize + 1} - ${Math.min(
                    safePage * pageSize,
                    filteredDocs.length,
                  )} of ${filteredDocs.length}`}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] disabled:opacity-40 cursor-pointer dark:border-[#272B4D]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="flex h-7 min-w-[26px] items-center justify-center rounded-lg bg-[#7A38E5] px-2 text-xs font-black text-white">
                {safePage}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] disabled:opacity-40 cursor-pointer dark:border-[#272B4D]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Document Verification + Quick Actions */}
        <div className="lg:col-span-3 space-y-4">
          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Document Verification</span>
            </h4>
            <div className="space-y-2 text-xs">
              {[
                { label: "Identity Proofs", key: "identity" },
                { label: "Academic Records", key: "academic" },
                { label: "Certificates", key: "certificate" },
                { label: "Admission Documents", key: "admission" },
              ].map((cat) => {
                const matching = dossier.documents.filter((d) =>
                  (d.documentType || d.documentName).toLowerCase().includes(cat.key),
                );
                const allVerified =
                  matching.length > 0 && matching.every((d) => d.status === "VERIFIED");
                return (
                  <div
                    key={cat.key}
                    className="flex items-center justify-between rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 dark:border-[#232746] dark:bg-[#10122A]"
                  >
                    <span className="font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                      {cat.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${
                        allVerified
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {allVerified ? "Verified" : "Pending"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <Zap className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Quick Actions</span>
            </h4>
            <div className="space-y-1.5">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setUploading(true)}
                  className="flex w-full items-center gap-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                >
                  <Upload className="h-3.5 w-3.5 text-[#7A38E5]" />
                  <span>Upload New Document</span>
                </button>
              )}
              <a
                href={`/api/school/students/${encodeURIComponent(s.id)}/dossier/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center gap-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Printer className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Print Document List</span>
              </a>
              <button
                type="button"
                onClick={() => setVerificationFilter("PENDING")}
                className="flex w-full items-center gap-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Eye className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Review Pending ({pendingCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setVerificationFilter("ALL")}
                className="flex w-full items-center gap-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Download className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Show All Documents</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <SharedProfileRemarksCard
        remarks={dossier.notesRemarks}
        tabScope="DOCUMENTS"
        title="Document Remarks & Notes"
        canEdit={canEdit}
        onMutate={onMutate}
      />
    </div>
  );
}
