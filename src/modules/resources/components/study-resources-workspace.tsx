"use client";

import React, { useEffect, useMemo, useState } from "react";
import NextImage from "next/image";
import {
  Archive,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileDown,
  FileText,
  Filter,
  FolderOpen,
  History,
  MoreHorizontal,
  PlayCircle,
  Plus,
  Presentation,
  Search,
  Trash2,
  UploadCloud,
  X,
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
  "rounded-2xl border border-[#E2E8F0]/90 bg-white/95 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";
const SUBTLE =
  "rounded-xl border border-[#E2E8F0]/80 bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";

type ResourcesTab = "materials" | "youtube" | "folders" | "history" | "storage" | "upload";

function normalizeResourcesTab(tab?: string | null): ResourcesTab {
  if (tab === "materials") return "materials";
  if (tab === "youtube") return "youtube";
  if (tab === "folders") return "folders";
  if (tab === "history") return "history";
  if (tab === "storage") return "storage";
  if (tab === "upload") return "upload";
  return "folders";
}

function isYouTubeResource(res: Pick<StudyResourceRecord, "externalUrl">): boolean {
  const url = (res.externalUrl ?? "").toLowerCase();
  return url.includes("youtube.com") || url.includes("youtu.be");
}

function extractYouTubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
  );
  return match?.[1] ?? null;
}

async function compressImageBeforeUpload(file: File): Promise<File> {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    !file.type.startsWith("image/") ||
    file.size < 40 * 1024
  ) {
    return file;
  }
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(new Error("Read failed"));
      reader.readAsDataURL(file);
    });
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = dataUrl;
    });
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);
    const outType = file.type === "image/png" ? "image/png" : "image/jpeg";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), outType, 0.82),
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name, { type: outType, lastModified: Date.now() });
  } catch {
    return file;
  }
}

const TYPE_BADGE: Record<StudyResourceType, string> = {
  PDF: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  NOTES: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  WORKSHEET: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  PRESENTATION: "bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300",
  VIDEO: "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
  ARCHIVE: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
};

