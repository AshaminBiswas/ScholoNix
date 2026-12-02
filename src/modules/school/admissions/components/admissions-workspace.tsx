"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  Download,
  FolderOpen,
  GraduationCap,
  Headset,
  History,
  Home,
  IdCard,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import {
  SchoolWorkspaceShell,
  buildSchoolRoute,
  type SchoolShellSchool,
  type SchoolShellUser,
} from "@/modules/school/components/school-workspace-shell";
import {
  DEFAULT_ENQUIRY_SOURCES,
  type AdmissionApplicationRecord,
  type AdmissionApplicationStatusType,
  type AdmissionDocumentType,
  type AdmissionEnquiryRecord,
  type AdmissionsOverviewData,
  type AdmissionsOverviewFilters,
  type AdmissionsTab,
  type DocumentVerificationStatusType,
} from "@/modules/school/admissions/types";
import type { StudentRecord, StudentWorkspaceSnapshot } from "@/modules/students/types";
import { StudentIdCardsModal } from "@/modules/students/components/student-modals";
import { ApplicationsManagementView } from "./applications-management-view";
import { EnquiriesWorkspace } from "./enquiries/enquiries-workspace";
import {
  AdmissionSettingsPanel,
  type AdmissionSettingsSavePayload,
} from "./admission-settings-panel";
import { ApplicationFormWizard } from "./application-form/application-form-wizard";
import { AdmittedDocumentsTab } from "./admitted/admitted-documents-tab";
import { ApplicationDetailModal, NewEnquiryModal } from "./admissions-modals";
import { SisUnifiedStudentView } from "./sis-unified-student-view";
import { SisArchiveAndHistoryTab, SisIdCardGenerationTab } from "./sis-sub-views";
import {
  buildFallbackStudentSettings,
  uploadAdmittedStudentDocument,
  verifyAllStudentChecklistDocs,
} from "../utils/admitted-api";
import {
  resolveEffectiveTenantEntitlements,
  type EffectiveTenantEntitlements,
} from "@/modules/platform/feature-engine";

interface AdmissionsWorkspaceProps {
  school: SchoolShellSchool;
  user: SchoolShellUser;
  initialData: AdmissionsOverviewData;
  initialTab: AdmissionsTab;
  initialStudentSnapshot?: StudentWorkspaceSnapshot | null;
  entitlements?: EffectiveTenantEntitlements;
}

const VALID_TABS = new Set<AdmissionsTab>([
  "overview",
  "enquiries",
  "new-admission",
  "applications",
  "id-cards",
  "archive",
  "documents",
  "admitted",
  "settings",
]);

const TAB_BREADCRUMB_LABELS: Record<AdmissionsTab, string> = {
  overview: "Student Information",
  enquiries: "Admission Enquiries",
  "new-admission": "New Admission",
  applications: "Admission Checklist",
  "id-cards": "ID Card Generation",
  archive: "Student Archive & History",
  admitted: "Student Archive & History",
  documents: "Document Repository",
  settings: "Admission Settings",
};

function buildFilterQueryString(filters: AdmissionsOverviewFilters, schoolSlug: string): string {
  const sp = new URLSearchParams();
  sp.set("schoolSlug", schoolSlug);
  if (filters.academicYear) sp.set("academicYear", filters.academicYear);
  if (filters.grade) sp.set("grade", filters.grade);
  if (filters.status) sp.set("status", filters.status);
  if (filters.verificationStatus) sp.set("verificationStatus", filters.verificationStatus);
  if (filters.datePreset) sp.set("datePreset", filters.datePreset);
  if (filters.datePreset === "custom") {
    if (filters.from) sp.set("from", filters.from);
    if (filters.to) sp.set("to", filters.to);
  }
  if (filters.granularity) sp.set("granularity", filters.granularity);
  if (filters.search) sp.set("search", filters.search);
  sp.set("page", String(filters.page));
  sp.set("pageSize", String(filters.pageSize));
  return sp.toString();
}

