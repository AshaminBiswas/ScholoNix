"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  FileCheck2,
  FileDown,
  FilePlus2,
  FileText,
  FolderArchive,
  History,
  ScrollText,
  Search,
  Settings,
  Trash2,
  XCircle,
} from "lucide-react";
import { inspectUploadFileClient } from "@/lib/validators/input-sanitizer";
import { DOCUMENT_CATEGORIES } from "@/modules/documents/schemas";
import type {
  CertificateType,
  DocumentCategory,
  DocumentOwnerType,
  DocumentsWorkspaceSnapshot,
} from "@/modules/documents/types";

const CARD =
  "rounded-2xl border border-[#F7F9FC] bg-white/95 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";
const SUBTLE =
  "rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";

type DocsTab = "repository" | "issue" | "templates" | "history" | "pdf-center";

const VERIFY_BADGE: Record<string, string> = {
  VERIFIED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  PENDING: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  REJECTED: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
};

export function DocumentsCertificatesWorkspace({
  initialWorkspace,
  planTier,
}: {
  initialWorkspace: DocumentsWorkspaceSnapshot;
  planTier: string;
}) {
  const [workspace, setWorkspace] = useState<DocumentsWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<DocsTab>("repository");
  const [ownerFilter, setOwnerFilter] = useState<"ALL" | DocumentOwnerType>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Document upload form
  const [ownerType, setOwnerType] = useState<DocumentOwnerType>("STUDENT");
  const [ownerId, setOwnerId] = useState(
    initialWorkspace.studentOptions?.[0]?.id ?? "",
  );
  const [documentTitle, setDocumentTitle] = useState("");
  const [category, setCategory] = useState<DocumentCategory>("BIRTH_CERTIFICATE");
  const [externalUrl, setExternalUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Certificate issue form
  const [certType, setCertType] = useState<CertificateType>("BONAFIDE");
  const [certStudentId, setCertStudentId] = useState(
    initialWorkspace.studentOptions?.[0]?.id ?? "",
  );
  const [pdfStudentId, setPdfStudentId] = useState(
    initialWorkspace.studentOptions?.[0]?.id ?? "",
  );
  const [pdfTeacherName, setPdfTeacherName] = useState(
    initialWorkspace.teacherOptions?.[0]?.fullName ?? "",
  );
  const [pdfClassName, setPdfClassName] = useState("");
  const [pdfSectionName, setPdfSectionName] = useState("A");
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [leavingDate, setLeavingDate] = useState("");
  const [reason, setReason] = useState("");
  const [conductNote, setConductNote] = useState("Good and exemplary");

  // Template edit state
  const [editingTplType, setEditingTplType] = useState<CertificateType>("BONAFIDE");
  const initialTpl =
    initialWorkspace.templates.find((t) => t.type === "BONAFIDE") ??
    initialWorkspace.templates[0];
  const [tplTitle, setTplTitle] = useState(initialTpl?.title ?? "Bonafide Student Certificate");
  const [tplHeader, setTplHeader] = useState(initialTpl?.headerLine ?? "");
  const [tplBody, setTplBody] = useState(initialTpl?.bodyTemplate ?? "");
  const [tplSignatoryName, setTplSignatoryName] = useState(initialTpl?.signatoryName ?? "Principal");
  const [tplSignatoryTitle, setTplSignatoryTitle] = useState(
    initialTpl?.signatoryTitle ?? "Head of Institution",
  );

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.documents.filter((d) => {
      if (ownerFilter !== "ALL" && d.ownerType !== ownerFilter) return false;
      if (!q) return true;
      return (
        d.documentTitle.toLowerCase().includes(q) ||
        d.ownerName.toLowerCase().includes(q) ||
        d.ownerCode.toLowerCase().includes(q)
      );
    });
  }, [workspace.documents, ownerFilter, searchQuery]);

  async function refreshWorkspace() {
    const res = await fetch("/api/school/documents", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    if (json?.workspace) {
      setWorkspace(json.workspace as DocumentsWorkspaceSnapshot);
    }
  }

  async function runAction(payload: Record<string, unknown>, okMessage: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: json?.error?.message ?? "Operation failed.",
        });
        return false;
      }
      await refreshWorkspace();
      setFeedback({ ok: true, text: okMessage });
      return true;
    } catch {
      setFeedback({ ok: false, text: "Network error while communicating with server." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleDocumentUpload(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      let uploaded: {
        storageKey: string;
        fileName: string;
        mimeType: string;
        fileSizeBytes: number;
      } | null = null;

      if (selectedFile) {
        const preflight = await inspectUploadFileClient(selectedFile, {
          allowedExtensions: ["pdf", "png", "jpg", "jpeg", "doc", "docx", "txt"],
          maxBytes: 15 * 1024 * 1024,
        });
        if (!preflight.ok) {
          setFeedback({ ok: false, text: preflight.error });
          setBusy(false);
          return;
        }
        const fd = new FormData();
        fd.append("file", selectedFile);
        const upRes = await fetch("/api/school/documents/upload", {
          method: "POST",
          body: fd,
        });
        const upJson = await upRes.json();
        if (!upRes.ok) {
          setFeedback({
            ok: false,
            text: upJson?.error?.message ?? "Failed to upload document binary.",
          });
          setBusy(false);
          return;
        }
        uploaded = upJson.uploaded;
      }

      const ok = await runAction(
        {
          action: "CREATE_DOCUMENT",
          ownerType,
          ownerId,
          documentTitle,
          category,
          storageKey: uploaded?.storageKey ?? null,
          fileName: uploaded?.fileName ?? null,
          mimeType: uploaded?.mimeType ?? null,
          fileSizeBytes: uploaded?.fileSizeBytes ?? null,
          externalUrl: externalUrl.trim() || null,
        },
        "Document saved to repository.",
      );
      if (ok) {
        setDocumentTitle("");
        setExternalUrl("");
        setSelectedFile(null);
      }
    } finally {
      setBusy(false);
    }
  }

  function handleSelectTemplate(nextType: CertificateType) {
    setEditingTplType(nextType);
    const found = workspace.templates.find((t) => t.type === nextType);
    if (found) {
      setTplTitle(found.title);
      setTplHeader(found.headerLine);
      setTplBody(found.bodyTemplate);
      setTplSignatoryName(found.signatoryName);
      setTplSignatoryTitle(found.signatoryTitle);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Documents &amp; Certificates – Core
            </h1>
            <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              {planTier}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
            Student &amp; teacher document vault, customizable certificate templates, Bonafide/Character/Transfer PDFs, and certificate history.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={CARD}>
          <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
            Repository Documents
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {workspace.summary.totalDocuments}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {workspace.summary.studentDocumentsCount} Student · {workspace.summary.teacherDocumentsCount} Teacher
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
            Verified Files
          </span>
          <p className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {workspace.summary.verifiedDocumentsCount}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Document vault compliance
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
            Certificates Issued
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">
            {workspace.summary.totalCertificatesIssued}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Bonafide {workspace.summary.bonafideCount} · Char {workspace.summary.characterCount} · TC {workspace.summary.transferCount}
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
            Certificate Templates
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#1FA2FF] dark:text-[#29D8F5]">
            {workspace.templates.length || 3}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Bonafide, Character &amp; Transfer
          </p>
        </div>
      </div>

      {/* Micro-Structure Tabs */}
      <nav
        aria-label="Documents and Certificates Sections"
        role="tablist"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#F7F9FC] bg-white/90 p-2 dark:border-[#1E293B] dark:bg-[#0F172A]/90"
      >
        {[
          { id: "repository" as const, label: `Document Repository (${workspace.documents.length})`, icon: FolderArchive, show: true },
          { id: "issue" as const, label: "Generate Certificate", icon: Award, show: workspace.canIssueCertificates },
          { id: "templates" as const, label: "Certificate Templates", icon: Settings, show: workspace.canIssueCertificates },
          { id: "history" as const, label: `Certificate History (${workspace.certificates.length})`, icon: History, show: true },
          { id: "pdf-center" as const, label: "Central PDF Hub", icon: FileText, show: true },
        ]
          .filter((t) => t.show)
          .map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  selected
                    ? "bg-[#7A38E5] text-white shadow-xs"
                    : "text-[#475569] hover:bg-[#F3F5FC] hover:text-[#0F172A] dark:text-[#B5BCEA] dark:hover:bg-[#1C2043] dark:hover:text-[#F8FAFC]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </nav>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: Document Repository */}
      {activeTab === "repository" && (
        <div className="space-y-4">
          {workspace.canManageDocuments && (
            <section className={CARD} aria-label="Upload Student or Teacher Document">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <FilePlus2 className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                <span>Add Student / Teacher Document to Vault</span>
              </h2>
              <form onSubmit={handleDocumentUpload} className="mt-4 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="doc-owner-type"
                      className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Record Owner Type
                    </label>
                    <select
                      id="doc-owner-type"
                      className={INPUT}
                      value={ownerType}
                      onChange={(e) => {
                        const next = e.target.value as DocumentOwnerType;
                        setOwnerType(next);
                        setOwnerId(
                          next === "STUDENT"
                            ? (workspace.studentOptions?.[0]?.id ?? "")
                            : (workspace.teacherOptions?.[0]?.id ?? ""),
                        );
                      }}
                    >
                      <option value="STUDENT">Student Profile</option>
                      <option value="TEACHER">Teacher / Staff Profile</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="doc-owner-id"
                      className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      {ownerType === "STUDENT" ? "Student" : "Teacher"}
                    </label>
                    <select
                      id="doc-owner-id"
                      className={INPUT}
                      value={ownerId}
                      onChange={(e) => setOwnerId(e.target.value)}
                    >
                      {ownerType === "STUDENT"
                        ? (workspace.studentOptions ?? []).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.studentName} ({s.admissionNumber})
                            </option>
                          ))
                        : (workspace.teacherOptions ?? []).map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.fullName} ({t.employeeCode})
                            </option>
                          ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="doc-category"
                      className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Document Category
                    </label>
                    <select
                      id="doc-category"
                      className={INPUT}
                      value={category}
                      onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                    >
                      {DOCUMENT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c.replace(/_/g, " ")}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="doc-title"
                      className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Document Title
                    </label>
                    <input
                      id="doc-title"
                      className={INPUT}
                      placeholder="e.g. Verified Birth Certificate"
                      value={documentTitle}
                      onChange={(e) => setDocumentTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="doc-external-url"
                      className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Or Reference URL (optional if uploading file)
                    </label>
                    <input
                      id="doc-external-url"
                      className={INPUT}
                      placeholder="https://..."
                      value={externalUrl}
                      onChange={(e) => setExternalUrl(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <input
                    aria-label="Upload Document File"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.txt"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                    className="text-xs text-[#475569] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F6F2FF] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#4666E5] dark:text-[#94A3B8] dark:file:bg-[#1D1538] dark:file:text-[#D8C8FE]"
                  />
                  <button
                    type="submit"
                    disabled={busy || !ownerId}
                    className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                  >
                    Save Document
                  </button>
                </div>
              </form>
            </section>
          )}

          <div className={`${CARD} grid grid-cols-1 gap-3 sm:grid-cols-2`}>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search documents"
                placeholder="Search document title, student, or employee code..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`${INPUT} pl-10`}
              />
            </div>
            <select
              aria-label="Filter documents by owner"
              className={INPUT}
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value as "ALL" | DocumentOwnerType)}
            >
              <option value="ALL">All Owners ({workspace.documents.length})</option>
              <option value="STUDENT">Student Documents</option>
              <option value="TEACHER">Teacher Documents</option>
            </select>
          </div>

          <div className="space-y-3">
            {filteredDocuments.length === 0 ? (
              <div className={`${CARD} text-center py-4 text-xs text-[#475569] dark:text-[#94A3B8]`}>
                No documents found in repository.
              </div>
            ) : (
              filteredDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className={`${CARD} flex flex-wrap items-center justify-between gap-4`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                        {doc.ownerType}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${VERIFY_BADGE[doc.verificationStatus]}`}>
                        {doc.verificationStatus}
                      </span>
                      <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                        {doc.category.replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {doc.documentTitle}
                    </p>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      {doc.ownerName} ({doc.ownerCode}) · {doc.ownerSubLabel}
                      {doc.fileName ? ` · ${doc.fileName}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/school/documents/${encodeURIComponent(doc.id)}/download`}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#552AE2]"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Download
                    </a>
                    {workspace.canManageDocuments && (
                      <>
                        {doc.verificationStatus !== "VERIFIED" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                {
                                  action: "VERIFY_DOCUMENT",
                                  documentId: doc.id,
                                  verificationStatus: "VERIFIED",
                                },
                                "Document verified.",
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verify
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Delete ${doc.documentTitle}`}
                          onClick={() =>
                            runAction(
                              { action: "DELETE_DOCUMENT", documentId: doc.id },
                              "Document deleted.",
                            )
                          }
                          className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Generate Bonafide, Character & Transfer Certificates */}
      {activeTab === "issue" && workspace.canIssueCertificates && (
        <section className={CARD} aria-label="Generate Student Certificate">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <ScrollText className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <span>Generate Official Bonafide, Character, or Transfer Certificate</span>
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await runAction(
                {
                  action: "GENERATE_CERTIFICATE",
                  certificateType: certType,
                  studentId: certStudentId,
                  issueDate,
                  leavingDate: certType === "TRANSFER" && leavingDate ? leavingDate : null,
                  reason,
                  conductNote,
                },
                `${certType} certificate generated cleanly.`,
              );
              if (ok) {
                setReason("");
                setActiveTab("history");
              }
            }}
            className="mt-4 space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="cert-type"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Certificate Type
                </label>
                <select
                  id="cert-type"
                  className={INPUT}
                  value={certType}
                  onChange={(e) => setCertType(e.target.value as CertificateType)}
                >
                  <option value="BONAFIDE">Bonafide Certificate</option>
                  <option value="CHARACTER">Character Certificate</option>
                  <option value="TRANSFER">Transfer Certificate (TC)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="cert-student"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Select Student
                </label>
                <select
                  id="cert-student"
                  className={INPUT}
                  value={certStudentId}
                  onChange={(e) => setCertStudentId(e.target.value)}
                >
                  {(workspace.studentOptions ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.studentName} ({s.admissionNumber} · {s.className})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="cert-issue-date"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Issue Date
                </label>
                <input
                  id="cert-issue-date"
                  type="date"
                  className={INPUT}
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="cert-reason"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Purpose / Reason
                </label>
                <input
                  id="cert-reason"
                  className={INPUT}
                  placeholder="e.g. Passport application / Relocation"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="cert-conduct"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Character / Conduct Note
                </label>
                <input
                  id="cert-conduct"
                  className={INPUT}
                  value={conductNote}
                  onChange={(e) => setConductNote(e.target.value)}
                />
              </div>
              {certType === "TRANSFER" && (
                <div>
                  <label
                    htmlFor="cert-leaving-date"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Leaving Date (TC)
                  </label>
                  <input
                    id="cert-leaving-date"
                    type="date"
                    className={INPUT}
                    value={leavingDate}
                    onChange={(e) => setLeavingDate(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy || !certStudentId}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
              >
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                Generate Official Certificate
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 3: Certificate Templates */}
      {activeTab === "templates" && workspace.canIssueCertificates && (
        <section className={CARD} aria-label="Certificate Templates Configuration">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Customize Certificate Templates
            </h2>
            <div className="flex gap-1.5">
              {(["BONAFIDE", "CHARACTER", "TRANSFER"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleSelectTemplate(t)}
                  className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                    editingTplType === t
                      ? "bg-[#7A38E5] text-white"
                      : "border border-[#E2E8F0] bg-white text-[#1E293B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await runAction(
                {
                  action: "UPDATE_TEMPLATE",
                  type: editingTplType,
                  title: tplTitle,
                  headerLine: tplHeader,
                  bodyTemplate: tplBody,
                  signatoryName: tplSignatoryName,
                  signatoryTitle: tplSignatoryTitle,
                },
                `${editingTplType} template updated.`,
              );
            }}
            className="mt-4 space-y-3"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="tpl-title"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Template Title
                </label>
                <input
                  id="tpl-title"
                  className={INPUT}
                  value={tplTitle}
                  onChange={(e) => setTplTitle(e.target.value)}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="tpl-header"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Header Salutation
                </label>
                <input
                  id="tpl-header"
                  className={INPUT}
                  value={tplHeader}
                  onChange={(e) => setTplHeader(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="tpl-body"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Body Template (supports {"{{studentName}}"}, {"{{admissionNumber}}"}, {"{{className}}"}, {"{{schoolName}}"}, {"{{reason}}"})
              </label>
              <textarea
                id="tpl-body"
                rows={4}
                className={INPUT}
                value={tplBody}
                onChange={(e) => setTplBody(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                aria-label="Signatory Name"
                className={INPUT}
                value={tplSignatoryName}
                onChange={(e) => setTplSignatoryName(e.target.value)}
                required
              />
              <input
                aria-label="Signatory Title"
                className={INPUT}
                value={tplSignatoryTitle}
                onChange={(e) => setTplSignatoryTitle(e.target.value)}
                required
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
              >
                Save Template
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 4: Certificate History */}
      {activeTab === "history" && (
        <section className={CARD} aria-label="Issued Certificate History">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <History className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <span>Certificate Issue Register ({workspace.certificates.length})</span>
          </h2>
          {workspace.certificates.length === 0 ? (
            <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
              No Bonafide, Character, or Transfer certificates generated yet.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {workspace.certificates.map((cert) => (
                <div
                  key={cert.id}
                  className={`${SUBTLE} flex flex-wrap items-center justify-between gap-3 text-xs`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                        {cert.certificateNumber}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          cert.status === "ISSUED"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                        }`}
                      >
                        {cert.status}
                      </span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {cert.title}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      {cert.studentName} ({cert.admissionNumber}) · {cert.className} - {cert.sectionName} ·
                      Issued {cert.issueDate} by {cert.issuedByName}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/school/documents/certificates/${encodeURIComponent(cert.id)}/pdf`}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#552AE2]"
                    >
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                      Download PDF
                    </a>
                    {workspace.canIssueCertificates && cert.status === "ISSUED" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            {
                              action: "REVOKE_CERTIFICATE",
                              certificateId: cert.id,
                              revokeReason: "Cancelled by school administration",
                            },
                            "Certificate revoked.",
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: Centralized PDF Generation Hub */}
      {activeTab === "pdf-center" && (
        <section className={CARD} aria-label="Centralized PDF Generation Hub">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <span>Centralized Institutional PDF Center</span>
              </h2>
              <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
                Generate official branded PDFs for class routines, teacher schedules, fee statements, dossiers, ID cards, and analytics via /api/school/pdf.
              </p>
            </div>
            <span className="rounded-full bg-[#F3EFFF] px-2.5 py-1 text-[10px] font-extrabold text-[#6D28D9] dark:bg-[#1E1638] dark:text-[#C4B5FD]">
              {planTier} Plan
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Academic & Timetable PDFs */}
            <div className={`${SUBTLE} space-y-3`}>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
                Timetables &amp; Academic Schedules
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="pdf-class-name" className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    Class (Optional)
                  </label>
                  <input
                    id="pdf-class-name"
                    type="text"
                    placeholder="e.g. Class V or leave blank"
                    value={pdfClassName}
                    onChange={(e) => setPdfClassName(e.target.value)}
                    className={INPUT}
                  />
                </div>
                <div>
                  <label htmlFor="pdf-section-name" className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    Section
                  </label>
                  <input
                    id="pdf-section-name"
                    type="text"
                    placeholder="A"
                    value={pdfSectionName}
                    onChange={(e) => setPdfSectionName(e.target.value)}
                    className={INPUT}
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`/api/school/pdf?type=CLASS_TIMETABLE${pdfClassName.trim() ? `&className=${encodeURIComponent(pdfClassName.trim())}` : ""}${pdfSectionName.trim() ? `&sectionName=${encodeURIComponent(pdfSectionName.trim())}` : ""}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#552AE2]"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Class Routine PDF</span>
                </a>
                <a
                  href="/api/school/pdf?type=MASTER_TIMETABLE"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Master Timetable PDF</span>
                </a>
                <a
                  href="/api/school/pdf?type=ACADEMIC_CALENDAR"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Academic Calendar PDF</span>
                </a>
              </div>

              <div className="pt-1">
                <label htmlFor="pdf-teacher-name" className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Faculty / Teacher Timetable
                </label>
                <div className="flex gap-2">
                  <select
                    id="pdf-teacher-name"
                    className={INPUT}
                    value={pdfTeacherName}
                    onChange={(e) => setPdfTeacherName(e.target.value)}
                  >
                    <option value="">First Scheduled Teacher</option>
                    {(workspace.teacherOptions ?? []).map((t) => (
                      <option key={t.id} value={t.fullName}>
                        {t.fullName} ({t.employeeCode})
                      </option>
                    ))}
                  </select>
                  <a
                    href={`/api/school/pdf?type=TEACHER_TIMETABLE${pdfTeacherName ? `&teacherName=${encodeURIComponent(pdfTeacherName)}` : ""}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#0F172A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1E293B] dark:bg-[#29D8F5] dark:text-[#04101B]"
                  >
                    <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Teacher PDF</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Student, Finance & Operational Reports */}
            <div className={`${SUBTLE} space-y-3`}>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
                Student Records, Finance &amp; Bulk Packets
              </h3>
              <div>
                <label htmlFor="pdf-student-id" className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Select Student
                </label>
                <select
                  id="pdf-student-id"
                  className={INPUT}
                  value={pdfStudentId}
                  onChange={(e) => setPdfStudentId(e.target.value)}
                >
                  {(workspace.studentOptions ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.studentName} ({s.admissionNumber})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`/api/school/pdf?type=FEE_STATEMENT&studentId=${encodeURIComponent(pdfStudentId)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={!pdfStudentId}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#552AE2]"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Fee Statement PDF</span>
                </a>
                <a
                  href={`/api/school/pdf?type=STUDENT_DOSSIER&studentId=${encodeURIComponent(pdfStudentId)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={!pdfStudentId}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Student 360 PDF</span>
                </a>
                <a
                  href="/api/school/pdf?type=STUDENT_ID_CARD"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Batch ID Cards PDF</span>
                </a>
                <a
                  href="/api/school/pdf?type=ANALYTICS_REPORT&domain=STUDENTS"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Students Report PDF</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
