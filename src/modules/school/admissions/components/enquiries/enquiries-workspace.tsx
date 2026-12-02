"use client";

import React, { useCallback, useState } from "react";
import { Download, Headphones, Plus } from "lucide-react";
import type {
  AdmissionApplicationRecord,
  AdmissionEnquiryFollowUpRecord,
  AdmissionEnquiryRecord,
  AdmissionEnquirySourceRecord,
  AdmissionEnquiryStatusType,
  EnquiryDossierData,
  EnquiryFollowUpStatusValue,
  EnquiryFollowUpTypeValue,
  EnquiryNoteCategoryValue,
  SchoolStaffOption,
} from "@/modules/school/admissions/types";
import { EnquiriesOverviewTab } from "./enquiries-overview-tab";
import { EnquiriesListTab } from "./enquiries-list-tab";
import { EnquiriesFollowUpsTab } from "./enquiries-followups-tab";
import { EnquiriesSourcesTab } from "./enquiries-sources-tab";
import { EnquiriesReportsTab } from "./enquiries-reports-tab";
import { EnquiryFormPage } from "./enquiry-form-page";
import { EnquiryDetailView } from "./enquiry-detail-view";

export type EnquiriesSubView =
  | "overview"
  | "list"
  | "followups"
  | "sources"
  | "reports"
  | "create"
  | "edit"
  | "detail";

interface EnquiriesWorkspaceProps {
  schoolName: string;
  schoolSlug: string;
  enquiries: AdmissionEnquiryRecord[];
  sources: AdmissionEnquirySourceRecord[];
  followUps: AdmissionEnquiryFollowUpRecord[];
  applications: AdmissionApplicationRecord[];
  availableAcademicYears: string[];
  availableGrades: string[];
  currentAcademicYear: string;
  staffOptions: SchoolStaffOption[];
  canWrite: boolean;
  canExport: boolean;
  onRefreshOverview: () => Promise<void>;
  onCreateEnquiry: (payload: Record<string, unknown>) => Promise<AdmissionEnquiryRecord>;
  onUpdateOrConvertEnquiry: (
    enquiryId: string,
    payload: Record<string, unknown>,
  ) => Promise<void>;
}

