"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GitBranch,
  Loader2,
  Plus,
  RotateCcw,
  Sliders,
  Target,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  DEFAULT_ADMISSION_GRADES,
  createDefaultExtendedSettings,
  mergeExtendedSettings,
  type AdmissionApprovalProcessValue,
  type AdmissionCriteriaTypeValue,
  type AdmissionCustomFieldItem,
  type AdmissionDocumentRequirementItem,
  type AdmissionExtendedSettings,
  type AdmissionModeValue,
  type AdmissionSettingRecord,
} from "@/modules/school/admissions/types";
import { AdmissionClasswiseFeeCard } from "./admission-classwise-structures";

export interface AdmissionSettingsSavePayload {
  currentAcademicYear: string;
  applicationDeadline: string | null;
  applicationPrefix: string;
  enabledGrades: string[];
  extendedConfig: AdmissionExtendedSettings;
}

interface AdmissionSettingsPanelProps {
  schoolName: string;
  settings: AdmissionSettingRecord;
  canManageSettings: boolean;
  onSaveSettings: (payload: AdmissionSettingsSavePayload) => Promise<void>;
}

type SettingsSectionFilter = "all" | "cycle" | "forms" | "seats" | "fees";

function SettingsToggle({
  id,
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block text-xs font-bold text-[#08093B] cursor-pointer dark:text-[#F3F5FF]"
        >
          {label}
        </label>
        {description && (
          <p className="text-[11px] leading-snug text-[#4D5072] dark:text-[#9DA6CC]">
            {description}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] disabled:opacity-50 cursor-pointer ${
          checked
            ? "border-[#663CF6] bg-[#663CF6] dark:border-[#8B5CF6] dark:bg-[#7C3AED]"
            : "border-[#CAD0EB] bg-[#E2E8F0] dark:border-[#343B6B] dark:bg-[#232746]"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

function CardHeader({
  icon,
  title,
  subtitle,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[#EEF1FA] pb-3 dark:border-[#232746]">
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
          {icon}
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">{title}</h3>
          <p className="text-[11px] text-[#4D5072] dark:text-[#9DA6CC]">{subtitle}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

const SECTION_FILTERS: readonly { id: SettingsSectionFilter; label: string }[] = [
  { id: "all", label: "All Settings" },
  { id: "cycle", label: "Cycle & Classes" },
  { id: "forms", label: "Form & Documents" },
  { id: "seats", label: "Seats & Workflow" },
  { id: "fees", label: "Fees & Alerts" },
];

/**
 * Clean, admission-focused Admission Settings workbench covering cycle & dates,
 * open classes, application form & documents, workflow & eligibility criteria,
 * seat quotas, admission notifications, and classwise admission fee setup.
 */
export function AdmissionSettingsPanel({
  schoolName,
  settings,
  canManageSettings,
  onSaveSettings,
}: AdmissionSettingsPanelProps) {
  const [sectionFilter, setSectionFilter] = useState<SettingsSectionFilter>("all");
  const [academicYear, setAcademicYear] = useState(settings.currentAcademicYear);
  const [deadline, setDeadline] = useState(
    settings.applicationDeadline ? settings.applicationDeadline.slice(0, 10) : "",
  );
  const [prefix, setPrefix] = useState(settings.applicationPrefix);
  const [enabledGrades, setEnabledGrades] = useState<string[]>(settings.enabledGrades);
  const [ext, setExt] = useState<AdmissionExtendedSettings>(() =>
    mergeExtendedSettings(settings.extendedConfig),
  );

  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [manageDocsOpen, setManageDocsOpen] = useState(false);
  const [customFieldsOpen, setCustomFieldsOpen] = useState(false);
  const [newDocLabel, setNewDocLabel] = useState("");
  const [newDocMandatory, setNewDocMandatory] = useState(true);
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState<AdmissionCustomFieldItem["type"]>("text");
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [newCustomGrade, setNewCustomGrade] = useState("");

  const manageDocsDialogRef = useRef<HTMLDialogElement>(null);
  const customFieldsDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    setAcademicYear(settings.currentAcademicYear);
    setDeadline(settings.applicationDeadline ? settings.applicationDeadline.slice(0, 10) : "");
    setPrefix(settings.applicationPrefix);
    setEnabledGrades(settings.enabledGrades);
    setExt(mergeExtendedSettings(settings.extendedConfig));
    setValidationError(null);
  }, [settings]);

  useEffect(() => {
    const dialog = manageDocsDialogRef.current;
    if (!dialog) return;
    if (manageDocsOpen) {
      if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
      else dialog.setAttribute("open", "true");
    } else if (typeof dialog.close === "function" && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  }, [manageDocsOpen]);

  useEffect(() => {
    const dialog = customFieldsDialogRef.current;
    if (!dialog) return;
    if (customFieldsOpen) {
      if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
      else dialog.setAttribute("open", "true");
    } else if (typeof dialog.close === "function" && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  }, [customFieldsOpen]);

  const patchExt = (patch: Partial<AdmissionExtendedSettings>) => {
    setValidationError(null);
    setExt((prev) => ({ ...prev, ...patch }));
  };

  const quotaTotalPct = useMemo(
    () => ext.quotas.reduce((sum, q) => sum + (Number.isFinite(q.percentage) ? q.percentage : 0), 0),
    [ext.quotas],
  );

  const gradeOptions = useMemo(() => {
    return Array.from(
      new Set([
        ...DEFAULT_ADMISSION_GRADES,
        ...(ext.customGrades ?? []),
        ...enabledGrades,
        ...ext.classFeeStructures.map((c) => c.grade),
      ]),
    );
  }, [enabledGrades, ext.customGrades, ext.classFeeStructures]);

  const handleAddCustomGrade = () => {
    const clean = newCustomGrade.trim();
    if (!clean) return;
    const alreadyExists = gradeOptions.some((g) => g.toLowerCase() === clean.toLowerCase());
    if (!alreadyExists) {
      patchExt({ customGrades: [...(ext.customGrades ?? []), clean] });
    }
    setEnabledGrades((prev) =>
      prev.some((g) => g.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean],
    );
    setNewCustomGrade("");
  };

  const handleRemoveCustomGrade = (grade: string) => {
    patchExt({
      customGrades: (ext.customGrades ?? []).filter((g) => g !== grade),
    });
    setEnabledGrades((prev) => prev.filter((g) => g !== grade));
  };

  const toggleGrade = (grade: string) => {
    setValidationError(null);
    setEnabledGrades((prev) =>
      prev.includes(grade) ? prev.filter((g) => g !== grade) : [...prev, grade],
    );
  };

  const handleToggleDocumentMandatory = (docId: string) => {
    patchExt({
      documentRequirements: ext.documentRequirements.map((doc) =>
        doc.id === docId ? { ...doc, mandatory: !doc.mandatory } : doc,
      ),
    });
  };

  const handleAddDocumentRow = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newDocLabel.trim();
    if (!label) return;
    const item: AdmissionDocumentRequirementItem = {
      id: `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      mandatory: newDocMandatory,
    };
    patchExt({ documentRequirements: [...ext.documentRequirements, item] });
    setNewDocLabel("");
    setNewDocMandatory(true);
  };

  const handleRemoveDocumentRow = (docId: string) => {
    patchExt({
      documentRequirements: ext.documentRequirements.filter((d) => d.id !== docId),
    });
  };

  const handleUpdateQuota = (quotaId: string, patch: { name?: string; percentage?: number }) => {
    patchExt({
      quotas: ext.quotas.map((q) => (q.id === quotaId ? { ...q, ...patch } : q)),
    });
  };

  const handleAddQuota = () => {
    const remaining = Math.max(0, Math.round((100 - quotaTotalPct) * 10) / 10);
    patchExt({
      quotas: [
        ...ext.quotas,
        {
          id: `quota_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          name: "Special Quota",
          percentage: remaining,
        },
      ],
    });
  };

  const handleRemoveQuota = (quotaId: string) => {
    if (ext.quotas.length <= 1) return;
    patchExt({ quotas: ext.quotas.filter((q) => q.id !== quotaId) });
  };

  const handleAddCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newFieldLabel.trim();
    if (!label) return;
    patchExt({
      customFields: [
        ...ext.customFields,
        {
          id: `field_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          label,
          type: newFieldType,
          required: newFieldRequired,
        },
      ],
    });
    setNewFieldLabel("");
    setNewFieldType("text");
    setNewFieldRequired(false);
  };

  const handleRemoveCustomField = (fieldId: string) => {
    patchExt({ customFields: ext.customFields.filter((f) => f.id !== fieldId) });
  };

  const handleResetToDefault = () => {
    setValidationError(null);
    setPrefix("APP");
    setDeadline("");
    setEnabledGrades([...DEFAULT_ADMISSION_GRADES]);
    setExt(createDefaultExtendedSettings());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const cleanPrefix = prefix.trim().toUpperCase();
    if (!/^[A-Z]{2,8}$/.test(cleanPrefix)) {
      setValidationError("Application ID Prefix must be 2–8 uppercase letters.");
      return;
    }
    if (enabledGrades.length === 0) {
      setValidationError("Select at least one grade open for admission.");
      return;
    }
    if (quotaTotalPct > 100.01) {
      setValidationError("Total seat quota percentages cannot exceed 100%.");
      return;
    }
    if (ext.maxAgeYears < ext.minAgeYears) {
      setValidationError("Maximum Age must be greater than or equal to Minimum Age.");
      return;
    }

    setSaving(true);
    try {
      await onSaveSettings({
        currentAcademicYear: academicYear.trim(),
        applicationDeadline: deadline || null,
        applicationPrefix: cleanPrefix,
        enabledGrades,
        extendedConfig: {
          ...ext,
          quotas: ext.quotas.map((q) => ({
            ...q,
            name: q.name.trim() || "Quota",
            percentage: Math.max(0, Math.min(100, Number(q.percentage) || 0)),
          })),
        },
      });
    } catch (err: unknown) {
      setValidationError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const workflowSteps = useMemo(() => {
    if (ext.approvalProcess === "AUTO_APPROVE") {
      return [
        { num: 1, title: "Submit", actor: "Applicant" },
        { num: 2, title: "Auto-Verify", actor: "System Check" },
        { num: 3, title: "Provisional", actor: "Instant Offer" },
      ];
    }
    if (ext.approvalProcess === "SINGLE_LEVEL") {
      return [
        { num: 1, title: "Submit", actor: "Applicant" },
        { num: 2, title: "Approve", actor: "Admission Lead" },
      ];
    }
    return [
      { num: 1, title: "Submit", actor: "Applicant" },
      { num: 2, title: "Review", actor: "Admission Team" },
      { num: 3, title: "Approve", actor: "Principal" },
    ];
  }, [ext.approvalProcess]);

  const showCycle = sectionFilter === "all" || sectionFilter === "cycle";
  const showForms = sectionFilter === "all" || sectionFilter === "forms";
  const showSeats = sectionFilter === "all" || sectionFilter === "seats";
  const showFees = sectionFilter === "all" || sectionFilter === "fees";

  const cleanPrefixPreview = prefix.trim().toUpperCase() || "APP";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Compact Header & Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[#08093B] tracking-tight dark:text-[#F3F5FF]">
            Admission Settings
          </h1>
          <p className="mt-0.5 text-xs text-[#4D5072] dark:text-[#9DA6CC]">
            Configure admission dates, open classes, required documents, seats, and fees for{" "}
            <strong className="text-[#08093B] dark:text-[#F3F5FF]">{schoolName}</strong>.
          </p>
        </div>

        {canManageSettings && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetToDefault}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CAD0EB] bg-white px-3.5 py-2 text-xs font-bold text-[#4D5072] hover:border-[#663CF6] hover:text-[#663CF6] disabled:opacity-50 transition cursor-pointer dark:border-[#343B6B] dark:bg-[#141731] dark:text-[#C5CCF0] dark:hover:border-[#8B5CF6]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset to Default</span>
            </button>
            <button
              type="submit"
              disabled={saving || enabledGrades.length === 0}
              className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-to-r from-[#7C3AED] via-[#663CF6] to-[#4F27E8] px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 active:scale-[0.99] disabled:opacity-60 transition cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{saving ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        )}
      </div>

      {/* Quick Category Filter Bar */}
      <div
        role="tablist"
        aria-label="Filter admission settings sections"
        className="flex flex-wrap items-center gap-1.5 rounded-[14px] border border-[#D6DBF0]/90 bg-white/95 p-1.5 shadow-2xs dark:border-[#2C3159] dark:bg-[#141731]/95"
      >
        {SECTION_FILTERS.map((tab) => {
          const active = sectionFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSectionFilter(tab.id)}
              className={`rounded-[10px] px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                active
                  ? "bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-white shadow-xs"
                  : "text-[#4D5072] hover:bg-[#F5F7FD] hover:text-[#08093B] dark:text-[#9DA6CC] dark:hover:bg-[#1B2042] dark:hover:text-[#F3F5FF]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {validationError && (
        <div
          role="alert"
          className="rounded-[12px] border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {validationError}
        </div>
      )}

      {/* Cycle & Open Classes */}
      {showCycle && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Admission Cycle & Schedule */}
          <section className="rounded-[18px] border border-[#D6DBF0]/90 bg-white/95 p-4 sm:p-5 shadow-[0_6px_20px_rgba(24,18,77,0.05)] space-y-4 dark:border-[#2C3159]/90 dark:bg-[#141731]/95">
            <CardHeader
              icon={<Calendar className="h-4 w-4" aria-hidden="true" />}
              title="Admission Cycle & Schedule"
              subtitle="Set the active academic year, ID format, and application dates."
            />

            <SettingsToggle
              id="settings-admission-enabled"
              label="Accepting Applications"
              description="Allow new enquiries and admission applications for this cycle"
              checked={ext.admissionEnabled}
              disabled={!canManageSettings}
              onChange={(v) => patchExt({ admissionEnabled: v })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="settings-ay"
                  className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                >
                  Current Academic Year <span className="text-rose-500">*</span>
                </label>
                <input
                  id="settings-ay"
                  type="text"
                  required
                  disabled={!canManageSettings}
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="2026 – 2027"
                  className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] focus:border-[#663CF6] focus:outline-none dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-prefix"
                  className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                >
                  Application ID Prefix <span className="text-rose-500">*</span>
                </label>
                <input
                  id="settings-prefix"
                  type="text"
                  required
                  disabled={!canManageSettings}
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                  maxLength={8}
                  placeholder="APP"
                  className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] focus:border-[#663CF6] focus:outline-none dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                />
                <p className="mt-1 text-[10.5px] text-[#76799C] dark:text-[#9DA6CC]">
                  Example ID: <strong>{cleanPrefixPreview}-2026-0001</strong>
                </p>
              </div>

              <div>
                <label
                  htmlFor="settings-admission-mode"
                  className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                >
                  Intake Mode
                </label>
                <select
                  id="settings-admission-mode"
                  disabled={!canManageSettings}
                  value={ext.admissionMode}
                  onChange={(e) =>
                    patchExt({ admissionMode: e.target.value as AdmissionModeValue })
                  }
                  className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] focus:border-[#663CF6] focus:outline-none dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                >
                  <option value="ONLINE_OFFLINE">Online &amp; Walk-in</option>
                  <option value="ONLINE_ONLY">Online Only</option>
                  <option value="OFFLINE_ONLY">Walk-in Only</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="settings-start-date"
                    className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                  >
                    Start Date
                  </label>
                  <input
                    id="settings-start-date"
                    type="date"
                    disabled={!canManageSettings}
                    value={ext.startDate || ""}
                    onChange={(e) => patchExt({ startDate: e.target.value || null })}
                    className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-2.5 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-deadline"
                    className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                  >
                    Last Date
                  </label>
                  <input
                    id="settings-deadline"
                    type="date"
                    disabled={!canManageSettings}
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-2.5 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-[#EEF1FA] pt-2.5 space-y-2.5 dark:border-[#232746]">
              <SettingsToggle
                id="settings-late-admission"
                label="Allow Late Admission"
                description="Accept submissions after the closing date with an optional late fee"
                checked={ext.lateAdmissionEnabled}
                disabled={!canManageSettings}
                onChange={(v) => patchExt({ lateAdmissionEnabled: v })}
              />

              {ext.lateAdmissionEnabled && (
                <div className="max-w-xs">
                  <label
                    htmlFor="settings-late-fee"
                    className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                  >
                    Late Fee Amount
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#76799C] dark:text-[#9DA6CC]">
                      ₹
                    </span>
                    <input
                      id="settings-late-fee"
                      type="number"
                      min={0}
                      max={500000}
                      disabled={!canManageSettings}
                      value={ext.lateFeeAmount}
                      onChange={(e) =>
                        patchExt({ lateFeeAmount: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full rounded-[10px] border border-[#CAD0EB] bg-white pl-7 pr-3 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Open Classes */}
          <section className="rounded-[18px] border border-[#D6DBF0]/90 bg-white/95 p-4 sm:p-5 shadow-[0_6px_20px_rgba(24,18,77,0.05)] space-y-3.5 dark:border-[#2C3159]/90 dark:bg-[#141731]/95">
            <CardHeader
              icon={<Sliders className="h-4 w-4" aria-hidden="true" />}
              title="Grades Open for Admission"
              subtitle="Choose which classes are open for new applications."
              action={
                canManageSettings && (
                  <div className="flex items-center gap-2 shrink-0 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setEnabledGrades([...gradeOptions])}
                      className="text-[#663CF6] hover:underline cursor-pointer dark:text-[#C4B5FD]"
                    >
                      Select All
                    </button>
                    <span className="text-[#CBD5E1] dark:text-[#343B6B]">|</span>
                    <button
                      type="button"
                      onClick={() => setEnabledGrades([])}
                      className="text-[#76799C] hover:underline cursor-pointer dark:text-[#9DA6CC]"
                    >
                      Clear
                    </button>
                  </div>
                )
              }
            />

            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                {enabledGrades.length} of {gradeOptions.length} classes open
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {gradeOptions.map((grade) => {
                const checked = enabledGrades.includes(grade);
                const isCustomGrade = !(DEFAULT_ADMISSION_GRADES as readonly string[]).includes(
                  grade,
                );
                return (
                  <div
                    key={grade}
                    className={`flex items-center justify-between gap-1 rounded-[10px] border px-2.5 py-2 text-xs font-semibold transition ${
                      checked
                        ? "border-[#663CF6] bg-[#FAF8FE] text-[#663CF6] dark:border-[#8B5CF6] dark:bg-[#231D4B] dark:text-[#D9CEFF]"
                        : "border-[#DFE3F5] bg-white text-[#4D5072] dark:border-[#2A2F58] dark:bg-[#10142C] dark:text-[#9DA6CC]"
                    }`}
                  >
                    <label className="flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canManageSettings}
                        checked={checked}
                        onChange={() => toggleGrade(grade)}
                        className="h-3.5 w-3.5 shrink-0 accent-[#663CF6]"
                      />
                      <span className="truncate">{grade}</span>
                    </label>
                    {canManageSettings && isCustomGrade && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomGrade(grade)}
                        aria-label={`Remove custom class ${grade}`}
                        className="text-xs font-bold text-[#76799C] hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {canManageSettings && (
              <div className="pt-1 flex items-center gap-2">
                <input
                  type="text"
                  value={newCustomGrade}
                  onChange={(e) => setNewCustomGrade(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomGrade();
                    }
                  }}
                  placeholder="Add custom class (e.g., Playgroup, Pre-Nursery)"
                  aria-label="Custom class name"
                  className="flex-1 rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomGrade}
                  className="inline-flex items-center gap-1 rounded-[10px] border border-[#CAD0EB] bg-[#FAF8FE] px-3 py-2 text-xs font-bold text-[#663CF6] hover:border-[#663CF6] cursor-pointer dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#C4B5FD]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Class</span>
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Application Form & Required Documents */}
      {showForms && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Application Form Settings */}
          <section className="rounded-[18px] border border-[#D6DBF0]/90 bg-white/95 p-4 sm:p-5 shadow-[0_6px_20px_rgba(24,18,77,0.05)] space-y-3 dark:border-[#2C3159]/90 dark:bg-[#141731]/95">
            <CardHeader
              icon={<FileText className="h-4 w-4" aria-hidden="true" />}
              title="Application Form Settings"
              subtitle="Control online form behavior, form fees, and extra questions."
            />

            <div className="divide-y divide-[#EEF1FA] dark:divide-[#232746]">
              <SettingsToggle
                id="settings-online-form"
                label="Enable Online Application Form"
                description="Let parents submit applications digitally"
                checked={ext.onlineFormEnabled}
                disabled={!canManageSettings}
                onChange={(v) => patchExt({ onlineFormEnabled: v })}
              />
              <SettingsToggle
                id="settings-select-grade"
                label="Allow Applicant to Choose Class"
                description="Applicant picks their preferred grade during form fill"
                checked={ext.allowGradeSelection}
                disabled={!canManageSettings}
                onChange={(v) => patchExt({ allowGradeSelection: v })}
              />
              <SettingsToggle
                id="settings-multi-app"
                label="Allow Multiple Sibling Applications"
                description="One parent account can submit multiple applications"
                checked={ext.allowMultipleApplications}
                disabled={!canManageSettings}
                onChange={(v) => patchExt({ allowMultipleApplications: v })}
              />
              <div className="pt-1.5 space-y-2.5">
                <SettingsToggle
                  id="settings-app-fee-toggle"
                  label="Collect Application / Registration Fee"
                  description="Charge a form fee when submitting an application"
                  checked={ext.applicationFeeEnabled}
                  disabled={!canManageSettings}
                  onChange={(v) => patchExt({ applicationFeeEnabled: v })}
                />
                {ext.applicationFeeEnabled && (
                  <div className="max-w-xs pb-1">
                    <label
                      htmlFor="settings-app-fee-amount"
                      className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                    >
                      Application Fee Amount
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#76799C] dark:text-[#9DA6CC]">
                        ₹
                      </span>
                      <input
                        id="settings-app-fee-amount"
                        type="number"
                        min={0}
                        max={500000}
                        disabled={!canManageSettings}
                        value={ext.applicationFeeAmount}
                        onChange={(e) =>
                          patchExt({
                            applicationFeeAmount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full rounded-[10px] border border-[#CAD0EB] bg-white pl-7 pr-3 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[12px] border border-[#DFE3F5] bg-[#FAF8FE]/80 px-3.5 py-2.5 dark:border-[#272B4D] dark:bg-[#10142C]">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">
                  Custom Form Fields ({ext.customFields.length})
                </p>
                <p className="text-[11px] text-[#4D5072] dark:text-[#9DA6CC]">
                  Add extra school-specific questions to the admission form.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomFieldsOpen(true)}
                disabled={!canManageSettings}
                className="inline-flex shrink-0 items-center gap-1 rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-1.5 text-[11px] font-bold text-[#663CF6] hover:border-[#663CF6] disabled:opacity-50 cursor-pointer dark:border-[#343B6B] dark:bg-[#141731] dark:text-[#C4B5FD]"
              >
                <span>Manage Fields</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* Document Requirements */}
          <section className="rounded-[18px] border border-[#D6DBF0]/90 bg-white/95 p-4 sm:p-5 shadow-[0_6px_20px_rgba(24,18,77,0.05)] space-y-3.5 dark:border-[#2C3159]/90 dark:bg-[#141731]/95">
            <CardHeader
              icon={<ClipboardCheck className="h-4 w-4" aria-hidden="true" />}
              title="Document Requirements"
              subtitle="Choose which documents applicants must submit."
              action={
                canManageSettings && (
                  <button
                    type="button"
                    onClick={() => setManageDocsOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-[10px] border border-[#CAD0EB] bg-[#FAF8FE] px-3 py-1.5 text-[11px] font-bold text-[#663CF6] hover:border-[#663CF6] cursor-pointer dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#C4B5FD]"
                  >
                    <span>Manage Documents</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                )
              }
            />

            <div className="overflow-hidden rounded-[12px] border border-[#DFE3F5] dark:border-[#272B4D]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F6F5FD] text-[11px] font-bold text-[#4D5072] border-b border-[#DFE3F5] dark:bg-[#1B1F3F] dark:text-[#B4BDD9] dark:border-[#272B4D]">
                  <tr>
                    <th scope="col" className="w-10 px-3 py-2 text-center">
                      #
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Document Name
                    </th>
                    <th scope="col" className="px-3 py-2 text-center">
                      Required
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#232746]">
                  {ext.documentRequirements.map((doc, idx) => (
                    <tr key={doc.id} className="hover:bg-[#FAF8FE] dark:hover:bg-[#1B2042]">
                      <td className="px-3 py-2 text-center font-semibold text-[#76799C] dark:text-[#9DA6CC]">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2 font-semibold text-[#08093B] dark:text-[#F3F5FF]">
                        {doc.label}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${doc.label} mandatory`}
                          disabled={!canManageSettings}
                          checked={doc.mandatory}
                          onChange={() => handleToggleDocumentMandatory(doc.id)}
                          className="h-4 w-4 rounded accent-[#663CF6] cursor-pointer"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Approval Workflow, Criteria & Seat Quotas */}
      {showSeats && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Workflow & Eligibility */}
          <div className="space-y-4">
            <section className="rounded-[18px] border border-[#D6DBF0]/90 bg-white/95 p-4 sm:p-5 shadow-[0_6px_20px_rgba(24,18,77,0.05)] space-y-3.5 dark:border-[#2C3159]/90 dark:bg-[#141731]/95">
              <CardHeader
                icon={<GitBranch className="h-4 w-4" aria-hidden="true" />}
                title="Admission Approval Workflow"
                subtitle="Decide who reviews and approves new student admissions."
              />

              <div>
                <label
                  htmlFor="settings-approval-process"
                  className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                >
                  Approval Process
                </label>
                <select
                  id="settings-approval-process"
                  disabled={!canManageSettings}
                  value={ext.approvalProcess}
                  onChange={(e) =>
                    patchExt({ approvalProcess: e.target.value as AdmissionApprovalProcessValue })
                  }
                  className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                >
                  <option value="MULTI_LEVEL">Multi-Level Approval (Team + Principal)</option>
                  <option value="SINGLE_LEVEL">Single-Level Approval (Admission Lead)</option>
                  <option value="AUTO_APPROVE">Auto-Approve (Provisional)</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[#DFE3F5] bg-[#FAF8FE]/80 p-3 dark:border-[#272B4D] dark:bg-[#10142C]">
                {workflowSteps.map((step, idx) => (
                  <React.Fragment key={step.num}>
                    <div className="flex-1 min-w-[92px] rounded-[10px] border border-[#D6DBF0] bg-white px-2.5 py-2 text-center shadow-2xs dark:border-[#2E345B] dark:bg-[#141731]">
                      <p className="text-[11px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {step.num}. {step.title}
                      </p>
                      <p className="text-[10px] font-semibold text-[#76799C] dark:text-[#9DA6CC]">
                        {step.actor}
                      </p>
                    </div>
                    {idx < workflowSteps.length - 1 && (
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-[#663CF6] dark:text-[#A78BFA]"
                        aria-hidden="true"
                      />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </section>

            {/* Admission Eligibility Criteria */}
            <section className="rounded-[18px] border border-[#D6DBF0]/90 bg-white/95 p-4 sm:p-5 shadow-[0_6px_20px_rgba(24,18,77,0.05)] space-y-3 dark:border-[#2C3159]/90 dark:bg-[#141731]/95">
              <CardHeader
                icon={<Target className="h-4 w-4" aria-hidden="true" />}
                title="Eligibility Criteria"
                subtitle="Optional age or minimum marks checks during application."
              />

              <SettingsToggle
                id="settings-criteria-enabled"
                label="Enforce Eligibility Rules"
                description="Check applicant age or previous marks before admission"
                checked={ext.criteriaEnabled}
                disabled={!canManageSettings}
                onChange={(v) => patchExt({ criteriaEnabled: v })}
              />

              {ext.criteriaEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#EEF1FA] dark:border-[#232746]">
                  <div>
                    <label
                      htmlFor="settings-criteria-type"
                      className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                    >
                      Rule Type
                    </label>
                    <select
                      id="settings-criteria-type"
                      disabled={!canManageSettings}
                      value={ext.criteriaType}
                      onChange={(e) =>
                        patchExt({ criteriaType: e.target.value as AdmissionCriteriaTypeValue })
                      }
                      className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                    >
                      <option value="AGE_BASED">Age Based</option>
                      <option value="MERIT_BASED">Marks / Merit Based</option>
                      <option value="AGE_AND_MERIT">Age &amp; Marks Combined</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="settings-age-cutoff"
                      className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                    >
                      Age Cutoff Date
                    </label>
                    <input
                      id="settings-age-cutoff"
                      type="date"
                      disabled={!canManageSettings}
                      value={ext.ageAsOfDate}
                      onChange={(e) => patchExt({ ageAsOfDate: e.target.value })}
                      className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                    />
                  </div>

                  {(ext.criteriaType === "AGE_BASED" || ext.criteriaType === "AGE_AND_MERIT") && (
                    <>
                      <div>
                        <label
                          htmlFor="settings-min-age"
                          className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                        >
                          Minimum Age (Years)
                        </label>
                        <input
                          id="settings-min-age"
                          type="number"
                          min={0}
                          max={30}
                          disabled={!canManageSettings}
                          value={ext.minAgeYears}
                          onChange={(e) =>
                            patchExt({ minAgeYears: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="settings-max-age"
                          className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                        >
                          Maximum Age (Years)
                        </label>
                        <input
                          id="settings-max-age"
                          type="number"
                          min={1}
                          max={40}
                          disabled={!canManageSettings}
                          value={ext.maxAgeYears}
                          onChange={(e) =>
                            patchExt({ maxAgeYears: Math.max(1, Number(e.target.value) || 1) })
                          }
                          className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                        />
                      </div>
                    </>
                  )}

                  {(ext.criteriaType === "MERIT_BASED" || ext.criteriaType === "AGE_AND_MERIT") && (
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="settings-min-pct"
                        className="block text-xs font-bold text-[#08093B] mb-1 dark:text-[#F3F5FF]"
                      >
                        Minimum Qualifying Marks (%)
                      </label>
                      <input
                        id="settings-min-pct"
                        type="number"
                        min={0}
                        max={100}
                        disabled={!canManageSettings}
                        value={ext.minPercentage}
                        onChange={(e) =>
                          patchExt({
                            minPercentage: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                      />
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Seat & Quota Settings */}
          <section className="rounded-[18px] border border-[#D6DBF0]/90 bg-white/95 p-4 sm:p-5 shadow-[0_6px_20px_rgba(24,18,77,0.05)] space-y-3.5 dark:border-[#2C3159]/90 dark:bg-[#141731]/95">
            <CardHeader
              icon={<Users className="h-4 w-4" aria-hidden="true" />}
              title="Seat & Quota Settings"
              subtitle="Set class seat capacity and reservation breakdown."
              action={
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    quotaTotalPct > 100.01
                      ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                      : Math.abs(quotaTotalPct - 100) < 0.1
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  }`}
                >
                  Allocated: {quotaTotalPct}%
                </span>
              }
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label
                htmlFor="settings-total-seats"
                className="text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]"
              >
                Total Seats (Per Class)
              </label>
              <input
                id="settings-total-seats"
                type="number"
                min={1}
                max={2000}
                disabled={!canManageSettings}
                value={ext.totalSeatsPerClass}
                onChange={(e) =>
                  patchExt({ totalSeatsPerClass: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-full sm:w-40 rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-bold text-[#08093B] tabular-nums dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">
                Quota Distribution
              </p>
              <div className="overflow-x-auto rounded-[12px] border border-[#DFE3F5] dark:border-[#272B4D]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#F6F5FD] text-[11px] font-bold text-[#4D5072] border-b border-[#DFE3F5] dark:bg-[#1B1F3F] dark:text-[#B4BDD9] dark:border-[#272B4D]">
                    <tr>
                      <th scope="col" className="px-3 py-2">
                        Category
                      </th>
                      <th scope="col" className="px-3 py-2">
                        Share
                      </th>
                      <th scope="col" className="px-3 py-2 text-right">
                        Seats ({ext.totalSeatsPerClass})
                      </th>
                      <th scope="col" className="w-10 px-2 py-2 text-center">
                        <span className="sr-only">Remove</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#232746]">
                    {ext.quotas.map((quota) => {
                      const seatCount = Math.round(
                        (ext.totalSeatsPerClass * quota.percentage) / 100,
                      );
                      return (
                        <tr key={quota.id}>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              aria-label={`Quota name ${quota.name}`}
                              disabled={!canManageSettings}
                              value={quota.name}
                              onChange={(e) =>
                                handleUpdateQuota(quota.id, { name: e.target.value })
                              }
                              className="w-full rounded-[8px] border border-[#DFE3F5] bg-white px-2 py-1 text-xs font-semibold text-[#08093B] dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                aria-label={`${quota.name} percentage`}
                                disabled={!canManageSettings}
                                value={quota.percentage}
                                onChange={(e) =>
                                  handleUpdateQuota(quota.id, {
                                    percentage: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                                  })
                                }
                                className="w-16 rounded-[8px] border border-[#DFE3F5] bg-white px-2 py-1 text-xs font-bold text-[#08093B] tabular-nums dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#F3F5FF]"
                              />
                              <span className="text-[#76799C] dark:text-[#9DA6CC]">%</span>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-extrabold text-[#08093B] tabular-nums dark:text-[#F3F5FF]">
                            {seatCount}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              type="button"
                              disabled={!canManageSettings || ext.quotas.length <= 1}
                              onClick={() => handleRemoveQuota(quota.id)}
                              aria-label={`Remove ${quota.name} quota`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#76799C] hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 cursor-pointer dark:text-[#9DA6CC] dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {canManageSettings && (
                <button
                  type="button"
                  onClick={handleAddQuota}
                  className="inline-flex items-center gap-1 rounded-[10px] border border-[#CAD0EB] bg-[#FAF8FE] px-3 py-1.5 text-xs font-bold text-[#663CF6] hover:border-[#663CF6] cursor-pointer dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#C4B5FD]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Quota</span>
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Classwise Fee Setup & Admission Notifications */}
      {showFees && (
        <div className="space-y-4">
          <AdmissionClasswiseFeeCard
            gradeOptions={gradeOptions}
            enabledGrades={enabledGrades}
            ext={ext}
            canManageSettings={canManageSettings}
            onPatchExt={patchExt}
          />

          <section className="rounded-[18px] border border-[#D6DBF0]/90 bg-white/95 p-4 sm:p-5 shadow-[0_6px_20px_rgba(24,18,77,0.05)] space-y-3 dark:border-[#2C3159]/90 dark:bg-[#141731]/95">
            <CardHeader
              icon={<Bell className="h-4 w-4" aria-hidden="true" />}
              title="Admission Notifications"
              subtitle="Choose which automated updates parents receive during admission."
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 divide-y md:divide-y-0 divide-[#EEF1FA] dark:divide-[#232746]">
              <SettingsToggle
                id="settings-notify-confirm"
                label="Application Received Confirmation"
                description="Send acknowledgement when a form is submitted"
                checked={ext.sendConfirmationNotification}
                disabled={!canManageSettings}
                onChange={(v) => patchExt({ sendConfirmationNotification: v })}
              />
              <SettingsToggle
                id="settings-notify-verification"
                label="Document Verification Updates"
                description="Notify parents when documents are verified or pending"
                checked={ext.sendVerificationUpdates}
                disabled={!canManageSettings}
                onChange={(v) => patchExt({ sendVerificationUpdates: v })}
              />
              <SettingsToggle
                id="settings-notify-approval"
                label="Admission Decision Alerts"
                description="Notify applicant on shortlist, approval, or rejection"
                checked={ext.notifyApprovalRejection}
                disabled={!canManageSettings}
                onChange={(v) => patchExt({ notifyApprovalRejection: v })}
              />
              <SettingsToggle
                id="settings-offer-letter"
                label="Enable Admission Offer Letter"
                description="Generate downloadable offer letters on approval"
                checked={ext.enableOfferLetter}
                disabled={!canManageSettings}
                onChange={(v) => patchExt({ enableOfferLetter: v })}
              />
            </div>
          </section>
        </div>
      )}

      {/* Manage Documents Modal */}
      <dialog
        ref={manageDocsDialogRef}
        onClose={() => setManageDocsOpen(false)}
        aria-labelledby="manage-docs-modal-title"
        className="m-auto w-[min(95vw,520px)] rounded-[20px] border border-[#D6DBF0]/95 surface-glass-chrome p-0 text-[#1B1D45] shadow-2xl dark:border-[#2E345B] dark:text-[#DCE1F9]"
      >
        <div className="flex items-center justify-between border-b border-[#DFE3F5] px-5 py-4 dark:border-[#232746]">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
            <h3
              id="manage-docs-modal-title"
              className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]"
            >
              Manage Document Requirements
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setManageDocsOpen(false)}
            aria-label="Close document manager"
            className="rounded-full p-1 text-[#76799C] hover:bg-[#FAF8FE] cursor-pointer dark:text-[#9DA6CC] dark:hover:bg-[#1B2042]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-2 max-h-60 overflow-y-auto school-menu-scrollbar">
            {ext.documentRequirements.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-2 rounded-[10px] border border-[#DFE3F5] bg-[#FAF8FE] px-3 py-2 text-xs dark:border-[#272B4D] dark:bg-[#10142C]"
              >
                <span className="font-semibold text-[#08093B] truncate dark:text-[#F3F5FF]">
                  {doc.label}
                </span>
                <div className="flex items-center gap-2.5 shrink-0">
                  <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4D5072] cursor-pointer dark:text-[#9DA6CC]">
                    <input
                      type="checkbox"
                      checked={doc.mandatory}
                      onChange={() => handleToggleDocumentMandatory(doc.id)}
                      className="h-3.5 w-3.5 accent-[#663CF6]"
                    />
                    <span>Mandatory</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleRemoveDocumentRow(doc.id)}
                    aria-label={`Remove ${doc.label}`}
                    className="rounded p-1 text-[#76799C] hover:text-rose-600 cursor-pointer dark:text-[#9DA6CC]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#EEF1FA] dark:border-[#232746]">
            <input
              type="text"
              value={newDocLabel}
              onChange={(e) => setNewDocLabel(e.target.value)}
              placeholder="e.g., Medical Fitness Certificate"
              aria-label="New required document name"
              className="flex-1 rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
            />
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4D5072] cursor-pointer dark:text-[#9DA6CC]">
              <input
                type="checkbox"
                checked={newDocMandatory}
                onChange={(e) => setNewDocMandatory(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#663CF6]"
              />
              <span>Mandatory</span>
            </label>
            <button
              type="button"
              onClick={handleAddDocumentRow}
              className="inline-flex items-center justify-center gap-1 rounded-[10px] bg-[#663CF6] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>
        </div>
      </dialog>

      {/* Manage Custom Fields Modal */}
      <dialog
        ref={customFieldsDialogRef}
        onClose={() => setCustomFieldsOpen(false)}
        aria-labelledby="custom-fields-modal-title"
        className="m-auto w-[min(95vw,520px)] rounded-[20px] border border-[#D6DBF0]/95 surface-glass-chrome p-0 text-[#1B1D45] shadow-2xl dark:border-[#2E345B] dark:text-[#DCE1F9]"
      >
        <div className="flex items-center justify-between border-b border-[#DFE3F5] px-5 py-4 dark:border-[#232746]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
            <h3
              id="custom-fields-modal-title"
              className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]"
            >
              Custom Admission Form Fields
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setCustomFieldsOpen(false)}
            aria-label="Close custom fields manager"
            className="rounded-full p-1 text-[#76799C] hover:bg-[#FAF8FE] cursor-pointer dark:text-[#9DA6CC] dark:hover:bg-[#1B2042]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {ext.customFields.length === 0 ? (
            <p className="rounded-[10px] border border-dashed border-[#DFE3F5] py-5 text-center text-xs text-[#76799C] dark:border-[#272B4D] dark:text-[#9DA6CC]">
              No custom fields configured for {schoolName} yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto school-menu-scrollbar">
              {ext.customFields.map((field) => (
                <div
                  key={field.id}
                  className="flex items-center justify-between gap-2 rounded-[10px] border border-[#DFE3F5] bg-[#FAF8FE] px-3 py-2 text-xs dark:border-[#272B4D] dark:bg-[#10142C]"
                >
                  <div>
                    <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {field.label}
                    </span>{" "}
                    <span className="text-[10px] uppercase text-[#76799C] dark:text-[#9DA6CC]">
                      ({field.type}
                      {field.required ? " · Required" : ""})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveCustomField(field.id)}
                    aria-label={`Remove custom field ${field.label}`}
                    className="rounded p-1 text-[#76799C] hover:text-rose-600 cursor-pointer dark:text-[#9DA6CC]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#EEF1FA] dark:border-[#232746]">
            <input
              type="text"
              value={newFieldLabel}
              onChange={(e) => setNewFieldLabel(e.target.value)}
              placeholder="Field label (e.g., Bus Stop)"
              aria-label="New custom field label"
              className="sm:col-span-2 rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
            />
            <select
              aria-label="Custom field type"
              value={newFieldType}
              onChange={(e) =>
                setNewFieldType(e.target.value as AdmissionCustomFieldItem["type"])
              }
              className="rounded-[10px] border border-[#CAD0EB] bg-white px-2.5 py-2 text-xs font-semibold text-[#08093B] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#F3F5FF]"
            >
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="date">Date</option>
              <option value="select">Select</option>
            </select>
            <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#4D5072] cursor-pointer dark:text-[#9DA6CC]">
              <input
                type="checkbox"
                checked={newFieldRequired}
                onChange={(e) => setNewFieldRequired(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#663CF6]"
              />
              <span>Required on admission form</span>
            </label>
            <button
              type="button"
              onClick={handleAddCustomField}
              className="inline-flex items-center justify-center gap-1 rounded-[10px] bg-[#663CF6] px-3 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Field</span>
            </button>
          </div>
        </div>
      </dialog>
    </form>
  );
}