export function StudyResourcesWorkspace({
  initialWorkspace,
  planTier,
  initialTab,
}: {
  initialWorkspace: StudyResourcesWorkspaceSnapshot;
  planTier: string;
  initialTab?: string;
}) {
  const [workspace, setWorkspace] = useState<StudyResourcesWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<ResourcesTab>(() => normalizeResourcesTab(initialTab));

  useEffect(() => {
    if (initialTab) setActiveTab(normalizeResourcesTab(initialTab));
  }, [initialTab]);

  useEffect(() => {
    const onTabSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ nav?: string; value?: string }>).detail;
      if (detail?.nav === "resources" && detail.value) {
        setActiveTab(normalizeResourcesTab(detail.value));
      }
    };
    window.addEventListener("scholonix:workspace-tab", onTabSync);
    return () => window.removeEventListener("scholonix:workspace-tab", onTabSync);
  }, []);

  const [selectedFolderKey, setSelectedFolderKey] = useState<string>("ALL");
  const [selectedFolderDetailKey, setSelectedFolderDetailKey] = useState<string | null>(
    initialWorkspace.folders[0]?.folderKey ?? null,
  );
  const [folderSearchQuery, setFolderSearchQuery] = useState<string>("");
  const [filterClass, setFilterClass] = useState<string>("ALL");
  const [filterSection, setFilterSection] = useState<string>("ALL");
  const [filterSubject, setFilterSubject] = useState<string>("ALL");
  const [filterType, setFilterType] = useState<string>("ALL");
  const [filterUploader, setFilterUploader] = useState<string>("ALL");
  const [filterStatus, setFilterStatus] = useState<"ALL" | "ACTIVE" | "ARCHIVED">("ALL");
  const [showFilters, setShowFilters] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(
    initialWorkspace.resources[0]?.id ?? null,
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const [previewResource, setPreviewResource] = useState<StudyResourceRecord | null>(null);
  const [editingResource, setEditingResource] = useState<StudyResourceRecord | null>(null);

  // Upload form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [resourceType, setResourceType] = useState<StudyResourceType>("PDF");
  const [className, setClassName] = useState(initialWorkspace.availableClasses[0]?.name ?? "Class V");
  const sectionName = "ALL";
  const [subjectName, setSubjectName] = useState(
    initialWorkspace.availableSubjects[0] ?? "Mathematics",
  );
  const [noteContent, setNoteContent] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const youtubeResources = useMemo(
    () => workspace.resources.filter((r) => isYouTubeResource(r)),
    [workspace.resources],
  );
  const youtubeCount = useMemo(
    () => youtubeResources.filter((r) => r.status === "ACTIVE").length,
    [youtubeResources],
  );
  const youtubeKpis = useMemo(() => {
    const published = youtubeResources.filter((r) => r.status === "ACTIVE").length;
    const archived = youtubeResources.filter((r) => r.status === "ARCHIVED").length;
    const totalViews = youtubeResources.reduce((sum, r) => sum + r.downloadCount, 0);
    const assignedClasses = new Set(youtubeResources.map((r) => r.className)).size;
    return {
      total: youtubeResources.length,
      published,
      scheduled: 0,
      archived,
      totalViews,
      assignedClasses,
    };
  }, [youtubeResources]);

  const filteredFolders = useMemo(() => {
    const q = folderSearchQuery.trim().toLowerCase();
    return workspace.folders.filter((f) => {
      if (filterClass !== "ALL" && f.className !== filterClass) return false;
      if (!q) return true;
      return (
        f.subjectName.toLowerCase().includes(q) ||
        f.className.toLowerCase().includes(q) ||
        f.sectionName.toLowerCase().includes(q)
      );
    });
  }, [workspace.folders, filterClass, folderSearchQuery]);
  const selectedFolderDetail = useMemo(
    () =>
      workspace.folders.find((f) => f.folderKey === selectedFolderDetailKey) ??
      filteredFolders[0] ??
      workspace.folders[0] ??
      null,
    [workspace.folders, filteredFolders, selectedFolderDetailKey],
  );
  const folderClassCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const f of workspace.folders) {
      map.set(f.className, (map.get(f.className) ?? 0) + 1);
    }
    return Array.from(map.entries());
  }, [workspace.folders]);
  const classCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const cls of workspace.availableClasses) {
      map.set(cls.name, 0);
    }
    for (const r of workspace.resources) {
      if (activeTab === "youtube" && !isYouTubeResource(r)) continue;
      map.set(r.className, (map.get(r.className) ?? 0) + 1);
    }
    return Array.from(map.entries());
  }, [workspace.availableClasses, workspace.resources, activeTab]);

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.resources.filter((res) => {
      if (activeTab === "youtube" && !isYouTubeResource(res)) return false;
      if (
        selectedFolderKey !== "ALL" &&
        buildResourceFolderKey(res.className, res.subjectName) !== selectedFolderKey
      ) {
        return false;
      }
      if (filterClass !== "ALL" && res.className !== filterClass) return false;
      if (filterSection !== "ALL" && res.sectionName !== filterSection) return false;
      if (filterSubject !== "ALL" && res.subjectName !== filterSubject) return false;
      if (filterType !== "ALL" && res.resourceType !== filterType) return false;
      if (filterUploader !== "ALL" && res.uploadedByName !== filterUploader) return false;
      if (filterStatus !== "ALL" && res.status !== filterStatus) return false;
      if (!q) return true;
      return (
        res.title.toLowerCase().includes(q) ||
        (res.fileName ?? "").toLowerCase().includes(q) ||
        res.subjectName.toLowerCase().includes(q) ||
        res.className.toLowerCase().includes(q) ||
        res.uploadedByName.toLowerCase().includes(q)
      );
    });
  }, [
    workspace.resources,
    activeTab,
    selectedFolderKey,
    filterClass,
    filterSection,
    filterSubject,
    filterType,
    filterUploader,
    filterStatus,
    searchQuery,
  ]);
  const uploaderOptions = useMemo(
    () => Array.from(new Set(workspace.resources.map((r) => r.uploadedByName))).sort(),
    [workspace.resources],
  );
  const thisMonthUploadsCount = useMemo(() => {
    const ym = new Date().toISOString().slice(0, 7);
    return workspace.resources.filter((r) => r.uploadedAt.startsWith(ym)).length;
  }, [workspace.resources]);

  const totalPages = Math.max(1, Math.ceil(filteredResources.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedResources = useMemo(
    () => filteredResources.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredResources, safePage, pageSize],
  );

  const selectedResource = useMemo(
    () =>
      workspace.resources.find((r) => r.id === selectedResourceId) ??
      filteredResources[0] ??
      workspace.resources[0] ??
      null,
    [workspace.resources, filteredResources, selectedResourceId],
  );

  const storageBreakdown = useMemo(() => {
    const quotaBytes = 10 * 1024 * 1024 * 1024; // 10.0 GB
    const totalBytes = workspace.resources.reduce((sum, r) => sum + (r.fileSizeBytes ?? 0), 0);
    const availableBytes = Math.max(0, quotaBytes - totalBytes);
    const usedPct = Math.min(100, Math.round((totalBytes / quotaBytes) * 1000) / 10);
    const byType = new Map<string, { count: number; bytes: number }>();
    const bySubject = new Map<string, number>();
    const byClass = new Map<string, number>();
    for (const r of workspace.resources) {
      const key = isYouTubeResource(r) ? "YouTube Links" : r.resourceType;
      const cur = byType.get(key) ?? { count: 0, bytes: 0 };
      cur.count += 1;
      cur.bytes += r.fileSizeBytes ?? 0;
      byType.set(key, cur);
      bySubject.set(r.subjectName, (bySubject.get(r.subjectName) ?? 0) + (r.fileSizeBytes ?? 0));
      byClass.set(r.className, (byClass.get(r.className) ?? 0) + (r.fileSizeBytes ?? 0));
    }
    const topSubjects = Array.from(bySubject.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const topClasses = Array.from(byClass.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const monthCounts = new Map<string, number>();
    const now = new Date();
    const months: Array<{ ym: string; label: string }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleString("en-US", { month: "short" });
      months.push({ ym, label });
      monthCounts.set(ym, 0);
    }
    for (const r of workspace.resources) {
      const ym = r.uploadedAt.slice(0, 7);
      if (monthCounts.has(ym)) {
        monthCounts.set(ym, (monthCounts.get(ym) ?? 0) + 1);
      }
    }
    const monthlyTrend = months.map((m) => ({
      label: m.label,
      count: monthCounts.get(m.ym) ?? 0,
    }));

    return {
      quotaBytes,
      totalBytes,
      availableBytes,
      usedPct,
      byType: Array.from(byType.entries()),
      topSubjects,
      topClasses,
      monthlyTrend,
    };
  }, [workspace.resources]);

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
        compressionSavedBytes?: number;
        storageProvider?: string;
      } | null = null;

      if (selectedFile) {
        const inspect = await inspectUploadFileClient(selectedFile, {
          allowedExtensions: [
            "pdf",
            "png",
            "jpg",
            "jpeg",
            "txt",
            "md",
            "pptx",
            "ppt",
            "docx",
            "doc",
          ],
          maxBytes: 15 * 1024 * 1024,
        });
        if (!inspect.ok) {
          setFeedback({ ok: false, text: inspect.error });
          setBusy(false);
          return;
        }
        const preparedFile = await compressImageBeforeUpload(selectedFile);
        const formData = new FormData();
        formData.append("file", preparedFile);
        const uploadRes = await fetch("/api/school/resources/upload", {
          method: "POST",
          body: formData,
        });
        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok) {
          setFeedback({
            ok: false,
            text: uploadJson?.error?.message ?? "File upload failed.",
          });
          setBusy(false);
          return;
        }
        uploadedMeta = uploadJson.uploaded;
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
          sectionName,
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
        setBusy(false);
        return;
      }

      await refreshWorkspace();
      setTitle("");
      setDescription("");
      setNoteContent("");
      setExternalUrl("");
      setSelectedFile(null);
      const savedNote = uploadedMeta?.compressionSavedBytes
        ? ` Compressed (${formatFileSizeLabel(uploadedMeta.compressionSavedBytes)} saved) & stored in ${uploadedMeta.storageProvider === "imagekit" ? "ImageKit" : "storage"}.`
        : "";
      setFeedback({ ok: true, text: `Study material published.${savedNote}` });
      setActiveTab("materials");
    } catch {
      setFeedback({ ok: false, text: "Network error while publishing study resource." });
    } finally {
      setBusy(false);
    }
  }

  async function runResourceAction(payload: Record<string, unknown>, msg?: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: json?.error?.message ?? "Action failed." });
        return false;
      }
      await refreshWorkspace();
      if (msg) setFeedback({ ok: true, text: msg });
      return true;
    } catch {
      setFeedback({ ok: false, text: "Network error while updating resource." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkDelete() {
    if (selectedIds.length === 0) return;
    setBusy(true);
    setFeedback(null);
    try {
      let deleted = 0;
      for (const resourceId of selectedIds) {
        const res = await fetch("/api/school/resources", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "DELETE_RESOURCE", resourceId }),
        });
        if (res.ok) deleted += 1;
      }
      await refreshWorkspace();
      setSelectedIds([]);
      setFeedback({ ok: true, text: `${deleted} study material(s) deleted.` });
    } catch {
      setFeedback({ ok: false, text: "Failed to complete bulk delete." });
    } finally {
      setBusy(false);
    }
  }

  function exportResourcesCsv() {
    const header = ["Title", "Subject", "Class", "Section", "Type", "SizeBytes", "Downloads", "UploadedOn"];
    const lines = [
      header.join(","),
      ...filteredResources.map((r) =>
        [
          `"${r.title.replace(/"/g, '""')}"`,
          `"${r.subjectName}"`,
          `"${r.className}"`,
          `"${r.sectionName}"`,
          `"${isYouTubeResource(r) ? "YouTube" : r.resourceType}"`,
          String(r.fileSizeBytes ?? 0),
          String(r.downloadCount),
          `"${r.uploadedAt.slice(0, 10)}"`,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `study-materials-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function toggleSelectAllOnPage() {
    const pageIds = pagedResources.map((r) => r.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  }

  function toggleSelectRow(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  const allOnPageSelected =
    pagedResources.length > 0 && pagedResources.every((r) => selectedIds.includes(r.id));

  const isMasterDetailTab = activeTab === "materials" || activeTab === "youtube";

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] text-[#7A38E5] dark:border-[#342F68] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                Study Materials
              </h1>
              <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                {planTier}
              </span>
              {workspace.storageInfo && (
                <span className="rounded-full bg-[#E6F9F2] px-2.5 py-0.5 text-[10px] font-extrabold text-[#065F46] dark:bg-[#0A3A2B] dark:text-[#6EE7B7]">
                  {workspace.storageInfo.activeProvider === "r2"
                    ? "Storage: Cloudflare R2"
                    : workspace.storageInfo.activeProvider === "imagekit"
                      ? "Storage: ImageKit · R2 Ready"
                      : `Storage: ${workspace.storageInfo.activeProvider.toUpperCase()} · R2 Ready`}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Manage study materials, notes, worksheets, presentations and YouTube learning links for students.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("storage")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6] dark:hover:text-[#C4B5FD]"
          >
            <Database className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <span>Storage &amp; Usage</span>
          </button>
          <button
            type="button"
            onClick={exportResourcesCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6] dark:hover:text-[#C4B5FD]"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <span>Resource Report</span>
          </button>
          {workspace.canUpload && (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                if (activeTab === "youtube") {
                  setResourceType("NOTES");
                }
                setActiveTab("upload");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-[0_8px_20px_rgba(70,102,229,0.28)] transition hover:brightness-110 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {activeTab === "folders"
                  ? "Create Folder"
                  : activeTab === "youtube"
                    ? "Add YouTube Link"
                    : activeTab === "history"
                      ? "Upload Material"
                      : "Add Material"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Study materials workspace views"
        className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-2 dark:border-[#1E293B]"
      >
        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "materials"}
          onClick={() => setActiveTab("materials")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "materials"
              ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          All Materials
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "youtube"}
          onClick={() => {
            setActiveTab("youtube");
            setPage(1);
          }}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "youtube"
              ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
          YouTube Links
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "folders"}
          onClick={() => setActiveTab("folders")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "folders"
              ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
          Resource Folders
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "history"}
          onClick={() => setActiveTab("history")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "history"
              ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          Upload History
        </button>

        <button
          role="tab"
          type="button"
          aria-selected={activeTab === "storage"}
          onClick={() => setActiveTab("storage")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
            activeTab === "storage"
              ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
              : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          }`}
        >
          <Database className="h-3.5 w-3.5" aria-hidden="true" />
          Storage &amp; Usage
        </button>

        {workspace.canUpload && (
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === "upload"}
            onClick={() => setActiveTab("upload")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              activeTab === "upload"
                ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
                : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
            }`}
          >
            <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Material
          </button>
        )}
      </div>

      {/* 6 KPI Cards */}
      {activeTab === "storage" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
              <Database className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Storage
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">10.0 GB</p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Database className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Used Storage
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {formatFileSizeLabel(storageBreakdown.totalBytes)}{" "}
                <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  ({storageBreakdown.usedPct}%)
                </span>
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
              <Database className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Available Storage
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {formatFileSizeLabel(storageBreakdown.availableBytes)}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Files
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.summary.totalResources}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
              <PlayCircle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                YouTube Links
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {youtubeCount}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Uploads
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.resources.length}
              </p>
            </div>
          </div>
        </div>
      ) : activeTab === "history" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Uploads
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.resources.length}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Successful
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.resources.filter((r) => r.status === "ACTIVE").length}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <History className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Processing
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">0</p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
              <X className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Failed
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.resources.filter((r) => r.status === "ARCHIVED").length}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
              <Database className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Size
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {formatFileSizeLabel(storageBreakdown.totalBytes)}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                This Month
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {thisMonthUploadsCount}
              </p>
            </div>
          </div>
        </div>
      ) : activeTab === "folders" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Folders
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.folders.length}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Active
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.folders.length}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <Archive className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Archived
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">0</p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Files
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {workspace.summary.totalResources}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
              <Database className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Storage Used
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {formatFileSizeLabel(storageBreakdown.totalBytes)}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Assigned Classes
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {folderClassCounts.length}
              </p>
            </div>
          </div>
        </div>
      ) : activeTab === "youtube" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
              <PlayCircle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Links
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {youtubeKpis.total}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Published
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {youtubeKpis.published}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <History className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Scheduled
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {youtubeKpis.scheduled}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300">
              <Archive className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Archived
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {youtubeKpis.archived}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
              <Eye className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Views
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {youtubeKpis.totalViews.toLocaleString()}
              </p>
            </div>
          </div>

          <div className={`${CARD} flex items-center gap-3 p-3.5`}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
                Assigned Classes
              </p>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {youtubeKpis.assignedClasses}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <button
          type="button"
          onClick={() => {
            setFilterType("ALL");
            setActiveTab("materials");
            setPage(1);
          }}
          className={`${CARD} flex items-center gap-3 p-3.5 text-left transition hover:border-[#7A38E5]/60 cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
              Total Resources
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {workspace.summary.totalResources}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterType("PDF");
            setActiveTab("materials");
            setPage(1);
          }}
          className={`${CARD} flex items-center gap-3 p-3.5 text-left transition hover:border-emerald-400 cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
              Documents
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {workspace.summary.pdfCount}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterType("ALL");
            setActiveTab("youtube");
            setPage(1);
          }}
          className={`${CARD} flex items-center gap-3 p-3.5 text-left transition hover:border-rose-400 cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
            <PlayCircle className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
              YouTube Links
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {youtubeCount}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterType("PRESENTATION");
            setActiveTab("materials");
            setPage(1);
          }}
          className={`${CARD} flex items-center gap-3 p-3.5 text-left transition hover:border-indigo-400 cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
            <Presentation className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
              Presentations
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {workspace.summary.presentationCount}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterType("WORKSHEET");
            setActiveTab("materials");
            setPage(1);
          }}
          className={`${CARD} flex items-center gap-3 p-3.5 text-left transition hover:border-violet-400 cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
            <FileDown className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
              Worksheets
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {workspace.summary.worksheetCount}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilterType("NOTES");
            setActiveTab("materials");
            setPage(1);
          }}
          className={`${CARD} flex items-center gap-3 p-3.5 text-left transition hover:border-amber-400 cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] truncate">
              Notes
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {workspace.summary.notesCount}
            </p>
          </div>
        </button>
      </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-bold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss status message"
            className="rounded-md p-0.5 hover:bg-black/5 cursor-pointer dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* MASTER-DETAIL VIEW: ALL MATERIALS / YOUTUBE LINKS */}
      {isMasterDetailTab && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
          {/* LEFT: Classes (All Materials) OR Filter YouTube Links (YouTube Links) */}
          {activeTab === "youtube" ? (
            <aside className={`${CARD} p-4 xl:col-span-3 space-y-3`}>
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-2 dark:border-[#1E293B]">
                <Filter className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                <h2 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Filter YouTube Links
                </h2>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Class
                </label>
                <select
                  aria-label="YouTube Class Filter"
                  value={filterClass}
                  onChange={(e) => {
                    setFilterClass(e.target.value);
                    setPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Classes</option>
                  {workspace.availableClasses.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Section
                </label>
                <select
                  aria-label="YouTube Section Filter"
                  value={filterSection}
                  onChange={(e) => {
                    setFilterSection(e.target.value);
                    setPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Sections</option>
                  <option value="A">Section A</option>
                  <option value="B">Section B</option>
                  <option value="C">Section C</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Subject
                </label>
                <select
                  aria-label="YouTube Subject Filter"
                  value={filterSubject}
                  onChange={(e) => {
                    setFilterSubject(e.target.value);
                    setPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Subjects</option>
                  {workspace.availableSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Status
                </label>
                <select
                  aria-label="YouTube Status Filter"
                  value={filterStatus}
                  onChange={(e) => {
                    setFilterStatus(e.target.value as "ALL" | "ACTIVE" | "ARCHIVED");
                    setPage(1);
                  }}
                  className={INPUT}
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">Published</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPage(1)}
                  className="w-full rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-2 text-xs font-bold text-white shadow-xs hover:brightness-110 cursor-pointer"
                >
                  Apply Filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterClass("ALL");
                    setFilterSection("ALL");
                    setFilterSubject("ALL");
                    setFilterStatus("ALL");
                    setSearchQuery("");
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                >
                  Reset
                </button>
              </div>
            </aside>
          ) : (
          <aside className={`${CARD} p-3 xl:col-span-2`}>
            <div className="mb-2.5 flex items-center gap-2 px-1">
              <FolderOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <h2 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Classes</h2>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 xl:flex-col xl:overflow-visible xl:pb-0">
              <button
                type="button"
                onClick={() => {
                  setFilterClass("ALL");
                  setSelectedFolderKey("ALL");
                  setPage(1);
                }}
                className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  filterClass === "ALL"
                    ? "bg-[#F0EBFE] font-bold text-[#5B21B6] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                    : "text-[#475569] hover:bg-[#F8FAFC] dark:text-[#94A3B8] dark:hover:bg-[#162036]"
                }`}
              >
                <span>All Classes</span>
                <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-extrabold text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                  {workspace.resources.length}
                </span>
              </button>

              {classCounts.map(([cls, count]) => {
                const active = filterClass === cls;
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => {
                      setFilterClass(cls);
                      setSelectedFolderKey("ALL");
                      setPage(1);
                    }}
                    className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "bg-[#F0EBFE] font-bold text-[#5B21B6] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                        : "text-[#475569] hover:bg-[#F8FAFC] dark:text-[#94A3B8] dark:hover:bg-[#162036]"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <FolderOpen className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                      <span>{cls}</span>
                    </span>
                    <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-extrabold text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>
          )}

          {/* CENTER: Materials Table / Mobile Cards */}
          <section
            className={`${CARD} p-3.5 min-w-0 space-y-3 ${
              activeTab === "youtube" ? "xl:col-span-9" : "xl:col-span-6"
            }`}
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {activeTab === "youtube"
                    ? `YouTube Links (${filteredResources.length})`
                    : `All Study Materials (${filteredResources.length})`}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search by title, subject, type or class..."
                    aria-label="Search study materials"
                    className={`${INPUT} pl-10 py-1.5`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    showFilters || filterSubject !== "ALL" || filterType !== "ALL"
                      ? "border-[#7A38E5] bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                      : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#94A3B8]"
                  }`}
                >
                  <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Filters</span>
                </button>
              </div>
            </div>

            {showFilters && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <select
                  aria-label="Filter by Subject"
                  value={filterSubject}
                  onChange={(e) => {
                    setFilterSubject(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Subjects</option>
                  {workspace.availableSubjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by Resource Type"
                  value={filterType}
                  onChange={(e) => {
                    setFilterType(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Types</option>
                  <option value="PDF">PDF</option>
                  <option value="NOTES">Notes</option>
                  <option value="WORKSHEET">Worksheet</option>
                  <option value="PRESENTATION">Presentation</option>
                  <option value="VIDEO">Video (MP4)</option>
                  <option value="ARCHIVE">Archive (ZIP)</option>
                </select>
                {(filterSubject !== "ALL" || filterType !== "ALL" || filterClass !== "ALL" || selectedFolderKey !== "ALL") && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterSubject("ALL");
                      setFilterType("ALL");
                      setFilterClass("ALL");
                      setSelectedFolderKey("ALL");
                      setSearchQuery("");
                      setPage(1);
                    }}
                    className="ml-auto text-[11px] font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#29D8F5]"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[11px] font-bold text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                  <tr>
                    <th className="w-8 px-2.5 py-2.5">
                      <input
                        type="checkbox"
                        checked={allOnPageSelected}
                        onChange={toggleSelectAllOnPage}
                        aria-label="Select all materials on page"
                        className="rounded border-[#CBD5E1] text-[#7A38E5]"
                      />
                    </th>
                    <th className="px-2.5 py-2.5">Title</th>
                    <th className="px-2.5 py-2.5">Subject</th>
                    <th className="px-2.5 py-2.5">Class / Section</th>
                    <th className="px-2.5 py-2.5">{activeTab === "youtube" ? "Status" : "Type"}</th>
                    <th className="px-2.5 py-2.5">{activeTab === "youtube" ? "Views" : "Size / Link"}</th>
                    <th className="px-2.5 py-2.5">Uploaded On</th>
                    <th className="px-2.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {pagedResources.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No study materials match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    pagedResources.map((res) => {
                      const isSelected = selectedResource?.id === res.id;
                      const yt = isYouTubeResource(res);
                      return (
                        <tr
                          key={res.id}
                          onClick={() => setSelectedResourceId(res.id)}
                          className={`cursor-pointer transition ${
                            isSelected
                              ? "bg-[#F6F2FF]/80 dark:bg-[#1D183D]/70"
                              : "hover:bg-[#F8FAFC] dark:hover:bg-[#162036]/60"
                          }`}
                        >
                          <td
                            className="px-2.5 py-2.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(res.id)}
                              onChange={() => toggleSelectRow(res.id)}
                              aria-label={`Select ${res.title}`}
                              className="rounded border-[#CBD5E1] text-[#7A38E5]"
                            />
                          </td>
                          <td className="px-2.5 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            <div className="flex items-center gap-2">
                              {activeTab === "youtube" && (() => {
                                const vid = extractYouTubeId(res.externalUrl);
                                return vid ? (
                                  <NextImage
                                    src={`https://img.youtube.com/vi/${vid}/hqdefault.jpg`}
                                    alt={res.title}
                                    width={64}
                                    height={36}
                                    unoptimized
                                    className="h-9 w-16 shrink-0 rounded-md object-cover border border-[#E2E8F0] dark:border-[#334155]"
                                  />
                                ) : (
                                  <span className="flex h-9 w-16 shrink-0 items-center justify-center rounded-md bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                                    <PlayCircle className="h-4 w-4" />
                                  </span>
                                );
                              })()}
                              <span className="line-clamp-1">{res.title}</span>
                            </div>
                          </td>
                          <td className="px-2.5 py-2.5 text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                            {res.subjectName}
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                            {res.className} {res.sectionName !== "ALL" ? `– ${res.sectionName}` : ""}
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap">
                            {activeTab === "youtube" ? (
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                  res.status === "ACTIVE"
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : "bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300"
                                }`}
                              >
                                {res.status === "ACTIVE" ? "Published" : "Archived"}
                              </span>
                            ) : yt ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                <PlayCircle className="h-3 w-3" />
                                YouTube
                              </span>
                            ) : (
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${TYPE_BADGE[res.resourceType]}`}
                              >
                                {res.resourceType}
                              </span>
                            )}
                          </td>
                          <td
                            className="px-2.5 py-2.5 whitespace-nowrap text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {activeTab === "youtube" ? (
                              <span>{res.downloadCount.toLocaleString()}</span>
                            ) : yt && res.externalUrl ? (
                              <a
                                href={res.externalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-bold text-[#4666E5] hover:underline dark:text-[#29D8F5]"
                              >
                                <span>Watch</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              formatFileSizeLabel(res.fileSizeBytes)
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            {res.uploadedAt.slice(0, 10)}
                          </td>
                          <td
                            className="relative px-2.5 py-2.5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Preview ${res.title}`}
                                onClick={() => setPreviewResource(res)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-white hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              {(workspace.canManageAll || res.uploadedByUserId === workspace.viewerUserId) && (
                                <>
                                  <button
                                    type="button"
                                    aria-label={`Edit ${res.title}`}
                                    onClick={() => setEditingResource(res)}
                                    className="rounded-lg p-1 text-[#475569] hover:bg-white hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`More actions for ${res.title}`}
                                    onClick={() =>
                                      setRowMenuId((prev) => (prev === res.id ? null : res.id))
                                    }
                                    className="rounded-lg p-1 text-[#475569] hover:bg-white hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                                  >
                                    <MoreHorizontal className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                            {rowMenuId === res.id && (
                              <div className="absolute right-2 top-9 z-30 w-36 rounded-xl border border-[#CBD5E1] bg-white p-1 text-left shadow-xl dark:border-[#334155] dark:bg-[#0F172A]">
                                {res.storageKey && (
                                  <a
                                    href={`/api/school/resources/${res.id}/download`}
                                    onClick={() => setRowMenuId(null)}
                                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F0EBFE] dark:text-[#E2E8F0] dark:hover:bg-[#1D183D]"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    <span>Download</span>
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRowMenuId(null);
                                    void runResourceAction(
                                      { action: "ARCHIVE_RESOURCE", resourceId: res.id },
                                      "Material archived.",
                                    );
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1D183D]"
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                  <span>Archive</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRowMenuId(null);
                                    void runResourceAction(
                                      { action: "DELETE_RESOURCE", resourceId: res.id },
                                      "Material deleted.",
                                    );
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/60"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="space-y-2 md:hidden">
              {pagedResources.map((res) => (
                <div
                  key={res.id}
                  onClick={() => setSelectedResourceId(res.id)}
                  className={`rounded-xl border p-3 transition cursor-pointer ${
                    selectedResource?.id === res.id
                      ? "border-[#7A38E5] bg-[#F6F2FF]/70 dark:border-[#8B5CF6] dark:bg-[#1D183D]/70"
                      : "border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0B1222]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {res.title}
                      </p>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        {res.subjectName} · {res.className}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${TYPE_BADGE[res.resourceType]}`}>
                      {isYouTubeResource(res) ? "YouTube" : res.resourceType}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Bulk Actions & Pagination */}
            <div className="flex flex-col gap-2.5 border-t border-[#E2E8F0] pt-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E293B]">
              {workspace.canUpload ? (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                  <span className="text-[#475569] dark:text-[#94A3B8]">
                    {selectedIds.length} Selected
                  </span>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0 || busy}
                    onClick={() => void handleBulkDelete()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2 py-1 text-[11px] font-bold text-rose-600 disabled:opacity-40 hover:border-rose-500 cursor-pointer disabled:cursor-not-allowed dark:border-[#334155] dark:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              ) : (
                <div />
              )}

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                <div className="flex items-center gap-1">
                  <span>Rows per page:</span>
                  <select
                    aria-label="Rows per page"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    {[10, 25, 50].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <span>
                  {filteredResources.length === 0
                    ? "0 of 0"
                    : `${(safePage - 1) * pageSize + 1}–${Math.min(
                        safePage * pageSize,
                        filteredResources.length,
                      )} of ${filteredResources.length}`}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] disabled:opacity-40 hover:border-[#7A38E5] cursor-pointer disabled:cursor-not-allowed dark:border-[#334155]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-[#7A38E5] px-2 text-xs font-extrabold text-white">
                    {safePage}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] disabled:opacity-40 hover:border-[#7A38E5] cursor-pointer disabled:cursor-not-allowed dark:border-[#334155]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* RIGHT: Material Details (shown on All Materials tab) */}
          {activeTab === "materials" && (
          <aside className={`${CARD} p-4 xl:col-span-4 space-y-3.5`}>
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Material Details
                </h2>
              </div>
            </div>

            {!selectedResource ? (
              <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                Select a study material to inspect its preview, storage details, and download link.
              </p>
            ) : (
              <div className="space-y-3.5">
                <div className={`${SUBTLE} flex flex-col items-center justify-center text-center py-4`}>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                    {isYouTubeResource(selectedResource) ? (
                      <PlayCircle className="h-6 w-6" />
                    ) : (
                      <FileText className="h-6 w-6" />
                    )}
                  </div>
                  <p className="mt-2.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedResource.fileName || selectedResource.title}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {isYouTubeResource(selectedResource)
                      ? "YouTube Video Link"
                      : `${selectedResource.resourceType} · ${formatFileSizeLabel(selectedResource.fileSizeBytes)}`}
                  </p>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Title</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC] text-right">
                      {selectedResource.title}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Subject</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedResource.subjectName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Class / Section</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedResource.className} ({selectedResource.sectionName})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Uploaded On</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedResource.uploadedAt.slice(0, 10)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Uploaded By</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedResource.uploadedByName} ({selectedResource.uploadedByRole})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Downloads</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedResource.downloadCount}
                    </span>
                  </div>
                  {selectedResource.storageKey && (
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Storage</span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-300">
                        ImageKit (Gzip Compressed)
                      </span>
                    </div>
                  )}
                </div>

                {selectedResource.noteContent && (
                  <div className={`${SUBTLE} text-xs text-[#334155] dark:text-[#CBD5E1] whitespace-pre-wrap`}>
                    {selectedResource.noteContent}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
                  <button
                    type="button"
                    onClick={() => setPreviewResource(selectedResource)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#7A38E5]" />
                    <span>Preview</span>
                  </button>

                  {selectedResource.storageKey ? (
                    <a
                      href={`/api/school/resources/${selectedResource.id}/download`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#4666E5]" />
                      <span>Download</span>
                    </a>
                  ) : selectedResource.externalUrl ? (
                    <a
                      href={selectedResource.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#4666E5]" />
                      <span>Open</span>
                    </a>
                  ) : (
                    <span className="inline-flex items-center justify-center rounded-xl border border-[#E2E8F0] px-2.5 py-2 text-xs font-semibold text-[#94A3B8] dark:border-[#1E293B]">
                      Notes
                    </span>
                  )}

                  {(workspace.canManageAll ||
                    selectedResource.uploadedByUserId === workspace.viewerUserId) && (
                    <button
                      type="button"
                      onClick={() => setEditingResource(selectedResource)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#7A38E5]" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </aside>
          )}
        </div>
      )}

      {/* RESOURCE FOLDERS TAB: 3-column master-detail matching design */}
      {activeTab === "folders" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
          {/* LEFT: Class & Subject */}
          <aside className={`${CARD} p-3 xl:col-span-2`}>
            <div className="mb-2.5 flex items-center gap-2 px-1">
              <FolderOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <h2 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Class &amp; Subject
              </h2>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 xl:flex-col xl:overflow-visible xl:pb-0">
              <button
                type="button"
                onClick={() => setFilterClass("ALL")}
                className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  filterClass === "ALL"
                    ? "bg-[#F0EBFE] font-bold text-[#5B21B6] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                    : "text-[#475569] hover:bg-[#F8FAFC] dark:text-[#94A3B8] dark:hover:bg-[#162036]"
                }`}
              >
                <span>All Folders</span>
                <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-extrabold text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                  {workspace.folders.length}
                </span>
              </button>
              {folderClassCounts.map(([cls, count]) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setFilterClass(cls)}
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                    filterClass === cls
                      ? "bg-[#F0EBFE] font-bold text-[#5B21B6] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                      : "text-[#475569] hover:bg-[#F8FAFC] dark:text-[#94A3B8] dark:hover:bg-[#162036]"
                  }`}
                >
                  <span className="truncate">{cls}</span>
                  <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-extrabold text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          </aside>

          {/* CENTER: Resource Folders Table */}
          <section className={`${CARD} p-3.5 xl:col-span-6 min-w-0 space-y-3`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Resource Folders ({filteredFolders.length})
                </h2>
              </div>
              <div className="relative sm:w-56">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={folderSearchQuery}
                  onChange={(e) => setFolderSearchQuery(e.target.value)}
                  placeholder="Search folder by name, subject or class..."
                  aria-label="Search resource folders"
                  className={`${INPUT} pl-10 py-1.5`}
                />
              </div>
            </div>

            {filteredFolders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                No subject folders created yet. Upload a study material to create a folder automatically.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-[#1E293B]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[11px] font-bold text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                    <tr>
                      <th className="px-3 py-2.5">Folder Name</th>
                      <th className="px-3 py-2.5">Class / Section</th>
                      <th className="px-3 py-2.5">Files</th>
                      <th className="px-3 py-2.5">Updated On</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                    {filteredFolders.map((folder) => {
                      const active = selectedFolderDetail?.folderKey === folder.folderKey;
                      return (
                        <tr
                          key={folder.folderKey}
                          onClick={() => setSelectedFolderDetailKey(folder.folderKey)}
                          className={`cursor-pointer transition ${
                            active
                              ? "bg-[#F6F2FF]/80 dark:bg-[#1D183D]/70"
                              : "hover:bg-[#F8FAFC] dark:hover:bg-[#162036]/60"
                          }`}
                        >
                          <td className="px-3 py-2.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedFolderKey(folder.folderKey);
                                setActiveTab("materials");
                                setPage(1);
                              }}
                              className="inline-flex items-center gap-2 text-left hover:text-[#7A38E5] cursor-pointer dark:hover:text-[#29D8F5]"
                            >
                              <FolderOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                              <span>{folder.subjectName}</span>
                            </button>
                          </td>
                          <td className="px-3 py-2.5 text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                            {folder.className} · {folder.sectionName}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="rounded-full bg-[#F0EBFE] px-2 py-0.5 text-[10px] font-extrabold text-[#5B21B6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                              {folder.resourceCount} files
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            {folder.latestUploadAt.slice(0, 10)}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Active
                            </span>
                          </td>
                          <td
                            className="px-3 py-2.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              aria-label="Open folder details"
                              onClick={() => {
                                setSelectedFolderKey(folder.folderKey);
                                setActiveTab("materials");
                                setPage(1);
                              }}
                              className="rounded-lg p-1 text-[#475569] hover:bg-white hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* RIGHT: Folder Details */}
          <aside className={`${CARD} p-4 xl:col-span-4 space-y-3.5`}>
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Folder Details
                </h2>
              </div>
            </div>

            {!selectedFolderDetail ? (
              <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                Select a folder to inspect its contents and open materials.
              </p>
            ) : (
              <div className="space-y-3.5">
                <div className={`${SUBTLE} flex flex-col items-center justify-center text-center py-4`}>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                    <FolderOpen className="h-6 w-6" />
                  </div>
                  <p className="mt-2.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedFolderDetail.className} — {selectedFolderDetail.subjectName}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {selectedFolderDetail.resourceCount} Files · Section {selectedFolderDetail.sectionName}
                  </p>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Class / Section</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedFolderDetail.className} ({selectedFolderDetail.sectionName})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Updated On</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedFolderDetail.latestUploadAt.slice(0, 10)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Status</span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Active
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolderKey(selectedFolderDetail.folderKey);
                      setActiveTab("materials");
                      setPage(1);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-xs hover:brightness-110 cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Open Folder</span>
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* UPLOAD HISTORY TAB: 3-column master-detail matching design */}
      {activeTab === "history" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
          {/* LEFT: Filter Uploads */}
          <aside className={`${CARD} p-4 xl:col-span-2 space-y-3`}>
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-2 dark:border-[#1E293B]">
              <Filter className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <h2 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Filter Uploads
              </h2>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Class
              </label>
              <select
                aria-label="History Class Filter"
                value={filterClass}
                onChange={(e) => {
                  setFilterClass(e.target.value);
                  setPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All Classes</option>
                {workspace.availableClasses.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Subject
              </label>
              <select
                aria-label="History Subject Filter"
                value={filterSubject}
                onChange={(e) => {
                  setFilterSubject(e.target.value);
                  setPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All Subjects</option>
                {workspace.availableSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                File Type
              </label>
              <select
                aria-label="History File Type Filter"
                value={filterType}
                onChange={(e) => {
                  setFilterType(e.target.value);
                  setPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All File Types</option>
                <option value="PDF">PDF</option>
                <option value="NOTES">Notes</option>
                <option value="WORKSHEET">Worksheet</option>
                <option value="PRESENTATION">Presentation</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Uploaded By
              </label>
              <select
                aria-label="History Uploader Filter"
                value={filterUploader}
                onChange={(e) => {
                  setFilterUploader(e.target.value);
                  setPage(1);
                }}
                className={INPUT}
              >
                <option value="ALL">All Users</option>
                {uploaderOptions.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => setPage(1)}
                className="w-full rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-2 text-xs font-bold text-white shadow-xs hover:brightness-110 cursor-pointer"
              >
                Apply Filters
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterClass("ALL");
                  setFilterSubject("ALL");
                  setFilterType("ALL");
                  setFilterUploader("ALL");
                  setSearchQuery("");
                  setPage(1);
                }}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
              >
                Reset
              </button>
            </div>
          </aside>

          {/* CENTER: Upload History Table */}
          <section className={`${CARD} p-3.5 xl:col-span-6 min-w-0 space-y-3`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Upload History ({filteredResources.length})
                </h2>
              </div>
              <div className="relative sm:w-56">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by title, subject or uploader..."
                  aria-label="Search upload history"
                  className={`${INPUT} pl-10 py-1.5`}
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[11px] font-bold text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                  <tr>
                    <th className="w-8 px-2.5 py-2.5">
                      <input
                        type="checkbox"
                        checked={allOnPageSelected}
                        onChange={toggleSelectAllOnPage}
                        aria-label="Select all uploads on page"
                        className="rounded border-[#CBD5E1] text-[#7A38E5]"
                      />
                    </th>
                    <th className="px-2.5 py-2.5">File Name</th>
                    <th className="px-2.5 py-2.5">Type</th>
                    <th className="px-2.5 py-2.5">Subject</th>
                    <th className="px-2.5 py-2.5">Size</th>
                    <th className="px-2.5 py-2.5">Uploaded By</th>
                    <th className="px-2.5 py-2.5">Status</th>
                    <th className="px-2.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {pagedResources.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No uploads match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    pagedResources.map((res) => (
                      <tr
                        key={res.id}
                        onClick={() => setSelectedResourceId(res.id)}
                        className={`cursor-pointer transition ${
                          selectedResource?.id === res.id
                            ? "bg-[#F6F2FF]/80 dark:bg-[#1D183D]/70"
                            : "hover:bg-[#F8FAFC] dark:hover:bg-[#162036]/60"
                        }`}
                      >
                        <td className="px-2.5 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(res.id)}
                            onChange={() => toggleSelectRow(res.id)}
                            aria-label={`Select ${res.title}`}
                            className="rounded border-[#CBD5E1] text-[#7A38E5]"
                          />
                        </td>
                        <td className="px-2.5 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          <span className="line-clamp-1">{res.fileName || res.title}</span>
                        </td>
                        <td className="px-2.5 py-2.5">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${TYPE_BADGE[res.resourceType]}`}>
                            {isYouTubeResource(res) ? "YouTube" : res.resourceType}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                          {res.subjectName}
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {formatFileSizeLabel(res.fileSizeBytes)}
                        </td>
                        <td className="px-2.5 py-2.5 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                          {res.uploadedByName}
                        </td>
                        <td className="px-2.5 py-2.5">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              res.status === "ACTIVE"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            }`}
                          >
                            {res.status === "ACTIVE" ? "Successful" : "Archived"}
                          </span>
                        </td>
                        <td
                          className="px-2.5 py-2.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            aria-label={`Inspect ${res.title}`}
                            onClick={() => setPreviewResource(res)}
                            className="rounded-lg p-1 text-[#475569] hover:bg-white hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 text-[11px] font-semibold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
              {workspace.canUpload ? (
                <div className="flex items-center gap-2">
                  <span>{selectedIds.length} Selected</span>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0 || busy}
                    onClick={() => void handleBulkDelete()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2 py-1 font-bold text-rose-600 disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <span>
                  {filteredResources.length === 0
                    ? "0 of 0"
                    : `${(safePage - 1) * pageSize + 1}–${Math.min(
                        safePage * pageSize,
                        filteredResources.length,
                      )} of ${filteredResources.length}`}
                </span>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous history page"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] disabled:opacity-40 cursor-pointer dark:border-[#334155]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-[#7A38E5] px-2 text-xs font-extrabold text-white">
                  {safePage}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next history page"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] disabled:opacity-40 cursor-pointer dark:border-[#334155]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>

          {/* RIGHT: Upload Details */}
          <aside className={`${CARD} p-4 xl:col-span-4 space-y-3.5`}>
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Upload Details
                </h2>
              </div>
            </div>

            {!selectedResource ? (
              <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                Select an upload record to inspect details, download, or re-upload.
              </p>
            ) : (
              <div className="space-y-3.5">
                <div className={`${SUBTLE} flex flex-col items-center justify-center text-center py-4`}>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                    <FileText className="h-6 w-6" />
                  </div>
                  <p className="mt-2.5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedResource.fileName || selectedResource.title}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {formatFileSizeLabel(selectedResource.fileSizeBytes)}
                  </p>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Subject</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedResource.subjectName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Class / Section</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedResource.className} ({selectedResource.sectionName})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Uploaded By</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedResource.uploadedByName} ({selectedResource.uploadedByRole})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Uploaded On</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedResource.uploadedAt.slice(0, 10)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Storage</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                      {selectedResource.storageKey ? "ImageKit (Compressed)" : "Study Materials"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
                  {selectedResource.storageKey ? (
                    <a
                      href={`/api/school/resources/${selectedResource.id}/download`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#4666E5]" />
                      <span>Download</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPreviewResource(selectedResource)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#4666E5]" />
                      <span>Preview</span>
                    </button>
                  )}

                  {workspace.canUpload && (
                    <button
                      type="button"
                      onClick={() => {
                        setTitle(selectedResource.title);
                        setResourceType(selectedResource.resourceType);
                        setClassName(selectedResource.className);
                        setSubjectName(selectedResource.subjectName);
                        setDescription(selectedResource.description ?? "");
                        setActiveTab("upload");
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      <UploadCloud className="h-3.5 w-3.5 text-[#7A38E5]" />
                      <span>Re-upload</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* STORAGE & USAGE TAB */}
      {activeTab === "storage" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Storage Overview Donut */}
            <div className={`${CARD} p-4 lg:col-span-4 space-y-4`}>
              <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
                <Database className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Storage Overview
                </h2>
              </div>

              <div className="flex justify-center py-2">
                <div
                  className="relative flex h-36 w-36 items-center justify-center rounded-full"
                  style={{
                    background: `conic-gradient(#7A38E5 0% ${Math.max(8, storageBreakdown.usedPct)}%, #E2E8F0 ${Math.max(8, storageBreakdown.usedPct)}% 100%)`,
                  }}
                >
                  <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-white text-center dark:bg-[#0F172A]">
                    <span className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatFileSizeLabel(storageBreakdown.totalBytes)}
                    </span>
                    <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      Used of 10.0 GB
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                {storageBreakdown.byType.map(([label, stats]) => {
                  const pct =
                    storageBreakdown.totalBytes > 0
                      ? Math.round((stats.bytes / storageBreakdown.totalBytes) * 1000) / 10
                      : 0;
                  return (
                    <div key={label} className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">{label}</span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatFileSizeLabel(stats.bytes)} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Storage Usage by Type + Top Subjects */}
            <div className="lg:col-span-4 space-y-4">
              <div className={`${CARD} p-4 space-y-3`}>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Storage Usage by Type
                </h2>
                <div className="space-y-2.5">
                  {storageBreakdown.byType.map(([label, stats]) => {
                    const pct =
                      storageBreakdown.totalBytes > 0
                        ? Math.round((stats.bytes / storageBreakdown.totalBytes) * 100)
                        : 0;
                    return (
                      <div key={label} className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold">
                          <span className="text-[#0F172A] dark:text-[#F8FAFC]">{label}</span>
                          <span className="text-[#475569] dark:text-[#94A3B8]">
                            {formatFileSizeLabel(stats.bytes)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className={`${CARD} p-4 space-y-3`}>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Top Subjects by Storage
                </h2>
                <div className="space-y-2">
                  {storageBreakdown.topSubjects.map(([subj, bytes]) => {
                    const pct =
                      storageBreakdown.totalBytes > 0
                        ? Math.round((bytes / storageBreakdown.totalBytes) * 100)
                        : 0;
                    return (
                      <div key={subj} className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold">
                          <span className="text-[#0F172A] dark:text-[#F8FAFC]">{subj}</span>
                          <span className="text-[#475569] dark:text-[#94A3B8]">
                            {formatFileSizeLabel(bytes)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#1FA2FF]"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Monthly Upload Trend + Top Classes */}
            <div className="lg:col-span-4 space-y-4">
              <div className={`${CARD} p-4 space-y-3`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Monthly Upload Trend
                  </h2>
                  <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Last 6 Months
                  </span>
                </div>
                {(() => {
                  const maxCount = Math.max(1, ...storageBreakdown.monthlyTrend.map((m) => m.count));
                  const pts = storageBreakdown.monthlyTrend
                    .map((m, idx) => {
                      const x = 16 + idx * 52;
                      const y = 92 - Math.round((m.count / maxCount) * 72);
                      return `${x},${y}`;
                    })
                    .join(" ");
                  return (
                    <div className="space-y-1.5">
                      <svg viewBox="0 0 300 110" className="w-full h-28 overflow-visible">
                        <polyline
                          fill="none"
                          stroke="#7A38E5"
                          strokeWidth="2.5"
                          points={pts}
                        />
                        {storageBreakdown.monthlyTrend.map((m, idx) => {
                          const x = 16 + idx * 52;
                          const y = 92 - Math.round((m.count / maxCount) * 72);
                          return (
                            <g key={m.label}>
                              <circle cx={x} cy={y} r="3.5" fill="#7A38E5" />
                              <text
                                x={x}
                                y="108"
                                textAnchor="middle"
                                className="fill-[#64748B] text-[9px] font-semibold dark:fill-[#94A3B8]"
                              >
                                {m.label}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  );
                })()}
              </div>

              <div className={`${CARD} p-4 space-y-3`}>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Top Classes by Storage
                </h2>
                <div className="space-y-2">
                  {storageBreakdown.topClasses.map(([cls, bytes]) => {
                    const pct =
                      storageBreakdown.totalBytes > 0
                        ? Math.round((bytes / storageBreakdown.totalBytes) * 100)
                        : 0;
                    return (
                      <div key={cls} className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold">
                          <span className="text-[#0F172A] dark:text-[#F8FAFC]">{cls}</span>
                          <span className="text-[#475569] dark:text-[#94A3B8]">
                            {formatFileSizeLabel(bytes)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#4666E5] to-[#1FA2FF]"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Storage Limit & Storage Actions */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className={`${CARD} p-4 flex flex-col justify-between gap-3`}>
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Storage Limit (ImageKit · Gzip Compressed)
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  You are using {formatFileSizeLabel(storageBreakdown.totalBytes)} of 10.0 GB ({storageBreakdown.usedPct}%).
                </p>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF]"
                  style={{ width: `${Math.max(2, storageBreakdown.usedPct)}%` }}
                />
              </div>
            </div>

            <div className={`${CARD} p-4 space-y-3`}>
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Storage Actions
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFilterStatus("ARCHIVED");
                    setActiveTab("history");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  <span>Clean Up Files</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("materials")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <Archive className="h-3.5 w-3.5 text-[#7A38E5]" />
                  <span>Archive Old Materials</span>
                </button>
                <button
                  type="button"
                  onClick={exportResourcesCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <Download className="h-3.5 w-3.5 text-[#4666E5]" />
                  <span>Download Report</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* UPLOAD MATERIAL TAB */}
      {activeTab === "upload" && workspace.canUpload && (
        <form onSubmit={handleUploadSubmit} className={`${CARD} p-4 space-y-4`}>
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Add / Upload Study Material
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Files are automatically compressed before uploading to ImageKit storage.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("materials")}
              className="rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
            >
              Back to Materials
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="resource-title"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Resource Title
              </label>
              <input
                id="resource-title"
                aria-label="Resource Title"
                type="text"
                required
                minLength={2}
                maxLength={180}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Algebra Chapter Notes"
                className={INPUT}
              />
            </div>

            <div>
              <label
                htmlFor="resource-type"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Resource Type
              </label>
              <select
                id="resource-type"
                aria-label="Resource Type"
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value as StudyResourceType)}
                className={INPUT}
              >
                <option value="PDF">PDF Document</option>
                <option value="NOTES">Study Notes</option>
                <option value="WORKSHEET">Worksheet</option>
                <option value="PRESENTATION">Presentation (PPT/PPTX)</option>
                <option value="VIDEO">Video Lesson (MP4)</option>
                <option value="ARCHIVE">Archive Pack (ZIP)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="resource-class"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Class
              </label>
              <select
                id="resource-class"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className={INPUT}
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
                htmlFor="resource-subject"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Subject
              </label>
              <select
                id="resource-subject"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                className={INPUT}
              >
                {workspace.availableSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="resource-file"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Upload File (Auto-Compressed &amp; Stored in ImageKit)
              </label>
              <input
                id="resource-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.txt,.md,.pptx,.ppt,.docx,.doc"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className={INPUT}
              />
            </div>

            <div>
              <label
                htmlFor="resource-external-url"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Or YouTube / External Learning Link
              </label>
              <input
                id="resource-external-url"
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=..."
                className={INPUT}
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="resource-notes-text"
                className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Or Direct Study Notes Text
              </label>
              <textarea
                id="resource-notes-text"
                aria-label="Or Direct Study Notes Text"
                rows={4}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write study notes or summary instructions..."
                className={INPUT}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("materials")}
              className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busy ? "Compressing & Uploading..." : "Publish Study Material"}</span>
            </button>
          </div>
        </form>
      )}

      {/* PREVIEW MODAL */}
      {previewResource && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs dark:bg-black/70"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl space-y-4 dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {previewResource.title}
              </h2>
              <button
                type="button"
                onClick={() => setPreviewResource(null)}
                aria-label="Close preview"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className={`${SUBTLE} space-y-2 text-xs`}>
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {previewResource.subjectName} · {previewResource.className}
              </p>
              {previewResource.description && (
                <p className="text-[#475569] dark:text-[#94A3B8]">{previewResource.description}</p>
              )}
              {previewResource.noteContent && (
                <p className="whitespace-pre-wrap text-[#334155] dark:text-[#CBD5E1]">
                  {previewResource.noteContent}
                </p>
              )}
              {previewResource.externalUrl && (() => {
                const ytId = extractYouTubeId(previewResource.externalUrl);
                return ytId ? (
                  <div className="space-y-2">
                    <div className="aspect-video w-full overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-[#334155]">
                      <iframe
                        src={`https://www.youtube.com/embed/${ytId}`}
                        title={previewResource.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="h-full w-full"
                      />
                    </div>
                    <a
                      href={previewResource.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-bold text-[#4666E5] hover:underline dark:text-[#29D8F5]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open on YouTube
                    </a>
                  </div>
                ) : (
                  <a
                    href={previewResource.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold text-[#4666E5] hover:underline dark:text-[#29D8F5]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open External Resource
                  </a>
                );
              })()}
            </div>
            <div className="flex justify-end gap-2">
              {previewResource.storageKey && (
                <a
                  href={`/api/school/resources/${previewResource.id}/download`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              )}
              <button
                type="button"
                onClick={() => setPreviewResource(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editingResource && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs dark:bg-black/70"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await runResourceAction(
                {
                  action: "UPDATE_RESOURCE",
                  resourceId: editingResource.id,
                  title: editingResource.title,
                  description: editingResource.description,
                  resourceType: editingResource.resourceType,
                  className: editingResource.className,
                  sectionName: editingResource.sectionName,
                  subjectName: editingResource.subjectName,
                  folderName: editingResource.folderName,
                },
                "Material updated.",
              );
              if (ok) setEditingResource(null);
            }}
            className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl space-y-3 dark:border-[#334155] dark:bg-[#0F172A]"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2 dark:border-[#1E293B]">
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Edit Study Material
              </h2>
              <button
                type="button"
                onClick={() => setEditingResource(null)}
                className="rounded-lg p-1 text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Title
              </label>
              <input
                type="text"
                required
                value={editingResource.title}
                onChange={(e) =>
                  setEditingResource((prev) => (prev ? { ...prev, title: e.target.value } : null))
                }
                className={INPUT}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Subject
              </label>
              <select
                value={editingResource.subjectName}
                onChange={(e) =>
                  setEditingResource((prev) =>
                    prev ? { ...prev, subjectName: e.target.value } : null,
                  )
                }
                className={INPUT}
              >
                {workspace.availableSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingResource(null)}
                className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