export function EnquiriesWorkspace({
  schoolName,
  schoolSlug,
  enquiries,
  sources,
  followUps,
  applications,
  availableAcademicYears,
  availableGrades,
  currentAcademicYear,
  staffOptions,
  canWrite,
  canExport,
  onRefreshOverview,
  onCreateEnquiry,
  onUpdateOrConvertEnquiry,
}: EnquiriesWorkspaceProps) {
  const [view, setView] = useState<EnquiriesSubView>("list");
  const [editingEnquiry, setEditingEnquiry] = useState<AdmissionEnquiryRecord | null>(null);
  const [selectedDossier, setSelectedDossier] = useState<EnquiryDossierData | null>(null);
  const [loadingDossier, setLoadingDossier] = useState(false);

  const loadDossier = useCallback(
    async (enquiryId: string) => {
      setLoadingDossier(true);
      setView("detail");
      try {
        const res = await fetch(
          `/api/school/admissions/enquiries/${encodeURIComponent(
            enquiryId,
          )}?schoolSlug=${encodeURIComponent(schoolSlug)}`,
        );
        const body = (await res.json()) as { dossier?: EnquiryDossierData };
        if (res.ok && body.dossier) {
          setSelectedDossier(body.dossier);
        }
      } finally {
        setLoadingDossier(false);
      }
    },
    [schoolSlug],
  );

  const handleViewEnquiry = useCallback(
    (enquiry: AdmissionEnquiryRecord) => {
      void loadDossier(enquiry.id);
    },
    [loadDossier],
  );

  const handleViewEnquiryById = useCallback(
    (enquiryId: string) => {
      void loadDossier(enquiryId);
    },
    [loadDossier],
  );

  const handleEditEnquiry = useCallback((enquiry: AdmissionEnquiryRecord) => {
    setEditingEnquiry(enquiry);
    setView("edit");
  }, []);

  const handleExportCsv = useCallback(() => {
    window.location.href = `/api/school/admissions/enquiries/export?schoolSlug=${encodeURIComponent(
      schoolSlug,
    )}&academicYear=${encodeURIComponent(currentAcademicYear)}`;
  }, [schoolSlug, currentAcademicYear]);

  const handleConvertEnquiry = useCallback(
    async (enquiry: AdmissionEnquiryRecord) => {
      await onUpdateOrConvertEnquiry(enquiry.id, { action: "convert" });
      await onRefreshOverview();
      if (view === "detail" && selectedDossier?.enquiry.id === enquiry.id) {
        await loadDossier(enquiry.id);
      }
    },
    [onUpdateOrConvertEnquiry, onRefreshOverview, view, selectedDossier, loadDossier],
  );

  const handleUpdateEnquiryStatus = useCallback(
    async (enquiryId: string, status: AdmissionEnquiryStatusType) => {
      await onUpdateOrConvertEnquiry(enquiryId, { action: "update", status });
      await onRefreshOverview();
      if (view === "detail" && selectedDossier?.enquiry.id === enquiryId) {
        await loadDossier(enquiryId);
      }
    },
    [onUpdateOrConvertEnquiry, onRefreshOverview, view, selectedDossier, loadDossier],
  );

  const handleScheduleFollowUp = useCallback(
    async (
      enquiryId: string,
      payload: {
        followUpType: EnquiryFollowUpTypeValue;
        scheduledAt: string;
        assignedToUserId?: string | null;
        assignedToName?: string | null;
        notes: string;
      },
    ) => {
      const res = await fetch(
        `/api/school/admissions/enquiries/${encodeURIComponent(
          enquiryId,
        )}/follow-ups?schoolSlug=${encodeURIComponent(schoolSlug)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(err.error?.message || "Failed to schedule follow-up.");
      }
      await onRefreshOverview();
      if (view === "detail" && selectedDossier?.enquiry.id === enquiryId) {
        await loadDossier(enquiryId);
      }
    },
    [schoolSlug, onRefreshOverview, view, selectedDossier, loadDossier],
  );

  const handleUpdateFollowUpStatus = useCallback(
    async (
      enquiryId: string,
      followUpId: string,
      status: EnquiryFollowUpStatusValue,
    ) => {
      const res = await fetch(
        `/api/school/admissions/enquiries/${encodeURIComponent(
          enquiryId,
        )}/follow-ups?schoolSlug=${encodeURIComponent(schoolSlug)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ followUpId, status }),
        },
      );
      if (!res.ok) return;
      await onRefreshOverview();
      if (view === "detail" && selectedDossier?.enquiry.id === enquiryId) {
        await loadDossier(enquiryId);
      }
    },
    [schoolSlug, onRefreshOverview, view, selectedDossier, loadDossier],
  );

  const handleSendCommunication = useCallback(
    async (enquiryId: string, formData: FormData) => {
      const res = await fetch(
        `/api/school/admissions/enquiries/${encodeURIComponent(
          enquiryId,
        )}/communications?schoolSlug=${encodeURIComponent(schoolSlug)}`,
        {
          method: "POST",
          body: formData,
        },
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(err.error?.message || "Failed to send communication.");
      }
      await onRefreshOverview();
      await loadDossier(enquiryId);
    },
    [schoolSlug, onRefreshOverview, loadDossier],
  );

  const handleCreateNote = useCallback(
    async (
      enquiryId: string,
      payload: {
        category: EnquiryNoteCategoryValue;
        title: string;
        content: string;
      },
    ) => {
      const res = await fetch(
        `/api/school/admissions/enquiries/${encodeURIComponent(
          enquiryId,
        )}/notes?schoolSlug=${encodeURIComponent(schoolSlug)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok) return;
      await loadDossier(enquiryId);
    },
    [schoolSlug, loadDossier],
  );

  const handleUpdateNote = useCallback(
    async (
      enquiryId: string,
      payload: {
        noteId: string;
        category?: EnquiryNoteCategoryValue;
        title?: string;
        content?: string;
      },
    ) => {
      const res = await fetch(
        `/api/school/admissions/enquiries/${encodeURIComponent(
          enquiryId,
        )}/notes?schoolSlug=${encodeURIComponent(schoolSlug)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok) return;
      await loadDossier(enquiryId);
    },
    [schoolSlug, loadDossier],
  );

  const handleDeleteNote = useCallback(
    async (enquiryId: string, noteId: string) => {
      const res = await fetch(
        `/api/school/admissions/enquiries/${encodeURIComponent(
          enquiryId,
        )}/notes?noteId=${encodeURIComponent(noteId)}&schoolSlug=${encodeURIComponent(schoolSlug)}`,
        { method: "DELETE" },
      );
      if (!res.ok) return;
      await loadDossier(enquiryId);
    },
    [schoolSlug, loadDossier],
  );

  const handleCreateSource = useCallback(
    async (payload: {
      name: string;
      description: string;
      isActive: boolean;
      colorToken: "violet" | "sky" | "cyan" | "emerald" | "amber" | "indigo" | "rose";
    }) => {
      const res = await fetch(
        `/api/school/admissions/enquiries/sources?schoolSlug=${encodeURIComponent(schoolSlug)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(err.error?.message || "Failed to create source.");
      }
      await onRefreshOverview();
    },
    [schoolSlug, onRefreshOverview],
  );

  const handleUpdateSource = useCallback(
    async (payload: {
      id: string;
      name?: string;
      description?: string | null;
      isActive?: boolean;
    }) => {
      const res = await fetch(
        `/api/school/admissions/enquiries/sources?schoolSlug=${encodeURIComponent(schoolSlug)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (res.ok) await onRefreshOverview();
    },
    [schoolSlug, onRefreshOverview],
  );

  const handleDeleteSource = useCallback(
    async (sourceId: string) => {
      const res = await fetch(
        `/api/school/admissions/enquiries/sources?sourceId=${encodeURIComponent(
          sourceId,
        )}&schoolSlug=${encodeURIComponent(schoolSlug)}`,
        { method: "DELETE" },
      );
      if (res.ok) await onRefreshOverview();
    },
    [schoolSlug, onRefreshOverview],
  );

  if (view === "create" || view === "edit") {
    return (
      <EnquiryFormPage
        mode={view}
        initialEnquiry={view === "edit" ? editingEnquiry : null}
        sources={sources}
        availableGrades={availableGrades}
        availableAcademicYears={availableAcademicYears}
        currentAcademicYear={currentAcademicYear}
        staffOptions={staffOptions}
        onCancel={() => {
          setEditingEnquiry(null);
          setView("list");
        }}
        onSubmit={async ({ mode, enquiryId, data }) => {
          if (mode === "edit" && enquiryId) {
            await onUpdateOrConvertEnquiry(enquiryId, { action: "update", ...data });
          } else {
            await onCreateEnquiry(data);
          }
          await onRefreshOverview();
          setEditingEnquiry(null);
          setView("list");
        }}
      />
    );
  }

  if (view === "detail") {
    return (
      <EnquiryDetailView
        schoolSlug={schoolSlug}
        dossier={selectedDossier}
        loading={loadingDossier}
        canWrite={canWrite}
        onBack={() => setView("list")}
        onEditEnquiry={handleEditEnquiry}
        onConvertEnquiry={handleConvertEnquiry}
        onUpdateEnquiryStatus={handleUpdateEnquiryStatus}
        onCreateFollowUp={handleScheduleFollowUp}
        onUpdateFollowUp={handleUpdateFollowUpStatus}
        onSendCommunication={handleSendCommunication}
        onCreateNote={handleCreateNote}
        onUpdateNote={handleUpdateNote}
        onDeleteNote={handleDeleteNote}
      />
    );
  }

  const subTabs: Array<{ id: "list" | "overview" | "followups" | "sources" | "reports"; label: string }> = [
    { id: "list", label: "Enquiry List" },
    { id: "overview", label: "Analytics Overview" },
    { id: "followups", label: "Follow-ups" },
    { id: "sources", label: "Sources" },
    { id: "reports", label: "Reports" },
  ];

  return (
    <div className="space-y-3">
      {/* Top Admission Enquiries Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DDD6FE] bg-[#EDE7FF] text-[#663CF6] dark:border-[#3B2E73] dark:bg-[#221A46] dark:text-[#C4B5FD]">
            <Headphones className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold leading-tight tracking-tight text-[#08093B] dark:text-[#F3F5FF]">
              Admission Enquiries
            </h1>
            <p className="text-[11px] sm:text-xs font-medium text-[#4D5072] dark:text-[#9DA6CC]">
              Manage and track all student admission enquiries from inquiry to admission.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canExport && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white/95 px-3 py-1.5 text-[11.5px] font-bold text-[#08093B] transition hover:border-[#663CF6] hover:text-[#663CF6] active:scale-95 cursor-pointer dark:border-[#2E345B] dark:bg-[#141731] dark:text-[#F3F5FF]"
            >
              <Download className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
              <span>Export</span>
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={() => {
                setEditingEnquiry(null);
                setView("create");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] via-[#663CF6] to-[#4F27E8] px-3.5 py-2 text-xs font-bold text-white shadow-[0_4px_12px_rgba(102,60,246,0.28)] transition-all hover:brightness-105 active:scale-[0.98] motion-reduce:transition-none cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Enquiry</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact Secondary Workspace Mode Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {subTabs.map((tab) => {
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setView(tab.id)}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-[11.5px] font-bold transition-all active:scale-[0.98] cursor-pointer ${
                active
                  ? "border border-[#663CF6] bg-[#EDE7FF] text-[#5B21B6] dark:border-[#8B5CF6] dark:bg-[#251D4A] dark:text-[#E5DCFF]"
                  : "border border-[#D6DBF0] bg-white/95 text-[#4D5072] hover:border-[#7C3AED] hover:text-[#663CF6] dark:border-[#2E345B] dark:bg-[#141731] dark:text-[#9DA6CC]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {view === "list" && (
        <EnquiriesListTab
          enquiries={enquiries}
          sources={sources}
          availableAcademicYears={availableAcademicYears}
          availableGrades={availableGrades}
          currentAcademicYear={currentAcademicYear}
          canWrite={canWrite}
          canExport={canExport}
          onViewEnquiry={handleViewEnquiry}
          onEditEnquiry={handleEditEnquiry}
          onUpdateStatus={handleUpdateEnquiryStatus}
          onConvertEnquiry={handleConvertEnquiry}
          onExportCsv={handleExportCsv}
        />
      )}

      {view === "overview" && (
        <EnquiriesOverviewTab
          schoolName={schoolName}
          enquiries={enquiries}
          sources={sources}
          availableGrades={availableGrades}
          currentAcademicYear={currentAcademicYear}
          canWrite={canWrite}
          canExport={canExport}
          onViewEnquiry={handleViewEnquiry}
          onEditEnquiry={handleEditEnquiry}
          onOpenNewEnquiryForm={() => setView("create")}
          onQuickCreateEnquiry={async (payload) => {
            await onCreateEnquiry(payload);
            await onRefreshOverview();
          }}
          onUpdateEnquiryStatus={handleUpdateEnquiryStatus}
          onConvertEnquiry={handleConvertEnquiry}
          onExportCsv={handleExportCsv}
          onSwitchSubTab={(t) => setView(t)}
        />
      )}

      {view === "followups" && (
        <EnquiriesFollowUpsTab
          enquiries={enquiries}
          followUps={followUps}
          availableAcademicYears={availableAcademicYears}
          staffOptions={staffOptions}
          canWrite={canWrite}
          onViewEnquiryById={handleViewEnquiryById}
          onScheduleFollowUp={handleScheduleFollowUp}
          onUpdateFollowUpStatus={handleUpdateFollowUpStatus}
        />
      )}

      {view === "sources" && (
        <EnquiriesSourcesTab
          enquiries={enquiries}
          sources={sources}
          canWrite={canWrite}
          onCreateSource={handleCreateSource}
          onUpdateSource={handleUpdateSource}
          onDeleteSource={handleDeleteSource}
          onFilterBySource={() => setView("list")}
        />
      )}

      {view === "reports" && (
        <EnquiriesReportsTab
          enquiries={enquiries}
          sources={sources}
          applications={applications}
          canExport={canExport}
          onExportCsv={handleExportCsv}
        />
      )}
    </div>
  );
}
