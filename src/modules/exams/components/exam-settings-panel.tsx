"use client";

import React, { useState } from "react";
import {
  Award,
  Bell,
  CalendarDays,
  CheckCircle2,
  FileText,
  GraduationCap,
  Layers,
  ListChecks,
  Megaphone,
  Pencil,
  Percent,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import type {
  ExamCustomResultRule,
  ExamReportCardTemplateRecord,
  ExamResultRulesConfig,
  ExamSettingsConfig,
  ExamSettingsExtendedConfig,
  ExamTypeDefinitionRecord,
  GradingScaleConfig,
} from "@/modules/exams/types";

interface ExamSettingsPanelProps {
  examSettings: ExamSettingsConfig;
  examTypes: ExamTypeDefinitionRecord[];
  gradingScale: GradingScaleConfig;
  canManageStructure: boolean;
  busy: boolean;
  onSaveSettings: (input: {
    allowTeacherMarksEntry: boolean;
    requireApprovalBeforePublish: boolean;
    lockMarksAfterPublish: boolean;
    showRankOnReportCard: boolean;
    showClassAverage: boolean;
    notifyParentsOnPublish: boolean;
    extended: ExamSettingsExtendedConfig;
    examTypes: ExamTypeDefinitionRecord[];
    resultRules?: ExamResultRulesConfig;
    reportCardTemplates?: ExamReportCardTemplateRecord[];
  }) => Promise<boolean>;
}

const CARD_SURFACE =
  "rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

const DEFAULT_EXTENDED: ExamSettingsExtendedConfig = {
  defaultExamType: "Term Examination",
  defaultMaxMarks: 100,
  defaultPassingMarks: 33,
  resultCalculation: "PERCENTAGE",
  decimalPlaces: 2,
  useGradingScale: true,
  gradingScaleLabel: "CBSE (A+ to F)",
  calculateGpa: true,
  includeGradeInResult: true,
  includeOverallPercentage: true,
  passGradeLabel: "D+ (33% and Above)",
  failGradeLabel: "D (Below 33%)",
  preventMarksAboveMax: true,
  preventNegativeMarks: true,
  allowZeroMarks: true,
  markAbsentWhenNotAttended: true,
  allowMarksCorrectionAfterSubmission: false,
  requireReasonForCorrection: true,
  autoCalculateAfterMarksEntry: true,
  allowResultRepublication: true,
  showResultsToStudents: true,
  showResultsToParents: true,
  showSubjectWiseMarks: true,
  reportCardTemplate: "Default Template",
  includeAttendanceOnReportCard: true,
  includeGradeAndGpOnReportCard: true,
  includeRemarksOnReportCard: true,
  signatureClassTeacher: true,
  signaturePrincipal: true,
  signatureAcademicHead: false,
  notifyOnResultPublication: true,
  notifyOnMarksCorrection: true,
  sendReportCardToParents: true,
  examTimetableReminders: true,
};

const DEFAULT_TYPES: ExamTypeDefinitionRecord[] = [
  {
    id: "type-unit-test",
    name: "Unit Test",
    description: "Short assessment for a topic or unit",
    weightage: null,
    isActive: true,
    sortOrder: 1,
  },
  {
    id: "type-term-exam",
    name: "Term Examination",
    description: "Mid-term or term-wise examination",
    weightage: null,
    isActive: true,
    sortOrder: 2,
  },
  {
    id: "type-annual-exam",
    name: "Annual Examination",
    description: "Final examination of the academic year",
    weightage: null,
    isActive: true,
    sortOrder: 3,
  },
];

function ToggleSwitch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
        checked
          ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
          : "bg-slate-200 dark:bg-[#1E293B]"
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-4" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export function ExamSettingsPanel({
  examSettings,
  examTypes: initialExamTypes,
  gradingScale,
  canManageStructure,
  busy,
  onSaveSettings,
}: ExamSettingsPanelProps) {
  const [core, setCore] = useState({
    allowTeacherMarksEntry: examSettings.allowTeacherMarksEntry,
    requireApprovalBeforePublish: examSettings.requireApprovalBeforePublish,
    lockMarksAfterPublish: examSettings.lockMarksAfterPublish,
    showRankOnReportCard: examSettings.showRankOnReportCard,
    showClassAverage: examSettings.showClassAverage,
    notifyParentsOnPublish: examSettings.notifyParentsOnPublish,
  });

  const [ext, setExt] = useState<ExamSettingsExtendedConfig>({
    ...DEFAULT_EXTENDED,
    ...(examSettings.extended ?? {}),
  });

  const [typesList, setTypesList] = useState<ExamTypeDefinitionRecord[]>(
    initialExamTypes.length > 0 ? initialExamTypes : DEFAULT_TYPES,
  );

  const [resultRules, setResultRules] = useState<ExamResultRulesConfig>(() => ({
    overallMinPct: 33,
    subjectMinPct: 33,
    subjectWisePassing: true,
    graceMarksEnabled: false,
    maxGraceMarks: 5,
    graceEligibility: "MAX_2_SUBJECTS",
    attendanceEligibilityEnabled: true,
    minAttendancePct: 75,
    absentHandling: "MARK_AB_ZERO",
    optionalSubjectExclusion: true,
    teacherVerificationRequired: true,
    adminApprovalRequired: true,
    customRules: [],
    ...(examSettings.extended?.resultRules ?? {}),
  }));
  const [newRuleName, setNewRuleName] = useState("");
  const [newRuleDesc, setNewRuleDesc] = useState("");

  const [templates, setTemplates] = useState<ExamReportCardTemplateRecord[]>(() =>
    examSettings.extended?.reportCardTemplates &&
    examSettings.extended.reportCardTemplates.length > 0
      ? examSettings.extended.reportCardTemplates
      : [
          {
            id: "tpl-classic",
            name: "ScholoNix Classic Academic",
            schoolName: "ScholoNix Academy",
            schoolAddress: "Main Campus",
            description: "Standard term-wise report with rank, attendance & dual signatures.",
            includeRankAndAttendance: true,
            includeRemarks: true,
            includeSignatures: true,
            isDefault: true,
            status: "Active",
            updatedAt: new Date().toISOString().slice(0, 10),
          },
          {
            id: "tpl-compact",
            name: "Compact Progress Sheet",
            schoolName: "ScholoNix Academy",
            schoolAddress: "Main Campus",
            description: "Single-page subject marks & grade summary for unit tests.",
            includeRankAndAttendance: false,
            includeRemarks: true,
            includeSignatures: true,
            isDefault: false,
            status: "Active",
            updatedAt: new Date().toISOString().slice(0, 10),
          },
        ],
  );
  const [newTplName, setNewTplName] = useState("");
  const [newTplDesc, setNewTplDesc] = useState("");

  // Add / Edit Exam Type inline form
  const [typeFormOpen, setTypeFormOpen] = useState(false);
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [typeName, setTypeName] = useState("");
  const [typeDesc, setTypeDesc] = useState("");
  const [typeWeightage, setTypeWeightage] = useState("");
  const [typeActive, setTypeActive] = useState(true);

  const openAddType = () => {
    setEditingTypeId(null);
    setTypeName("");
    setTypeDesc("");
    setTypeWeightage("");
    setTypeActive(true);
    setTypeFormOpen(true);
  };

  const openEditType = (t: ExamTypeDefinitionRecord) => {
    setEditingTypeId(t.id);
    setTypeName(t.name);
    setTypeDesc(t.description ?? "");
    setTypeWeightage(t.weightage !== null ? String(t.weightage) : "");
    setTypeActive(t.isActive);
    setTypeFormOpen(true);
  };

  const handleSaveTypeRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typeName.trim()) return;
    const weight = typeWeightage.trim() ? Number(typeWeightage) : null;
    if (editingTypeId) {
      setTypesList((prev) =>
        prev.map((t) =>
          t.id === editingTypeId
            ? {
                ...t,
                name: typeName.trim(),
                description: typeDesc.trim() || null,
                weightage: Number.isFinite(weight) ? weight : null,
                isActive: typeActive,
              }
            : t,
        ),
      );
    } else {
      setTypesList((prev) => [
        ...prev,
        {
          id: `type-${Date.now()}`,
          name: typeName.trim(),
          description: typeDesc.trim() || null,
          weightage: Number.isFinite(weight) ? weight : null,
          isActive: typeActive,
          sortOrder: prev.length + 1,
        },
      ]);
    }
    setTypeFormOpen(false);
    setEditingTypeId(null);
  };

  const handleDeleteType = (id: string) => {
    if (typesList.length <= 1) return;
    setTypesList((prev) => prev.filter((t) => t.id !== id));
  };

  const handleResetDefaults = () => {
    setCore({
      allowTeacherMarksEntry: true,
      requireApprovalBeforePublish: true,
      lockMarksAfterPublish: true,
      showRankOnReportCard: true,
      showClassAverage: true,
      notifyParentsOnPublish: true,
    });
    setExt(DEFAULT_EXTENDED);
    setTypesList(DEFAULT_TYPES);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      ...core,
      extended: ext,
      examTypes: typesList,
      resultRules,
      reportCardTemplates: templates,
    });
  };

  const topBand = gradingScale.bands[0]?.grade ?? "A+";
  const bottomBand = gradingScale.bands[gradingScale.bands.length - 1]?.grade ?? "F";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">6</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Setting Categories
              </p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">100%</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Configuration Status
              </p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {typesList.length}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Exam Types
              </p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <Star className="h-5 w-5" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {topBand} – {bottomBand}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Grading Scale ({gradingScale.bands.length} Grades)
              </p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-300">
              <Percent className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {ext.defaultPassingMarks}%
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Default Passing Marks
              </p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {ext.autoCalculateAfterMarksEntry ? "Auto" : "Manual"}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Result Calculation
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Row 1: General Examination Settings + Exam Types */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className={`${CARD_SURFACE} xl:col-span-5`}>
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              General Examination Settings
            </h2>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 items-center gap-3">
              <label htmlFor="es-default-type" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Default Exam Type
              </label>
              <select
                id="es-default-type"
                disabled={!canManageStructure}
                value={ext.defaultExamType}
                onChange={(e) => setExt((p) => ({ ...p, defaultExamType: e.target.value }))}
                className={INPUT_CLASS}
              >
                {typesList.map((t) => (
                  <option key={t.id} value={t.name}>{t.name}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 items-center gap-3">
              <label htmlFor="es-max-marks" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Maximum Marks (Default)
              </label>
              <input
                id="es-max-marks"
                type="number"
                min={10}
                max={1000}
                disabled={!canManageStructure}
                value={ext.defaultMaxMarks}
                onChange={(e) => setExt((p) => ({ ...p, defaultMaxMarks: Number(e.target.value) || 100 }))}
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-2 items-center gap-3">
              <label htmlFor="es-pass-marks" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Passing Marks (Default)
              </label>
              <input
                id="es-pass-marks"
                type="number"
                min={1}
                max={100}
                disabled={!canManageStructure}
                value={ext.defaultPassingMarks}
                onChange={(e) => setExt((p) => ({ ...p, defaultPassingMarks: Number(e.target.value) || 33 }))}
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-2 items-center gap-3">
              <label htmlFor="es-calc-method" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Result Calculation
              </label>
              <select
                id="es-calc-method"
                disabled={!canManageStructure}
                value={ext.resultCalculation}
                onChange={(e) =>
                  setExt((p) => ({
                    ...p,
                    resultCalculation: e.target.value as ExamSettingsExtendedConfig["resultCalculation"],
                  }))
                }
                className={INPUT_CLASS}
              >
                <option value="PERCENTAGE">Percentage Based</option>
                <option value="GPA">Grade Point (GPA)</option>
                <option value="MANUAL">Manual</option>
              </select>
            </div>

            <div className="grid grid-cols-2 items-center gap-3">
              <label htmlFor="es-decimals" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Decimal Places
              </label>
              <select
                id="es-decimals"
                disabled={!canManageStructure}
                value={ext.decimalPlaces}
                onChange={(e) => setExt((p) => ({ ...p, decimalPlaces: Number(e.target.value) }))}
                className={INPUT_CLASS}
              >
                <option value={0}>0 (e.g., 79)</option>
                <option value={1}>1 (e.g., 78.5)</option>
                <option value={2}>2 (e.g., 78.50)</option>
              </select>
            </div>
          </div>
        </section>

        {/* Exam Types Table */}
        <section className={`${CARD_SURFACE} xl:col-span-7`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Exam Types
              </h2>
            </div>

            {canManageStructure && (
              <button
                type="button"
                onClick={openAddType}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE0F4] bg-white px-3 py-1.5 text-xs font-bold text-[#7A38E5] hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#29D8F5]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Exam Type</span>
              </button>
            )}
          </div>

          {typeFormOpen && canManageStructure && (
            <div className="mt-3 rounded-xl border border-[#DCE0F4] bg-[#F9FAFE] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label htmlFor="et-name" className={LABEL_CLASS}>Exam Type Name</label>
                  <input
                    id="et-name"
                    value={typeName}
                    onChange={(e) => setTypeName(e.target.value)}
                    placeholder="e.g. Practical Exam"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="et-desc" className={LABEL_CLASS}>Description</label>
                  <input
                    id="et-desc"
                    value={typeDesc}
                    onChange={(e) => setTypeDesc(e.target.value)}
                    placeholder="Optional description"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="et-weight" className={LABEL_CLASS}>Weightage (%)</label>
                  <input
                    id="et-weight"
                    type="number"
                    min={0}
                    max={100}
                    value={typeWeightage}
                    onChange={(e) => setTypeWeightage(e.target.value)}
                    placeholder="Optional"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={typeActive}
                    onChange={(e) => setTypeActive(e.target.checked)}
                  />
                  <span>Active</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTypeFormOpen(false)}
                    className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveTypeRow}
                    className="rounded-lg bg-[#7A38E5] px-3 py-1 text-xs font-bold text-white"
                  >
                    {editingTypeId ? "Update Type" : "Add Type"}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="mt-3.5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-3">Exam Type</th>
                  <th className="py-2 pr-3">Description</th>
                  <th className="py-2 pr-3 text-center">Weightage</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {typesList.map((t, idx) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-2 font-semibold text-[#64748B]">{idx + 1}</td>
                    <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {t.name}
                    </td>
                    <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                      {t.description || "—"}
                    </td>
                    <td className="py-2.5 pr-3 text-center font-semibold text-[#475569] dark:text-[#CBD5E1]">
                      {t.weightage !== null ? `${t.weightage}%` : "–"}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          t.isActive
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-[#1E293B] dark:text-[#94A3B8]"
                        }`}
                      >
                        {t.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      {canManageStructure && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title={`Edit ${t.name}`}
                            onClick={() => openEditType(t)}
                            className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title={`Delete ${t.name}`}
                            onClick={() => handleDeleteType(t.id)}
                            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Row 2: Grading & Result Config + Marks & Validation Rules + Result Publishing & Access */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Grading & Result Configuration */}
        <section className={CARD_SURFACE}>
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Grading &amp; Result Configuration
            </h2>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Use Grading Scale</span>
              <ToggleSwitch
                checked={ext.useGradingScale}
                disabled={!canManageStructure}
                label="Use Grading Scale"
                onChange={(v) => setExt((p) => ({ ...p, useGradingScale: v }))}
              />
            </div>

            <div className="grid grid-cols-2 items-center gap-2">
              <label htmlFor="es-gs-label" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Grading Scale
              </label>
              <select
                id="es-gs-label"
                disabled={!canManageStructure}
                value={ext.gradingScaleLabel}
                onChange={(e) => setExt((p) => ({ ...p, gradingScaleLabel: e.target.value }))}
                className={INPUT_CLASS}
              >
                <option value="CBSE (A+ to F)">CBSE (A+ to F)</option>
                <option value="ICSE Scale">ICSE Scale</option>
                <option value="Custom School Scale">Custom School Scale</option>
              </select>
            </div>

            {(
              [
                { key: "calculateGpa", label: "Calculate Grade Point (GPA)" },
                { key: "includeGradeInResult", label: "Include Grade in Result" },
                { key: "includeOverallPercentage", label: "Include Overall Percentage" },
              ] as const
            ).map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">{item.label}</span>
                <ToggleSwitch
                  checked={ext[item.key]}
                  disabled={!canManageStructure}
                  label={item.label}
                  onChange={(v) => setExt((p) => ({ ...p, [item.key]: v }))}
                />
              </div>
            ))}

            <div className="grid grid-cols-2 items-center gap-2">
              <label htmlFor="es-pass-grade" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Pass Grade
              </label>
              <input
                id="es-pass-grade"
                disabled={!canManageStructure}
                value={ext.passGradeLabel}
                onChange={(e) => setExt((p) => ({ ...p, passGradeLabel: e.target.value }))}
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-2 items-center gap-2">
              <label htmlFor="es-fail-grade" className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Fail Grade
              </label>
              <input
                id="es-fail-grade"
                disabled={!canManageStructure}
                value={ext.failGradeLabel}
                onChange={(e) => setExt((p) => ({ ...p, failGradeLabel: e.target.value }))}
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </section>

        {/* Marks & Validation Rules */}
        <section className={CARD_SURFACE}>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Marks &amp; Validation Rules
            </h2>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            {(
              [
                { key: "preventMarksAboveMax", label: "Prevent marks above maximum" },
                { key: "preventNegativeMarks", label: "Prevent negative marks" },
                { key: "allowZeroMarks", label: "Allow zero marks" },
                { key: "markAbsentWhenNotAttended", label: "Mark 'Absent' for not attended" },
                {
                  key: "allowMarksCorrectionAfterSubmission",
                  label: "Allow marks correction after submission",
                },
                { key: "requireReasonForCorrection", label: "Require reason for correction" },
              ] as const
            ).map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">{item.label}</span>
                <ToggleSwitch
                  checked={ext[item.key]}
                  disabled={!canManageStructure}
                  label={item.label}
                  onChange={(v) => setExt((p) => ({ ...p, [item.key]: v }))}
                />
              </div>
            ))}

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-[#1E293B]">
              <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Allow teachers to enter marks
              </span>
              <ToggleSwitch
                checked={core.allowTeacherMarksEntry}
                disabled={!canManageStructure}
                label="Allow teachers to enter marks"
                onChange={(v) => setCore((p) => ({ ...p, allowTeacherMarksEntry: v }))}
              />
            </div>
          </div>
        </section>

        {/* Result Publishing & Access */}
        <section className={CARD_SURFACE}>
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Result Publishing &amp; Access
            </h2>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Require approval before publishing
              </span>
              <ToggleSwitch
                checked={core.requireApprovalBeforePublish}
                disabled={!canManageStructure}
                label="Require approval before publishing"
                onChange={(v) => setCore((p) => ({ ...p, requireApprovalBeforePublish: v }))}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Lock marks after result publication
              </span>
              <ToggleSwitch
                checked={core.lockMarksAfterPublish}
                disabled={!canManageStructure}
                label="Lock marks after result publication"
                onChange={(v) => setCore((p) => ({ ...p, lockMarksAfterPublish: v }))}
              />
            </div>

            {(
              [
                {
                  key: "autoCalculateAfterMarksEntry",
                  label: "Auto-calculate result after marks entry",
                },
                {
                  key: "allowResultRepublication",
                  label: "Allow result re-publication (with version)",
                },
                { key: "showResultsToStudents", label: "Show results to students" },
                { key: "showResultsToParents", label: "Show results to parents" },
                { key: "showSubjectWiseMarks", label: "Show subject-wise marks" },
              ] as const
            ).map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">{item.label}</span>
                <ToggleSwitch
                  checked={ext[item.key]}
                  disabled={!canManageStructure}
                  label={item.label}
                  onChange={(v) => setExt((p) => ({ ...p, [item.key]: v }))}
                />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 3: Report Card Settings + Notifications */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className={`${CARD_SURFACE} xl:col-span-7`}>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Report Card Settings
            </h2>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="space-y-3 text-xs sm:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#7A38E5]/25 bg-violet-50/60 px-3 py-2.5 dark:border-[#29D8F5]/30 dark:bg-violet-950/30">
                <div>
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Active Theme: {ext.reportCardTemplate || "Modern Indigo"}
                  </p>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Choose &amp; customize from 12 live print themes in Result Themes Studio.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== "undefined") {
                      window.dispatchEvent(
                        new CustomEvent("scholonix:workspace-tab", {
                          detail: { nav: "exams", value: "themes" },
                        }),
                      );
                    }
                  }}
                  className="shrink-0 rounded-xl bg-[#7A38E5] px-3 py-1.5 text-[11px] font-bold text-white hover:opacity-95 dark:bg-[#6D28D9]"
                >
                  Open Theme Studio &rarr;
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Include Attendance</span>
                <ToggleSwitch
                  checked={ext.includeAttendanceOnReportCard}
                  disabled={!canManageStructure}
                  label="Include Attendance"
                  onChange={(v) => setExt((p) => ({ ...p, includeAttendanceOnReportCard: v }))}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  Include Grade &amp; Grade Point
                </span>
                <ToggleSwitch
                  checked={ext.includeGradeAndGpOnReportCard}
                  disabled={!canManageStructure}
                  label="Include Grade & Grade Point"
                  onChange={(v) => setExt((p) => ({ ...p, includeGradeAndGpOnReportCard: v }))}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Include Remarks</span>
                <ToggleSwitch
                  checked={ext.includeRemarksOnReportCard}
                  disabled={!canManageStructure}
                  label="Include Remarks"
                  onChange={(v) => setExt((p) => ({ ...p, includeRemarksOnReportCard: v }))}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Show Class Rank</span>
                <ToggleSwitch
                  checked={core.showRankOnReportCard}
                  disabled={!canManageStructure}
                  label="Show Class Rank"
                  onChange={(v) => setCore((p) => ({ ...p, showRankOnReportCard: v }))}
                />
              </div>
            </div>

            <div className="space-y-2.5 text-xs sm:col-span-3">
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Signature Sections</p>
              {(
                [
                  { key: "signatureClassTeacher", label: "Class Teacher" },
                  { key: "signaturePrincipal", label: "Principal" },
                  { key: "signatureAcademicHead", label: "Academic Head" },
                ] as const
              ).map((sig) => (
                <label
                  key={sig.key}
                  className="flex items-center gap-2 font-semibold text-[#334155] dark:text-[#CBD5E1]"
                >
                  <input
                    type="checkbox"
                    disabled={!canManageStructure}
                    checked={ext[sig.key]}
                    onChange={(e) => setExt((p) => ({ ...p, [sig.key]: e.target.checked }))}
                  />
                  <span>{sig.label}</span>
                </label>
              ))}
            </div>

            <div className="space-y-2 text-xs sm:col-span-3">
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">School Branding</p>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center dark:border-[#1E293B] dark:bg-[#0B1222]">
                <BrandLogo asLink={false} className="mx-auto justify-center" />
              </div>
            </div>
          </div>
        </section>

        <section className={`${CARD_SURFACE} xl:col-span-5`}>
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Notifications
            </h2>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            {(
              [
                { key: "notifyOnResultPublication", label: "Notify on result publication" },
                { key: "notifyOnMarksCorrection", label: "Notify on marks correction" },
                {
                  key: "sendReportCardToParents",
                  label: "Send report card to parents (Email/Portal)",
                },
                { key: "examTimetableReminders", label: "Exam timetable reminders" },
              ] as const
            ).map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">{item.label}</span>
                <ToggleSwitch
                  checked={ext[item.key]}
                  disabled={!canManageStructure}
                  label={item.label}
                  onChange={(v) => setExt((p) => ({ ...p, [item.key]: v }))}
                />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 4: Synced Result Rules & Report Card Templates (Teacher App Parity) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className={`${CARD_SURFACE} xl:col-span-6`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Result Rules &amp; Policies
              </h2>
            </div>
            {typeof examSettings.extended?.settingsVersion === "number" && (
              <span className="rounded-full bg-[#F1ECFF] px-2.5 py-0.5 text-[11px] font-bold text-[#7028E4] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                v{examSettings.extended.settingsVersion}
              </span>
            )}
          </div>

          <div className="mt-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rr-overall" className={LABEL_CLASS}>Overall Min %</label>
                <input
                  id="rr-overall"
                  type="number"
                  min={0}
                  max={100}
                  disabled={!canManageStructure}
                  value={resultRules.overallMinPct}
                  onChange={(e) =>
                    setResultRules((r) => ({
                      ...r,
                      overallMinPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="rr-subject" className={LABEL_CLASS}>Subject Min %</label>
                <input
                  id="rr-subject"
                  type="number"
                  min={0}
                  max={100}
                  disabled={!canManageStructure}
                  value={resultRules.subjectMinPct}
                  onChange={(e) =>
                    setResultRules((r) => ({
                      ...r,
                      subjectMinPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">Subject-wise Passing</span>
              <ToggleSwitch
                checked={resultRules.subjectWisePassing}
                disabled={!canManageStructure}
                label="Subject-wise Passing"
                onChange={(v) => setResultRules((r) => ({ ...r, subjectWisePassing: v }))}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Grace Marks Policy (Max {resultRules.maxGraceMarks})
              </span>
              <ToggleSwitch
                checked={resultRules.graceMarksEnabled}
                disabled={!canManageStructure}
                label="Grace Marks Policy"
                onChange={(v) => setResultRules((r) => ({ ...r, graceMarksEnabled: v }))}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                Attendance Eligibility ({resultRules.minAttendancePct}%)
              </span>
              <ToggleSwitch
                checked={resultRules.attendanceEligibilityEnabled}
                disabled={!canManageStructure}
                label="Attendance Eligibility"
                onChange={(v) =>
                  setResultRules((r) => ({ ...r, attendanceEligibilityEnabled: v }))
                }
              />
            </div>

            {resultRules.customRules.length > 0 && (
              <div className="space-y-2 border-t border-[#E2E8F0] pt-3 dark:border-[#1E293B]">
                {resultRules.customRules.map((cr) => (
                  <div
                    key={cr.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 dark:border-[#1E293B] dark:bg-[#0D1025]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#0F172A] dark:text-[#F8FAFC]">{cr.name}</p>
                      <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">{cr.description}</p>
                    </div>
                    {canManageStructure && (
                      <button
                        type="button"
                        aria-label={`Remove ${cr.name}`}
                        onClick={() =>
                          setResultRules((r) => ({
                            ...r,
                            customRules: r.customRules.filter((x) => x.id !== cr.id),
                          }))
                        }
                        className="rounded-full bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {canManageStructure && (
              <div className="grid grid-cols-1 gap-2 border-t border-[#E2E8F0] pt-3 sm:grid-cols-12 dark:border-[#1E293B]">
                <input
                  type="text"
                  placeholder="Custom rule name"
                  value={newRuleName}
                  onChange={(e) => setNewRuleName(e.target.value)}
                  className={`${INPUT_CLASS} sm:col-span-4`}
                />
                <input
                  type="text"
                  placeholder="Condition & behavior"
                  value={newRuleDesc}
                  onChange={(e) => setNewRuleDesc(e.target.value)}
                  className={`${INPUT_CLASS} sm:col-span-5`}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newRuleName.trim().length < 2 || newRuleDesc.trim().length < 2) return;
                    const created: ExamCustomResultRule = {
                      id: `rule-${Date.now()}`,
                      name: newRuleName.trim(),
                      description: newRuleDesc.trim(),
                      enabled: true,
                      createdAt: new Date().toISOString(),
                    };
                    setResultRules((r) => ({ ...r, customRules: [...r.customRules, created] }));
                    setNewRuleName("");
                    setNewRuleDesc("");
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#7A38E5] px-3 py-2 text-xs font-bold text-white hover:opacity-90 sm:col-span-3"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            )}
          </div>
        </section>

        <section className={`${CARD_SURFACE} xl:col-span-6`}>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Report Card Templates ({templates.length})
            </h2>
          </div>

          <div className="mt-4 space-y-2.5 text-xs">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                  tpl.isDefault
                    ? "border-[#7A38E5]/60 bg-[#F6F2FF] dark:border-[#8B5CF6]/60 dark:bg-[#1D1538]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0D1025]"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-bold text-[#0F172A] dark:text-[#F8FAFC]">{tpl.name}</p>
                    {tpl.isDefault && (
                      <span className="rounded-full bg-[#7A38E5] px-2 py-0.5 text-[10px] font-bold text-white">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {tpl.description}
                  </p>
                </div>

                {canManageStructure && (
                  <div className="flex items-center gap-1.5">
                    {!tpl.isDefault && (
                      <button
                        type="button"
                        onClick={() =>
                          setTemplates((prev) =>
                            prev.map((x) => ({ ...x, isDefault: x.id === tpl.id })),
                          )
                        }
                        className="rounded-lg border border-[#DCE0F4] bg-white px-2 py-1 text-[10px] font-bold text-[#4666E5] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#C4B5FD]"
                      >
                        Set Default
                      </button>
                    )}
                    {!tpl.isDefault && (
                      <button
                        type="button"
                        aria-label={`Delete ${tpl.name}`}
                        onClick={() =>
                          setTemplates((prev) => prev.filter((x) => x.id !== tpl.id))
                        }
                        className="rounded-full bg-rose-50 p-1.5 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}

            {canManageStructure && (
              <div className="grid grid-cols-1 gap-2 border-t border-[#E2E8F0] pt-3 sm:grid-cols-12 dark:border-[#1E293B]">
                <input
                  type="text"
                  placeholder="New template name"
                  value={newTplName}
                  onChange={(e) => setNewTplName(e.target.value)}
                  className={`${INPUT_CLASS} sm:col-span-4`}
                />
                <input
                  type="text"
                  placeholder="Description"
                  value={newTplDesc}
                  onChange={(e) => setNewTplDesc(e.target.value)}
                  className={`${INPUT_CLASS} sm:col-span-5`}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newTplName.trim().length < 2) return;
                    setTemplates((prev) => [
                      ...prev,
                      {
                        id: `tpl-${Date.now()}`,
                        name: newTplName.trim(),
                        schoolName: "ScholoNix Academy",
                        schoolAddress: "Main Campus",
                        description: newTplDesc.trim() || "Custom report card template.",
                        includeRankAndAttendance: true,
                        includeRemarks: true,
                        includeSignatures: true,
                        isDefault: false,
                        status: "Active",
                        updatedAt: new Date().toISOString().slice(0, 10),
                      },
                    ]);
                    setNewTplName("");
                    setNewTplDesc("");
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#4666E5] px-3 py-2 text-xs font-bold text-white hover:opacity-90 sm:col-span-3"
                >
                  <Plus className="h-3.5 w-3.5" /> Create
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Footer Actions */}
      {canManageStructure && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE0F4] bg-white px-4 py-2.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset to Default</span>
          </button>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{busy ? "Saving..." : "Save Settings"}</span>
          </button>
        </div>
      )}
    </form>
  );
}
