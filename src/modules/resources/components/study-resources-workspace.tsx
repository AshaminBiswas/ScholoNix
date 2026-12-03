"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  BookOpen,
  FileDown,
  FileText,
  FolderOpen,
  Plus,
  Presentation,
  Search,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { inspectUploadFileClient } from "@/lib/validators/input-sanitizer";
import {
  buildResourceFolderKey,
  formatFileSizeLabel,
} from "@/modules/resources/resource-utils";
import type {
  StudyResourceRecord,
  StudyResourceType,
  StudyResourcesWorkspaceSnapshot,
} from "@/modules/resources/types";

const CARD =
  "rounded-2xl border border-[#F7F9FC] bg-white/95 p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";
const SUBTLE =
  "rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";

type ResourcesTab = "folders" | "resources" | "upload";

const TYPE_BADGE: Record<StudyResourceType, string> = {
  PDF: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  NOTES: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  WORKSHEET: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  PRESENTATION: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
};

export function StudyResourcesWorkspace({
  initialWorkspace,
  planTier,
}: {
  initialWorkspace: StudyResourcesWorkspaceSnapshot;
  planTier: string;
}) {
  const [workspace, setWorkspace] = useState<StudyResourcesWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<ResourcesTab>("folders");
  const [selectedFolderKey, setSelectedFolderKey] = useState<string>("ALL");
  const [filterClass, setFilterClass] = useState<string>("ALL");
  const [filterSubject, setFilterSubject] = useState<string>("ALL");
  const [filterType, setFilterType] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Upload form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [resourceType, setResourceType] = useState<StudyResourceType>("PDF");
  const [className, setClassName] = useState(initialWorkspace.availableClasses[0]?.name ?? "Class V");
  const [sectionName, setSectionName] = useState("ALL");
  const [subjectName, setSubjectName] = useState(
    initialWorkspace.availableSubjects[0] ?? "Mathematics",
  );
  const [noteContent, setNoteContent] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.resources.filter((res) => {
      if (
        selectedFolderKey !== "ALL" &&
        buildResourceFolderKey(res.className, res.subjectName) !== selectedFolderKey
      ) {
        return false;
      }
      if (filterClass !== "ALL" && res.className !== filterClass) return false;
      if (filterSubject !== "ALL" && res.subjectName !== filterSubject) return false;
      if (filterType !== "ALL" && res.resourceType !== filterType) return false;
      if (!q) return true;
      return (
        res.title.toLowerCase().includes(q) ||
        (res.fileName ?? "").toLowerCase().includes(q) ||
        res.subjectName.toLowerCase().includes(q) ||
        res.uploadedByName.toLowerCase().includes(q)
      );
    });
  }, [
    workspace.resources,
    selectedFolderKey,
    filterClass,
    filterSubject,
    filterType,
    searchQuery,
  ]);

  async function refreshWorkspace() {
    const res = await fetch("/api/school/resources", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    if (json?.workspace) {
      setWorkspace(json.workspace as StudyResourcesWorkspaceSnapshot);
    }
  }

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      let uploadedMeta: {
        storageKey: string;
        fileName: string;
        fileExtension: string;
        mimeType: string;
        fileSizeBytes: number;
      } | null = null;

      if (selectedFile) {
        const preflight = await inspectUploadFileClient(selectedFile, {
          allowedExtensions: ["pdf", "png", "jpg", "jpeg", "txt", "md", "pptx", "ppt", "docx", "doc"],
          maxBytes: 15 * 1024 * 1024,
        });
        if (!preflight.ok) {
          setFeedback({ ok: false, text: preflight.error });
          return;
        }
        const fd = new FormData();
        fd.append("file", selectedFile);
        const upRes = await fetch("/api/school/resources/upload", {
          method: "POST",
          body: fd,
        });
        const upJson = await upRes.json();
        if (!upRes.ok) {
          setFeedback({
            ok: false,
            text: upJson?.error?.message ?? "Failed to upload study file.",
          });
          return;
        }
        uploadedMeta = upJson.uploaded;
      }

      const res = await fetch("/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_RESOURCE",
          title,
          description: description.trim() || null,
          resourceType,
          className,
          sectionName: sectionName.trim() || "ALL",
          subjectName,
          noteContent: noteContent.trim() || null,
          externalUrl: externalUrl.trim() || null,
          storageKey: uploadedMeta?.storageKey ?? null,
          fileName: uploadedMeta?.fileName ?? null,
          fileExtension: uploadedMeta?.fileExtension ?? null,
          mimeType: uploadedMeta?.mimeType ?? null,
          fileSizeBytes: uploadedMeta?.fileSizeBytes ?? null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: json?.error?.message ?? "Unable to save study material.",
        });
        return;
      }

      setTitle("");
      setDescription("");
      setNoteContent("");
      setExternalUrl("");
      setSelectedFile(null);
      await refreshWorkspace();
      setFeedback({ ok: true, text: "Study resource uploaded and assigned cleanly." });
      setActiveTab("resources");
    } catch {
      setFeedback({ ok: false, text: "Network error while saving study material." });
    } finally {
      setBusy(false);
    }
  }

  async function handleResourceAction(
    action: "ARCHIVE_RESOURCE" | "DELETE_RESOURCE",
    resource: StudyResourceRecord,
  ) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, resourceId: resource.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: json?.error?.message ?? "Action failed." });
        return;
      }
      await refreshWorkspace();
      setFeedback({
        ok: true,
        text:
          action === "DELETE_RESOURCE"
            ? "Study resource deleted."
            : "Study resource archived.",
      });
    } catch {
      setFeedback({ ok: false, text: "Network error while updating resource." });
    } finally {
      setBusy(false);
    }
  }

  const canModifyResource = (res: StudyResourceRecord) =>
    workspace.canManageAll ||
    (workspace.canUpload && res.uploadedByUserId === workspace.viewerUserId);

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Study Materials &amp; Learning Resources – Basic
            </h1>
            <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              {planTier}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
            Subject-wise and class-wise folders for teacher PDFs, notes, worksheets, and presentations.
          </p>
        </div>
        {workspace.canUpload && (
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setActiveTab("upload");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#552AE2]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Material
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={CARD}>
          <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
            Study Materials
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {workspace.summary.totalResources}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {workspace.summary.pdfCount} PDFs · {workspace.summary.worksheetCount} Worksheets
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
            Notes &amp; Decks
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">
            {workspace.summary.notesCount + workspace.summary.presentationCount}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {workspace.summary.notesCount} Notes · {workspace.summary.presentationCount} Presentations
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
            Subject Folders
          </span>
          <p className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {workspace.summary.folderCount}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Organized by Class &amp; Subject
          </p>
        </div>

        <div className={CARD}>
          <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
            Permitted Downloads
          </span>
          <p className="mt-2 text-2xl font-extrabold text-[#1FA2FF] dark:text-[#29D8F5]">
            {workspace.summary.totalDownloads}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Tracked student &amp; parent downloads
          </p>
        </div>
      </div>

      {/* Micro-Structure Tabs */}
      <nav
        aria-label="Study Resources Sections"
        role="tablist"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#F7F9FC] bg-white/90 p-2 dark:border-[#1E293B] dark:bg-[#0F172A]/90"
      >
        {[
          { id: "folders" as const, label: `Subject Folders (${workspace.folders.length})`, icon: FolderOpen, show: true },
          { id: "resources" as const, label: `All Files (${workspace.resources.length})`, icon: FileText, show: true },
          { id: "upload" as const, label: "Upload Material", icon: UploadCloud, show: workspace.canUpload },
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

      {/* TAB 1: Subject & Class Folders */}
      {activeTab === "folders" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {workspace.folders.length === 0 ? (
            <div className={`${CARD} sm:col-span-2 lg:col-span-3 text-center py-10`}>
              <FolderOpen className="mx-auto h-9 w-9 text-[#7A38E5] dark:text-[#29D8F5]" />
              <p className="mt-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                No Resource Folders Yet
              </p>
              <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
                Subject-wise and class-wise folders appear automatically when materials are uploaded.
              </p>
            </div>
          ) : (
            workspace.folders.map((folder) => (
              <button
                key={folder.folderKey}
                type="button"
                onClick={() => {
                  setSelectedFolderKey(folder.folderKey);
                  setActiveTab("resources");
                }}
                className={`${CARD} text-left transition hover:border-[#7A38E5] dark:hover:border-[#1FA2FF]`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                    <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="rounded-full bg-[#F1F3FC] px-2.5 py-0.5 text-[10px] font-extrabold text-[#475569] dark:bg-[#1D2246] dark:text-[#94A3B8]">
                    {folder.resourceCount} files
                  </span>
                </div>
                <h2 className="mt-3 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {folder.subjectName}
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {folder.className}
                  {folder.sectionName !== "ALL" ? ` · Section ${folder.sectionName}` : ""}
                </p>
                <p className="mt-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {folder.pdfCount} PDF · {folder.notesCount} Notes · {folder.worksheetCount} Worksheets ·{" "}
                  {folder.presentationCount} PPT
                </p>
              </button>
            ))
          )}
        </div>
      )}

      {/* TAB 2: Resources List */}
      {activeTab === "resources" && (
        <div className="space-y-4">
          <div className={`${CARD} grid grid-cols-1 gap-3 sm:grid-cols-4`}>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search study materials"
                placeholder="Search title, file, or teacher..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`${INPUT} pl-8`}
              />
            </div>
            <select
              aria-label="Filter by class"
              className={INPUT}
              value={filterClass}
              onChange={(e) => {
                setSelectedFolderKey("ALL");
                setFilterClass(e.target.value);
              }}
            >
              <option value="ALL">All Classes</option>
              {workspace.availableClasses.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by subject"
              className={INPUT}
              value={filterSubject}
              onChange={(e) => {
                setSelectedFolderKey("ALL");
                setFilterSubject(e.target.value);
              }}
            >
              <option value="ALL">All Subjects</option>
              {workspace.availableSubjects.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by file type"
              className={INPUT}
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
            >
              <option value="ALL">All Types</option>
              <option value="PDF">PDF Documents</option>
              <option value="NOTES">Class Notes</option>
              <option value="WORKSHEET">Worksheets</option>
              <option value="PRESENTATION">Presentations</option>
            </select>
          </div>

          {selectedFolderKey !== "ALL" && (
            <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F7F8FD] px-3.5 py-2 text-xs dark:border-[#334155] dark:bg-[#0B1222]">
              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Viewing selected folder
              </span>
              <button
                type="button"
                onClick={() => setSelectedFolderKey("ALL")}
                className="font-bold text-[#7A38E5] hover:underline dark:text-[#C4B5FD]"
              >
                Show All Folders
              </button>
            </div>
          )}

          {filteredResources.length === 0 ? (
            <div className={`${CARD} text-center py-10`}>
              <Presentation className="mx-auto h-9 w-9 text-[#7A38E5] dark:text-[#29D8F5]" />
              <p className="mt-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                No Study Materials Found
              </p>
              <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
                Adjust search filters or upload a PDF, worksheet, note, or presentation.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredResources.map((res) => (
                <article
                  key={res.id}
                  className={`${CARD} flex flex-wrap items-center justify-between gap-4`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${TYPE_BADGE[res.resourceType]}`}>
                        {res.resourceType}
                      </span>
                      <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                        {res.subjectName} · {res.className}
                        {res.sectionName !== "ALL" ? ` (${res.sectionName})` : ""}
                      </span>
                      {res.status === "ARCHIVED" && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          ARCHIVED
                        </span>
                      )}
                    </div>
                    <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {res.title}
                    </h2>
                    {res.description && (
                      <p className="text-xs text-[#475569] dark:text-[#94A3B8]">{res.description}</p>
                    )}
                    <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      {res.fileName ? `${res.fileName} · ` : ""}
                      {formatFileSizeLabel(res.fileSizeBytes)} · Uploaded{" "}
                      {new Date(res.uploadedAt).toLocaleDateString("en-IN")} by {res.uploadedByName} ·{" "}
                      {res.downloadCount} download(s)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/school/resources/${encodeURIComponent(res.id)}/download`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#552AE2]"
                    >
                      <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </a>
                    {canModifyResource(res) && (
                      <>
                        {res.status === "ACTIVE" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleResourceAction("ARCHIVE_RESOURCE", res)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-bold text-[#475569] hover:bg-[#F3F5FC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            Archive
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleResourceAction("DELETE_RESOURCE", res)}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Upload Material */}
      {activeTab === "upload" && workspace.canUpload && (
        <section className={CARD} aria-label="Upload Study Resource">
          <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Upload Study Material (PDF, Notes, Worksheet, or Presentation)
          </h2>
          <form onSubmit={handleUploadSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="resource-title"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Resource Title
                </label>
                <input
                  id="resource-title"
                  className={INPUT}
                  placeholder="e.g. Chapter 4 Fractions Worksheet"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="resource-type"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Resource Type
                </label>
                <select
                  id="resource-type"
                  className={INPUT}
                  value={resourceType}
                  onChange={(e) => setResourceType(e.target.value as StudyResourceType)}
                >
                  <option value="PDF">PDF Document</option>
                  <option value="NOTES">Study Notes</option>
                  <option value="WORKSHEET">Practice Worksheet</option>
                  <option value="PRESENTATION">Presentation Slides</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="resource-class"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Target Class
                </label>
                <select
                  id="resource-class"
                  className={INPUT}
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                >
                  {workspace.availableClasses.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="resource-section"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Section
                </label>
                <input
                  id="resource-section"
                  className={INPUT}
                  placeholder="ALL or e.g. A"
                  value={sectionName}
                  onChange={(e) => setSectionName(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="resource-subject"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Subject Folder
                </label>
                <select
                  id="resource-subject"
                  className={INPUT}
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                >
                  {workspace.availableSubjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="resource-description"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Summary / Instructions (Optional)
              </label>
              <input
                id="resource-description"
                className={INPUT}
                placeholder="Brief revision notes or homework instructions..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className={SUBTLE}>
              <label
                htmlFor="resource-file-input"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Attach Study File (.pdf, .ppt/.pptx, .doc/.docx, .txt, .png, .jpg)
              </label>
              <input
                id="resource-file-input"
                type="file"
                accept=".pdf,.ppt,.pptx,.doc,.docx,.txt,.md,.png,.jpg,.jpeg"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-[#475569] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F6F2FF] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#4666E5] dark:text-[#94A3B8] dark:file:bg-[#1D1538] dark:file:text-[#D8C8FE]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="resource-notes-text"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Or Direct Study Notes Text
                </label>
                <textarea
                  id="resource-notes-text"
                  rows={3}
                  className={INPUT}
                  placeholder="Write direct revision notes if not uploading a binary file..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="resource-external-url"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Or Reference Resource URL (https://...)
                </label>
                <input
                  id="resource-external-url"
                  className={INPUT}
                  placeholder="https://..."
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#552AE2] disabled:opacity-50"
              >
                <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? "Uploading..." : "Publish Study Material"}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