export function AdmissionsWorkspace({
  school,
  user,
  initialData,
  initialTab,
  initialStudentSnapshot = null,
  entitlements,
}: AdmissionsWorkspaceProps) {
  const [data, setData] = useState<AdmissionsOverviewData>(initialData);
  const [activeTab, setActiveTab] = useState<AdmissionsTab>(initialTab);
  const [filters, setFilters] = useState<AdmissionsOverviewFilters>(initialData.filters);
  const [searchInput, setSearchInput] = useState(initialData.filters.search);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [newEnqOpen, setNewEnqOpen] = useState(false);
  const [inspectApp, setInspectApp] = useState<AdmissionApplicationRecord | null>(null);
  const [editingApp, setEditingApp] = useState<AdmissionApplicationRecord | null>(null);
  const [searchFocusNonce, setSearchFocusNonce] = useState(0);
  const [idCardModalStudents, setIdCardModalStudents] = useState<StudentRecord[] | null>(null);

  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const filtersRef = useRef<AdmissionsOverviewFilters>(initialData.filters);
  const clientQueryCacheRef = useRef<Map<string, AdmissionsOverviewData>>(new Map());
  const activeFetchAbortRef = useRef<AbortController | null>(null);

  const effectiveEntitlements = useMemo(
    () =>
      entitlements ??
      resolveEffectiveTenantEntitlements({
        planTier: "ESSENTIAL",
        planCode: "essential",
        planName: "Essential",
      }),
    [entitlements],
  );

  const applyOverviewSnapshot = useCallback((nextData: AdmissionsOverviewData) => {
    setData(nextData);
  }, []);

  useEffect(() => {
    const initialQs = buildFilterQueryString(initialData.filters, school.slug);
    clientQueryCacheRef.current.set(initialQs, initialData);
  }, [initialData, school.slug]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const handlePopState = () => {
      const tabParam = new URLSearchParams(window.location.search).get("tab") as AdmissionsTab | null;
      if (tabParam && VALID_TABS.has(tabParam)) {
        setActiveTab(tabParam);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const fetchOverview = useCallback(
    async (
      nextFilters: AdmissionsOverviewFilters,
      options?: { bypassClientCache?: boolean },
    ) => {
      const qs = buildFilterQueryString(nextFilters, school.slug);

      if (options?.bypassClientCache) {
        clientQueryCacheRef.current.clear();
      } else {
        const cached = clientQueryCacheRef.current.get(qs);
        if (cached) {
          activeFetchAbortRef.current?.abort();
          activeFetchAbortRef.current = null;
          applyOverviewSnapshot(cached);
          return;
        }
      }

      activeFetchAbortRef.current?.abort();
      const controller = new AbortController();
      activeFetchAbortRef.current = controller;

      try {
        const res = await fetch(`/api/school/admissions/overview?${qs}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json?.error?.message || "Failed to refresh admissions data.");
        }
        if (clientQueryCacheRef.current.size >= 60) {
          const oldestKey = clientQueryCacheRef.current.keys().next().value;
          if (oldestKey) clientQueryCacheRef.current.delete(oldestKey);
        }
        clientQueryCacheRef.current.set(qs, json.data);
        applyOverviewSnapshot(json.data);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setFeedbackBanner({
          type: "error",
          text: err instanceof Error ? err.message : "Unable to load admissions data.",
        });
      } finally {
        if (activeFetchAbortRef.current === controller) {
          activeFetchAbortRef.current = null;
        }
      }
    },
    [school.slug, applyOverviewSnapshot],
  );

  const applyFilterUpdate = useCallback(
    (patch: Partial<AdmissionsOverviewFilters>) => {
      const prev = filtersRef.current;
      const next: AdmissionsOverviewFilters = {
        ...prev,
        ...patch,
        page: patch.page !== undefined ? patch.page : 1,
      };
      filtersRef.current = next;
      setFilters(next);
      if (patch.datePreset === "custom" && !next.from && !next.to) {
        if (prev.datePreset !== "all" && prev.datePreset !== "custom") {
          void fetchOverview({ ...next, datePreset: "all" });
        }
        return;
      }
      void fetchOverview(next);
    },
    [fetchOverview],
  );

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      applyFilterUpdate({ search: value, page: 1 });
    }, 220);
  };

  const handleSearchSubmit = useCallback(
    (value: string) => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      setSearchInput(value);
      applyFilterUpdate({ search: value, page: 1 });
    },
    [applyFilterUpdate],
  );

  const handleResetFilters = useCallback(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    setSearchInput("");
    const resetFilters: AdmissionsOverviewFilters = {
      academicYear: data.settings.currentAcademicYear || "all",
      grade: "all",
      status: "all",
      verificationStatus: "all",
      datePreset: "all",
      from: "",
      to: "",
      granularity: filtersRef.current.granularity,
      search: "",
      page: 1,
      pageSize: filtersRef.current.pageSize,
    };
    filtersRef.current = resetFilters;
    setFilters(resetFilters);
    void fetchOverview(resetFilters);
  }, [data.settings.currentAcademicYear, fetchOverview]);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      activeFetchAbortRef.current?.abort();
    };
  }, []);

  const showToast = (type: "success" | "error", text: string) => {
    setFeedbackBanner({ type, text });
  };

  const handleTabSelect = useCallback((tab: AdmissionsTab) => {
    setActiveTab(tab);
    if (tab !== "applications" && tab !== "new-admission") {
      setEditingApp(null);
    }
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState(window.history.state, "", url.toString());
    }
  }, []);

  const handleStartEditApplication = useCallback(
    (app: AdmissionApplicationRecord) => {
      setInspectApp(null);
      setEditingApp(app);
      handleTabSelect("applications");
    },
    [handleTabSelect],
  );

  const handleOpenGlobalSearch = useCallback(() => {
    handleTabSelect("applications");
    setSearchFocusNonce((n) => n + 1);
  }, [handleTabSelect]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        handleOpenGlobalSearch();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleOpenGlobalSearch]);

  const handleDownloadReport = () => {
    const qs = buildFilterQueryString(filters, school.slug);
    window.location.assign(`/api/school/admissions/export?${qs}`);
  };

  const handleDownloadImportTemplate = () => {
    const templateCsv = [
      "Student Name,Grade Applied,Academic Year,Guardian Name,Guardian Phone,Guardian Email,Gender,Date of Birth,Previous School,Status",
      `Synthetic Applicant,Class I,${data.settings.currentAcademicYear || "2026 – 2027"},Synthetic Guardian,+919000000001,guardian@example.com,Male,2019-05-12,Example Prep School,UNDER_REVIEW`,
    ].join("\n");
    const blob = new Blob([templateCsv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "admissions-import-template.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleBulkUpdateApplications = async (
    applicationIds: string[],
    payload: {
      status?: AdmissionApplicationStatusType;
      verificationStatus?: DocumentVerificationStatusType;
    },
  ) => {
    const res = await fetch(
      `/api/school/admissions/applications/bulk?schoolSlug=${encodeURIComponent(school.slug)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationIds, ...payload }),
      },
    );
    const json = await res.json();
    if (!res.ok || !json.success) {
      const msg = json?.error?.message || "Unable to bulk update applications.";
      showToast("error", msg);
      throw new Error(msg);
    }
    showToast(
      "success",
      `Updated ${json.updatedCount} selected application${json.updatedCount === 1 ? "" : "s"}.`,
    );
    await fetchOverview(filters, { bypassClientCache: true });
  };

  const handleCreateApplication = async (
    payload: Record<string, unknown>,
  ): Promise<AdmissionApplicationRecord> => {
    const res = await fetch(
      `/api/school/admissions/applications?schoolSlug=${encodeURIComponent(school.slug)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json?.error?.message || "Unable to create application.");
    }
    showToast(
      "success",
      json.application?.isDraft
        ? `Draft ${json.application.applicationCode} saved for ${json.application.studentName}.`
        : `Application ${json.application.applicationCode} submitted for ${json.application.studentName}${json.application.studentIdNumber ? ` · Student ID: ${json.application.studentIdNumber}` : ""}.`,
    );
    await fetchOverview(filters, { bypassClientCache: true });
    return json.application as AdmissionApplicationRecord;
  };

  const handleQuickUpdateApplication = async (
    applicationId: string,
    payload: Record<string, unknown>,
  ): Promise<AdmissionApplicationRecord> => {
    const res = await fetch(
      `/api/school/admissions/applications/${encodeURIComponent(applicationId)}?schoolSlug=${encodeURIComponent(school.slug)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const json = await res.json();
    if (!res.ok || !json.success) {
      const msg = json?.error?.message || "Unable to update application.";
      showToast("error", msg);
      throw new Error(msg);
    }
    showToast(
      "success",
      json.application?.isDraft
        ? `Updated draft ${json.application.applicationCode}.`
        : `Updated ${json.application.studentName} (${json.application.applicationCode}${json.application.studentIdNumber ? ` · ${json.application.studentIdNumber}` : ""}).`,
    );
    await fetchOverview(filters, { bypassClientCache: true });
    return json.application as AdmissionApplicationRecord;
  };

  const handleCreateEnquiry = async (
    payload: Record<string, unknown>,
  ): Promise<AdmissionEnquiryRecord> => {
    const res = await fetch(
      `/api/school/admissions/enquiries?schoolSlug=${encodeURIComponent(school.slug)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json?.error?.message || "Unable to save enquiry.");
    }
    showToast("success", `Logged enquiry ${json.enquiry.enquiryCode} for ${json.enquiry.studentName}.`);
    await fetchOverview(filters, { bypassClientCache: true });
    return json.enquiry as AdmissionEnquiryRecord;
  };

  const handleEnquiryAction = async (
    enquiryId: string,
    payload: Record<string, unknown>,
  ) => {
    const res = await fetch(
      `/api/school/admissions/enquiries/${encodeURIComponent(enquiryId)}?schoolSlug=${encodeURIComponent(school.slug)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const json = await res.json();
    if (!res.ok || !json.success) {
      showToast("error", json?.error?.message || "Enquiry action failed.");
      return;
    }
    if (json.application) {
      showToast(
        "success",
        `Converted enquiry to application ${json.application.applicationCode} for ${json.application.studentName}.`,
      );
    } else {
      showToast("success", `Enquiry ${json.enquiry.enquiryCode} updated.`);
    }
    await fetchOverview(filters, { bypassClientCache: true });
  };

  const handleSaveSettings = async (payload: AdmissionSettingsSavePayload) => {
    const res = await fetch(
      `/api/school/admissions/settings?schoolSlug=${encodeURIComponent(school.slug)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const json = await res.json();
    if (!res.ok || !json.success) {
      const message = json?.error?.message || "Unable to update settings.";
      showToast("error", message);
      throw new Error(message);
    }
    showToast("success", "Admission settings saved.");
    await fetchOverview(filters, { bypassClientCache: true });
  };

  const handleUploadRepoDoc = async (
    applicationId: string,
    docType: AdmissionDocumentType,
    file: File,
  ) => {
    const pool = [...data.admittedStudents, ...data.applications];
    await uploadAdmittedStudentDocument({
      schoolSlug: school.slug,
      applicationId,
      docType,
      file,
      existingRecord: pool.find((s) => s.id === applicationId),
    });
    showToast("success", "Document uploaded and attached to student record.");
    await fetchOverview(filters, { bypassClientCache: true });
  };

  const handleVerifyRepoDocs = async (stu: AdmissionApplicationRecord) => {
    try {
      await verifyAllStudentChecklistDocs({ schoolSlug: school.slug, student: stu });
      showToast("success", `Verified documents for ${stu.studentName}.`);
      await fetchOverview(filters, { bypassClientCache: true });
    } catch {
      showToast("error", "Unable to verify documents.");
    }
  };

  const totalUsedSeats =
    initialStudentSnapshot?.students.length ?? data.admittedStudents.length ?? 0;

  const primaryTabPills: Array<{
    tab: AdmissionsTab;
    label: string;
    Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  }> = [
    { tab: "overview", label: "Student List", Icon: Users },
    { tab: "enquiries", label: "Admission Enquiries", Icon: Headset },
    { tab: "new-admission", label: "New Admission", Icon: UserPlus },
    { tab: "applications", label: "Admission Checklist", Icon: CheckSquare },
  ];

  return (
    <SchoolWorkspaceShell
      school={school}
      user={user}
      activeNav="admissions"
      activeAdmissionsTab={activeTab}
      onSelectAdmissionsTab={handleTabSelect}
      entitlements={effectiveEntitlements}
      academicSessionLabel={data.settings.currentAcademicYear}
      noticeCount={data.reminders.length}
      onOpenSearch={handleOpenGlobalSearch}
    >
      {/* Unified Breadcrumb & SIS Header (shown on all tabs except Enquiries/Settings which render dedicated headers) */}
      {activeTab !== "settings" && (
        <div className="space-y-2.5">
          {/* Compact Breadcrumb + Starter Plan Quota Chip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1 text-[11px] font-medium text-[#76799C] dark:text-[#9DA6CC]"
            >
              <Link
                href={buildSchoolRoute(school.slug)}
                className="inline-flex items-center gap-1 hover:text-[#663CF6] dark:hover:text-[#C4B5FD]"
              >
                <Home className="h-3 w-3" aria-hidden="true" />
                <span>Home</span>
              </Link>
              <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
              <button
                type="button"
                onClick={() => handleTabSelect("overview")}
                className="hover:text-[#663CF6] cursor-pointer dark:hover:text-[#C4B5FD]"
              >
                Admissions
              </button>
              <ChevronRight className="h-3 w-3 opacity-60" aria-hidden="true" />
              <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                {TAB_BREADCRUMB_LABELS[activeTab]}
              </span>
            </nav>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-[#F5F2FF] px-2.5 py-0.5 text-[10.5px] font-bold text-[#5B21B6] dark:border-[#3B2E73] dark:bg-[#221A46] dark:text-[#C4B5FD]">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>
                {effectiveEntitlements.planName === "Essential"
                  ? "Starter (Essential) Plan"
                  : `${effectiveEntitlements.planName} Plan`}{" "}
                · {totalUsedSeats.toLocaleString("en-IN")} /{" "}
                {effectiveEntitlements.limits.maxStudents.toLocaleString("en-IN")} Seats
              </span>
            </span>
          </div>

          {activeTab !== "enquiries" && (
            <>
              {/* Main SIS Page Title Row */}
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DDD6FE] bg-[#EDE7FF] text-[#663CF6] dark:border-[#3B2E73] dark:bg-[#221A46] dark:text-[#C4B5FD]">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h1 className="text-lg sm:text-xl font-extrabold leading-tight tracking-tight text-[#08093B] dark:text-[#F3F5FF]">
                    Student Information System
                  </h1>
                  <p className="text-[11px] sm:text-xs font-medium text-[#4D5072] dark:text-[#9DA6CC]">
                    Manage students, admissions, profiles, documents, and related records in one place.
                  </p>
                </div>
              </div>

              {/* Pill Tab Navigation Strip + Right Quick Utilities */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Student information workflows"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap pb-0.5"
            >
              {primaryTabPills.map(({ tab, label, Icon }) => {
                const isActive = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => handleTabSelect(tab)}
                    aria-pressed={isActive}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-bold transition-all active:scale-[0.98] motion-reduce:transition-none cursor-pointer ${
                      isActive
                        ? "bg-gradient-to-r from-[#7C3AED] via-[#663CF6] to-[#4F27E8] text-white shadow-[0_4px_12px_rgba(102,60,246,0.28)]"
                        : "border border-[#D6DBF0] bg-white/95 text-[#08093B] hover:border-[#7C3AED] hover:text-[#663CF6] dark:border-[#2E345B] dark:bg-[#141731] dark:text-[#F3F5FF] dark:hover:border-[#8B5CF6]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden={true} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleTabSelect("id-cards")}
                aria-pressed={activeTab === "id-cards"}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-bold transition active:scale-[0.98] cursor-pointer ${
                  activeTab === "id-cards"
                    ? "border-[#663CF6] bg-[#EDE7FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#251D4A] dark:text-[#E5DCFF]"
                    : "border-[#D6DBF0] bg-white/95 text-[#08093B] hover:border-[#663CF6] dark:border-[#2E345B] dark:bg-[#141731] dark:text-[#F3F5FF]"
                }`}
              >
                <IdCard className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
                <span>ID Cards</span>
              </button>

              <button
                type="button"
                onClick={() => handleTabSelect("archive")}
                aria-pressed={activeTab === "archive" || activeTab === "admitted"}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-bold transition active:scale-[0.98] cursor-pointer ${
                  activeTab === "archive" || activeTab === "admitted"
                    ? "border-[#663CF6] bg-[#EDE7FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#251D4A] dark:text-[#E5DCFF]"
                    : "border-[#D6DBF0] bg-white/95 text-[#08093B] hover:border-[#663CF6] dark:border-[#2E345B] dark:bg-[#141731] dark:text-[#F3F5FF]"
                }`}
              >
                <History className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
                <span>History</span>
              </button>

              <button
                type="button"
                onClick={() => handleTabSelect("documents")}
                aria-pressed={activeTab === "documents"}
                title="Document Repository"
                aria-label="Document Repository"
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-bold transition active:scale-[0.98] cursor-pointer ${
                  activeTab === "documents"
                    ? "border-[#663CF6] bg-[#EDE7FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#251D4A] dark:text-[#E5DCFF]"
                    : "border-[#D6DBF0] bg-white/95 text-[#08093B] hover:border-[#663CF6] dark:border-[#2E345B] dark:bg-[#141731] dark:text-[#F3F5FF]"
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
                <span className="hidden md:inline">Documents</span>
              </button>

              {data.permissions.canExport && (
                <button
                  id="admissions-download-report-btn"
                  type="button"
                  onClick={handleDownloadReport}
                  title="Download CSV Report"
                  aria-label="Download Report"
                  className="inline-flex items-center gap-1 rounded-xl border border-[#D6DBF0] bg-white/95 px-2.5 py-1.5 text-[11.5px] font-bold text-[#08093B] hover:border-[#663CF6] active:scale-[0.98] transition cursor-pointer dark:border-[#2E345B] dark:bg-[#141731] dark:text-[#F3F5FF]"
                >
                  <Download className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
                  <span className="hidden xl:inline">Export</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleTabSelect("settings")}
                title="Admission Settings"
                aria-label="Open Admission Settings"
                className="inline-flex items-center justify-center rounded-xl border border-[#D6DBF0] bg-white/95 p-1.5 text-[#4D5072] hover:border-[#663CF6] hover:text-[#663CF6] transition cursor-pointer dark:border-[#2E345B] dark:bg-[#141731] dark:text-[#9DA6CC]"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
            </>
          )}
        </div>
      )}

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          role={feedbackBanner.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
            feedbackBanner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-[11px] font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1 (DEFAULT): Unified Student List & Combined Roster */}
      {activeTab === "overview" && (
        <SisUnifiedStudentView
          schoolSlug={school.slug}
          admissionsData={data}
          studentSnapshot={initialStudentSnapshot}
          growthPct={data.kpis.totalApplications.deltaPercent}
          onInspectApplication={(app, mode = "view") => {
            if (mode === "edit") handleStartEditApplication(app);
            else setInspectApp(app);
          }}
          onSelectStudentIdCards={(studentsForCards) =>
            setIdCardModalStudents(studentsForCards)
          }
          onOpenQuickTab={(target) => handleTabSelect(target)}
          onExportCsv={data.permissions.canExport ? handleDownloadReport : undefined}
        />
      )}

      {/* TAB 2: Admission Enquiries */}
      {activeTab === "enquiries" && (
        <EnquiriesWorkspace
          schoolName={school.name}
          schoolSlug={school.slug}
          enquiries={data.enquiries}
          sources={
            data.enquirySources && data.enquirySources.length > 0
              ? data.enquirySources
              : DEFAULT_ENQUIRY_SOURCES.map((d, idx) => ({
                  id: `default-${idx}`,
                  schoolId: school.id,
                  name: d.name,
                  description: d.description,
                  isActive: true,
                  colorToken: d.colorToken,
                  createdAt: new Date(0).toISOString(),
                  updatedAt: new Date(0).toISOString(),
                }))
          }
          followUps={data.enquiryFollowUps ?? []}
          applications={data.applications}
          availableAcademicYears={data.availableAcademicYears}
          availableGrades={data.availableGrades}
          currentAcademicYear={data.settings.currentAcademicYear}
          staffOptions={data.staffOptions ?? []}
          canWrite={data.permissions.canWrite}
          canExport={data.permissions.canExport}
          onRefreshOverview={() => fetchOverview(filters, { bypassClientCache: true })}
          onCreateEnquiry={handleCreateEnquiry}
          onUpdateOrConvertEnquiry={handleEnquiryAction}
        />
      )}

      {/* TAB 3: New Admission Wizard */}
      {activeTab === "new-admission" && (
        <ApplicationFormWizard
          schoolName={school.name}
          schoolSlug={school.slug}
          schoolContactEmail={school.contactEmail}
          schoolContactPhone={school.contactPhone}
          availableGrades={data.availableGrades}
          availableAcademicYears={data.availableAcademicYears}
          defaultAcademicYear={data.settings.currentAcademicYear}
          drafts={data.applications.filter((a) => a.isDraft)}
          editingApplication={editingApp}
          canWrite={data.permissions.canWrite}
          onViewApplications={() => handleTabSelect("applications")}
          onCreateApplication={handleCreateApplication}
          onUpdateApplication={handleQuickUpdateApplication}
        />
      )}

      {/* TAB 4: Admission Checklist & Applications Review */}
      {activeTab === "applications" && (
        <ApplicationsManagementView
          schoolName={school.name}
          schoolSlug={school.slug}
          schoolContactEmail={school.contactEmail}
          schoolContactPhone={school.contactPhone}
          data={data}
          filters={filters}
          searchInput={searchInput}
          searchFocusNonce={searchFocusNonce}
          editingApplication={editingApp}
          onClearEditingApplication={() => setEditingApp(null)}
          onSearchChange={handleSearchChange}
          onSearchSubmit={handleSearchSubmit}
          onApplyFilterUpdate={applyFilterUpdate}
          onResetFilters={handleResetFilters}
          onInspectApplication={(app, mode = "view") => {
            if (mode === "edit") handleStartEditApplication(app);
            else setInspectApp(app);
          }}
          onQuickUpdateApplication={handleQuickUpdateApplication}
          onBulkUpdateApplications={handleBulkUpdateApplications}
          onCreateApplication={handleCreateApplication}
          onUpdateApplication={handleQuickUpdateApplication}
          onDownloadReport={handleDownloadReport}
          onDownloadImportTemplate={handleDownloadImportTemplate}
        />
      )}

      {/* TAB 5: ID Card Generation Studio */}
      {activeTab === "id-cards" && (
        <SisIdCardGenerationTab
          schoolName={school.name}
          admissionsData={data}
          studentSnapshot={initialStudentSnapshot}
        />
      )}

      {/* TAB 6 / ALIAS: Student Archive, History & Admitted Cohort */}
      {(activeTab === "archive" || activeTab === "admitted") && (
        <SisArchiveAndHistoryTab
          schoolName={school.name}
          schoolSlug={school.slug}
          admissionsData={data}
          studentSnapshot={initialStudentSnapshot}
          activities={data.activities}
          onRefreshOverview={() => fetchOverview(filters, { bypassClientCache: true })}
          onViewStudent={(stu) => setInspectApp(stu)}
          onEditStudent={handleStartEditApplication}
          onShowToast={showToast}
        />
      )}

      {/* TAB 7: Document Repository */}
      {activeTab === "documents" && (
        <AdmittedDocumentsTab
          schoolSlug={school.slug}
          students={[...data.admittedStudents, ...data.applications]}
          settings={data.settings}
          activities={data.activities}
          canWrite={data.permissions.canWrite}
          canVerify={data.permissions.canVerify}
          canExport={data.permissions.canExport}
          onViewStudent={(stu) => setInspectApp(stu)}
          onUploadDocument={handleUploadRepoDoc}
          onMarkStudentDocsVerified={handleVerifyRepoDocs}
          onExportDocumentsCsv={handleDownloadReport}
        />
      )}

      {/* TAB 8: Admission Settings */}
      {activeTab === "settings" && (
        <AdmissionSettingsPanel
          schoolName={school.name}
          settings={data.settings}
          canManageSettings={data.permissions.canManageSettings}
          onSaveSettings={handleSaveSettings}
        />
      )}

      {/* Modals (Mounted only when open) */}
      <NewEnquiryModal
        open={newEnqOpen}
        onClose={() => setNewEnqOpen(false)}
        grades={data.availableGrades}
        defaultAcademicYear={data.settings.currentAcademicYear}
        academicYears={data.availableAcademicYears}
        onSubmit={async (payload) => {
          await handleCreateEnquiry(payload);
        }}
      />

      <ApplicationDetailModal
        application={inspectApp}
        schoolSlug={school.slug}
        onClose={() => setInspectApp(null)}
        onEditApplication={handleStartEditApplication}
        canWrite={data.permissions.canWrite}
        canVerify={data.permissions.canVerify}
        onSave={handleQuickUpdateApplication}
      />

      <StudentIdCardsModal
        students={idCardModalStudents}
        schoolName={school.name}
        settings={initialStudentSnapshot?.settings ?? buildFallbackStudentSettings(data.schoolId)}
        onClose={() => setIdCardModalStudents(null)}
      />
    </SchoolWorkspaceShell>
  );
}
