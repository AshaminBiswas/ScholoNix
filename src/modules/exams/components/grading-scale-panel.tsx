"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Calculator,
  CheckCircle2,
  Copy,
  Download,
  Layers,
  Pencil,
  Percent,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Star,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { createDefaultGradingScale } from "@/modules/exams/calculator";
import type {
  GradingScaleBand,
  GradingScaleConfig,
  GradingScaleExtraSettings,
  RoundingMode,
} from "@/modules/exams/types";

interface GradingScalePanelProps {
  gradingScale: GradingScaleConfig;
  canManageStructure: boolean;
  busy: boolean;
  onSaveGradingScale: (input: {
    roundingMode: RoundingMode;
    overallPassPercentage: number;
    bands: GradingScaleBand[];
    settings: GradingScaleExtraSettings;
  }) => Promise<boolean>;
  onErrorBanner: (message: string) => void;
}

const CARD_SURFACE =
  "rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

const GRADE_PILL_TONES = [
  "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
  "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300",
  "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  "bg-lime-50 text-lime-700 dark:bg-lime-950/60 dark:text-lime-300",
  "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  "bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300",
  "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300",
];

const DEFAULT_EXTRA_SETTINGS: GradingScaleExtraSettings = {
  gradingMethod: "PERCENTAGE",
  defaultTotalMarks: 100,
  passGrade: "D+",
  failGrade: "F",
  autoCalculatePercentage: true,
  autoAssignGrade: true,
  calculateGpa: true,
  includeInOverallResult: true,
};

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

export function GradingScalePanel({
  gradingScale,
  canManageStructure,
  busy,
  onSaveGradingScale,
  onErrorBanner,
}: GradingScalePanelProps) {
  const [bands, setBands] = useState<GradingScaleBand[]>(gradingScale.bands);
  const [roundingMode, setRoundingMode] = useState<RoundingMode>(gradingScale.roundingMode);
  const [overallPassPct, setOverallPassPct] = useState<string>(
    String(gradingScale.overallPassPercentage),
  );
  const [extraSettings, setExtraSettings] = useState<GradingScaleExtraSettings>(
    gradingScale.settings ?? DEFAULT_EXTRA_SETTINGS,
  );

  // Inline Add / Edit Band Form
  const [bandFormOpen, setBandFormOpen] = useState(false);
  const [editingBandId, setEditingBandId] = useState<string | null>(null);
  const [bandGrade, setBandGrade] = useState("");
  const [bandMin, setBandMin] = useState("");
  const [bandMax, setBandMax] = useState("");
  const [bandGp, setBandGp] = useState("");
  const [bandRemark, setBandRemark] = useState("");
  const [bandPassing, setBandPassing] = useState(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sortedBands = useMemo(
    () => [...bands].sort((a, b) => b.minPercentage - a.minPercentage),
    [bands],
  );

  const kpis = useMemo(() => {
    const highestGp =
      sortedBands.length > 0 ? Math.max(...sortedBands.map((b) => b.gradePoint)) : 0;
    const avgGp =
      sortedBands.length > 0
        ? Math.round(
            (sortedBands.reduce((s, b) => s + b.gradePoint, 0) / sortedBands.length) * 10,
          ) / 10
        : 0;
    const topBand = sortedBands[0];
    return {
      totalGrades: sortedBands.length,
      passingPct: Number(overallPassPct) || 33,
      highestGp: highestGp.toFixed(1),
      avgGp: avgGp.toFixed(1),
      topLabel: topBand ? `${topBand.grade} Grade Range` : "Top Grade Range",
      topRange: topBand ? `${topBand.minPercentage} – ${topBand.maxPercentage}%` : "—",
    };
  }, [sortedBands, overallPassPct]);

  const openAddBand = () => {
    setEditingBandId(null);
    setBandGrade("");
    setBandMin("0");
    setBandMax("100");
    setBandGp("5.0");
    setBandRemark("Good");
    setBandPassing(true);
    setBandFormOpen(true);
  };

  const openEditBand = (b: GradingScaleBand) => {
    setEditingBandId(b.id);
    setBandGrade(b.grade);
    setBandMin(String(b.minPercentage));
    setBandMax(String(b.maxPercentage));
    setBandGp(String(b.gradePoint));
    setBandRemark(b.remark);
    setBandPassing(b.isPassing);
    setBandFormOpen(true);
  };

  const handleSaveBandRow = (e: React.FormEvent) => {
    e.preventDefault();
    const min = Number(bandMin);
    const max = Number(bandMax);
    const gp = Number(bandGp);
    if (!bandGrade.trim() || !Number.isFinite(min) || !Number.isFinite(max) || max < min) {
      onErrorBanner("Provide a valid grade label and percentage range (max >= min).");
      return;
    }
    const nextBand: GradingScaleBand = {
      id: editingBandId ?? `band-${Date.now()}`,
      grade: bandGrade.trim(),
      minPercentage: min,
      maxPercentage: max,
      gradePoint: Number.isFinite(gp) ? gp : 0,
      remark: bandRemark.trim() || "Satisfactory",
      isPassing: bandPassing,
    };
    if (editingBandId) {
      setBands((prev) => prev.map((b) => (b.id === editingBandId ? nextBand : b)));
    } else {
      if (bands.length >= 12) {
        onErrorBanner("Maximum 12 grade bands allowed.");
        return;
      }
      setBands((prev) => [...prev, nextBand]);
    }
    setBandFormOpen(false);
    setEditingBandId(null);
  };

  const handleDeleteBand = (id: string) => {
    if (bands.length <= 2) {
      onErrorBanner("At least 2 grade bands are required.");
      return;
    }
    setBands((prev) => prev.filter((b) => b.id !== id));
  };

  const handleExportJson = (suffix = "grading-scale") => {
    if (typeof window === "undefined") return;
    const payload = {
      roundingMode,
      overallPassPercentage: Number(overallPassPct) || 33,
      settings: extraSettings,
      bands: sortedBands,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${suffix}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as {
        bands?: GradingScaleBand[];
        roundingMode?: RoundingMode;
        overallPassPercentage?: number;
        settings?: GradingScaleExtraSettings;
      };
      if (!Array.isArray(parsed.bands) || parsed.bands.length < 2) {
        onErrorBanner("Imported JSON must contain at least 2 valid grade bands.");
        return;
      }
      setBands(parsed.bands);
      if (parsed.roundingMode) setRoundingMode(parsed.roundingMode);
      if (parsed.overallPassPercentage) setOverallPassPct(String(parsed.overallPassPercentage));
      if (parsed.settings) setExtraSettings({ ...DEFAULT_EXTRA_SETTINGS, ...parsed.settings });
    } catch {
      onErrorBanner("Invalid JSON file for grading scale import.");
    }
  };

  const handleResetToSystem = () => {
    const def = createDefaultGradingScale();
    setBands(def.bands);
    setRoundingMode(def.roundingMode);
    setOverallPassPct(String(def.overallPassPercentage));
    setExtraSettings(DEFAULT_EXTRA_SETTINGS);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await onSaveGradingScale({
      roundingMode,
      overallPassPercentage: Number(overallPassPct) || 33,
      bands: sortedBands,
      settings: extraSettings,
    });
  };

  const passingOptions = sortedBands.filter((b) => b.isPassing);
  const failingOptions = sortedBands.filter((b) => !b.isPassing);

  return (
    <div className="space-y-4">
      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.totalGrades}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Grades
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
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.passingPct}%
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Passing Criteria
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
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.highestGp}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Highest Grade Point
              </p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <BarChart3 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.avgGp}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Average Grade Point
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
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.topRange}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                {kpis.topLabel}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 2-Column Content */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 8 cols: Grade Configuration + Preview */}
        <div className="space-y-4 xl:col-span-8">
          <section className={CARD_SURFACE}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Grade Configuration (Out of {extraSettings.defaultTotalMarks})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canManageStructure && (
                  <button
                    type="button"
                    onClick={openAddBand}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#DCE0F4] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Grade</span>
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={handleImportJson}
                />
                {canManageStructure && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#DCE0F4] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Import</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleExportJson("grading-scale")}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#DCE0F4] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export</span>
                </button>
              </div>
            </div>

            {/* Inline Add / Edit Grade Band Form */}
            {bandFormOpen && canManageStructure && (
              <form
                onSubmit={handleSaveBandRow}
                className="mt-4 rounded-xl border border-[#DCE0F4] bg-[#F9FAFE] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
                  <div>
                    <label htmlFor="band-grade" className={LABEL_CLASS}>Grade</label>
                    <input
                      id="band-grade"
                      required
                      maxLength={8}
                      value={bandGrade}
                      onChange={(e) => setBandGrade(e.target.value)}
                      placeholder="A+"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="band-min" className={LABEL_CLASS}>Min %</label>
                    <input
                      id="band-min"
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      required
                      value={bandMin}
                      onChange={(e) => setBandMin(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="band-max" className={LABEL_CLASS}>Max %</label>
                    <input
                      id="band-max"
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      required
                      value={bandMax}
                      onChange={(e) => setBandMax(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="band-gp" className={LABEL_CLASS}>Grade Point</label>
                    <input
                      id="band-gp"
                      type="number"
                      min={0}
                      max={10}
                      step="0.1"
                      required
                      value={bandGp}
                      onChange={(e) => setBandGp(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="band-remark" className={LABEL_CLASS}>Remarks</label>
                    <input
                      id="band-remark"
                      required
                      value={bandRemark}
                      onChange={(e) => setBandRemark(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="band-result" className={LABEL_CLASS}>Result</label>
                    <select
                      id="band-result"
                      value={bandPassing ? "PASS" : "FAIL"}
                      onChange={(e) => setBandPassing(e.target.value === "PASS")}
                      className={INPUT_CLASS}
                    >
                      <option value="PASS">Pass</option>
                      <option value="FAIL">Fail</option>
                    </select>
                  </div>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setBandFormOpen(false)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-1.5 text-xs font-bold text-white"
                  >
                    {editingBandId ? "Update Band" : "Add Band"}
                  </button>
                </div>
              </form>
            )}

            {/* Bands Table */}
            <div className="mt-3.5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-3">Grade</th>
                    <th className="py-2 pr-3">Percentage Range</th>
                    <th className="py-2 pr-3 text-center">Grade Point (GP)</th>
                    <th className="py-2 pr-3">Remarks</th>
                    <th className="py-2 pr-3">Result</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {sortedBands.map((b, idx) => {
                    const pillTone = GRADE_PILL_TONES[idx % GRADE_PILL_TONES.length]!;
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/60 dark:hover:bg-[#0B1222]/70">
                        <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`inline-flex min-w-[2.5rem] justify-center rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${pillTone}`}>
                            {b.grade}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {b.minPercentage.toFixed(2)} – {b.maxPercentage.toFixed(2)} %
                        </td>
                        <td className="py-2.5 pr-3 text-center font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {b.gradePoint.toFixed(1)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {b.remark}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              b.isPassing
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            }`}
                          >
                            {b.isPassing ? "Pass" : "Fail"}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          {canManageStructure && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                title={`Edit ${b.grade}`}
                                onClick={() => openEditBand(b)}
                                className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title={`Delete ${b.grade}`}
                                onClick={() => handleDeleteBand(b.id)}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Grading Scale Preview */}
          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Grading Scale Preview
              </h2>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
              {sortedBands.map((b, idx) => {
                const tone = GRADE_PILL_TONES[idx % GRADE_PILL_TONES.length]!;
                return (
                  <div
                    key={b.id}
                    className={`rounded-xl border border-slate-100 p-3 text-center dark:border-[#1E293B] ${tone}`}
                  >
                    <p className="text-sm font-extrabold">{b.grade}</p>
                    <p className="mt-0.5 text-[10px] font-semibold opacity-90">
                      {b.minPercentage} – {b.maxPercentage}%
                    </p>
                    <p className="mt-0.5 text-[10px] font-bold">GP: {b.gradePoint.toFixed(1)}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right 4 cols: Grading Settings + Result Calculation Rules + Quick Actions */}
        <div className="space-y-4 xl:col-span-4">
          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Grading Settings
              </h2>
            </div>

            <div className="mt-3.5 space-y-3 text-xs">
              <div>
                <label htmlFor="gs-method" className={LABEL_CLASS}>Grading Method</label>
                <select
                  id="gs-method"
                  disabled={!canManageStructure}
                  value={extraSettings.gradingMethod}
                  onChange={(e) =>
                    setExtraSettings((prev) => ({
                      ...prev,
                      gradingMethod: e.target.value as GradingScaleExtraSettings["gradingMethod"],
                    }))
                  }
                  className={INPUT_CLASS}
                >
                  <option value="PERCENTAGE">Percentage Based</option>
                  <option value="GPA">Grade Point (GPA)</option>
                  <option value="LETTER">Letter Grade</option>
                </select>
              </div>

              <div>
                <label htmlFor="gs-rounding" className={LABEL_CLASS}>Rounding Mode</label>
                <select
                  id="gs-rounding"
                  disabled={!canManageStructure}
                  value={roundingMode}
                  onChange={(e) => setRoundingMode(e.target.value as RoundingMode)}
                  className={INPUT_CLASS}
                >
                  <option value="NEAREST">Nearest Integer</option>
                  <option value="NONE">Exact Decimal</option>
                  <option value="FLOOR">Floor</option>
                  <option value="CEIL">Ceiling</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="gs-total-marks" className={LABEL_CLASS}>Total Marks (Default)</label>
                  <input
                    id="gs-total-marks"
                    type="number"
                    min={10}
                    max={1000}
                    disabled={!canManageStructure}
                    value={extraSettings.defaultTotalMarks}
                    onChange={(e) =>
                      setExtraSettings((prev) => ({
                        ...prev,
                        defaultTotalMarks: Number(e.target.value) || 100,
                      }))
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="gs-passing-marks" className={LABEL_CLASS}>Passing Marks (%)</label>
                  <input
                    id="gs-passing-marks"
                    type="number"
                    min={1}
                    max={100}
                    disabled={!canManageStructure}
                    value={overallPassPct}
                    onChange={(e) => setOverallPassPct(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="gs-pass-grade" className={LABEL_CLASS}>Pass Grade</label>
                  <select
                    id="gs-pass-grade"
                    disabled={!canManageStructure}
                    value={extraSettings.passGrade}
                    onChange={(e) =>
                      setExtraSettings((prev) => ({ ...prev, passGrade: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  >
                    {passingOptions.map((b) => (
                      <option key={b.id} value={b.grade}>
                        {b.grade} ({b.minPercentage}%+)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="gs-fail-grade" className={LABEL_CLASS}>Fail Grade</label>
                  <select
                    id="gs-fail-grade"
                    disabled={!canManageStructure}
                    value={extraSettings.failGrade}
                    onChange={(e) =>
                      setExtraSettings((prev) => ({ ...prev, failGrade: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  >
                    {(failingOptions.length > 0 ? failingOptions : sortedBands).map((b) => (
                      <option key={b.id} value={b.grade}>
                        {b.grade} (Below {overallPassPct}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </section>

          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Result Calculation Rules
              </h2>
            </div>

            <div className="mt-3.5 space-y-3 text-xs">
              {(
                [
                  {
                    key: "autoCalculatePercentage",
                    label: "Calculate percentage automatically",
                  },
                  {
                    key: "autoAssignGrade",
                    label: "Assign grade automatically",
                  },
                  {
                    key: "calculateGpa",
                    label: "Calculate grade point (GPA)",
                  },
                  {
                    key: "includeInOverallResult",
                    label: "Include in overall result (Total/Percentage)",
                  },
                ] as const
              ).map((rule) => (
                <div key={rule.key} className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    {rule.label}
                  </span>
                  <ToggleSwitch
                    checked={extraSettings[rule.key]}
                    disabled={!canManageStructure}
                    label={rule.label}
                    onChange={(next) =>
                      setExtraSettings((prev) => ({ ...prev, [rule.key]: next }))
                    }
                  />
                </div>
              ))}
            </div>
          </section>

          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Quick Actions
              </h2>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!canManageStructure}
                onClick={openAddBand}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Plus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Add Grade</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportJson("grading-scale-copy")}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Copy className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Duplicate Scale</span>
              </button>

              <button
                type="button"
                disabled={!canManageStructure || busy}
                onClick={() => void handleSubmit()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Set as Default</span>
              </button>

              <button
                type="button"
                disabled={!canManageStructure}
                onClick={handleResetToSystem}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <RotateCcw className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span>Reset to System</span>
              </button>
            </div>

            {canManageStructure && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSubmit()}
                className="mt-3.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{busy ? "Saving..." : "Save Grading Scale"}</span>
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
