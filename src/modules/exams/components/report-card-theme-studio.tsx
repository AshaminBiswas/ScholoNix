"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Eye,
  FileDown,
  Lock,
  Palette,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  DEMO_REPORT_CARD_SAMPLE,
  REPORT_CARD_THEME_PRESETS,
  createDefaultReportCardThemeConfig,
  resolveEffectiveReportCardTheme,
  type ReportCardBorderStyle,
  type ReportCardCustomizationConfig,
  type ReportCardFontStyle,
  type ReportCardHeaderStyle,
  type ReportCardThemePreset,
} from "@/modules/exams/report-card-themes";
import type { CalculatedStudentExamResult, ExamRecord } from "@/modules/exams/types";

interface StudioSchoolBrand {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  uniqueId?: string | null;
  affiliationBoard?: string | null;
  city?: string | null;
  state?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
}

interface ReportCardThemeStudioProps {
  schoolName: string;
  canActivateSchoolTheme: boolean;
  previewExam?: ExamRecord | null;
  previewResult?: CalculatedStudentExamResult | null;
  onFeedback: (kind: "success" | "error", text: string) => void;
  onActiveThemeChanged?: () => void;
}

const CARD_SURFACE =
  "rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

const BORDER_OPTIONS: Array<{ id: ReportCardBorderStyle; label: string }> = [
  { id: "double-frame", label: "Double Frame" },
  { id: "ornate", label: "Ornate Corners" },
  { id: "bold-frame", label: "Bold Institutional" },
  { id: "corner-accent", label: "Corner Accent" },
  { id: "left-stripe", label: "Left Stripe" },
  { id: "hairline", label: "Hairline Print" },
  { id: "minimal", label: "Minimal Top Rule" },
  { id: "none", label: "No Border" },
];

const HEADER_OPTIONS: Array<{ id: ReportCardHeaderStyle; label: string }> = [
  { id: "banner", label: "Full Banner" },
  { id: "centered-crest", label: "Centered Crest" },
  { id: "split-modern", label: "Split Modern" },
  { id: "ribbon", label: "Ribbon Masthead" },
  { id: "editorial", label: "Editorial Accent" },
  { id: "certificate", label: "Formal Certificate" },
];

export function ReportCardThemeStudio({
  schoolName,
  canActivateSchoolTheme,
  previewExam,
  previewResult,
  onFeedback,
  onActiveThemeChanged,
}: ReportCardThemeStudioProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTheme, setActiveTheme] = useState<ReportCardCustomizationConfig>(() =>
    createDefaultReportCardThemeConfig("modern-indigo"),
  );
  const [draft, setDraft] = useState<ReportCardCustomizationConfig>(() =>
    createDefaultReportCardThemeConfig("modern-indigo"),
  );
  const [customThemes, setCustomThemes] = useState<ReportCardCustomizationConfig[]>([]);
  const [schoolBrand, setSchoolBrand] = useState<StudioSchoolBrand>({
    id: "",
    name: schoolName,
    slug: "",
  });
  const [themeRevision, setThemeRevision] = useState(1);
  const [presetNameInput, setPresetNameInput] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | ReportCardThemePreset["category"]>("ALL");
  const [useLiveStudent, setUseLiveStudent] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch("/api/school/exams/report-card/themes")
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load report card themes.");
        return (await res.json()) as {
          activeTheme: ReportCardCustomizationConfig;
          customThemes: ReportCardCustomizationConfig[];
          themeRevision: number;
          schoolBrand: StudioSchoolBrand;
        };
      })
      .then((data) => {
        if (!active) return;
        const resolvedActive = resolveEffectiveReportCardTheme(data.activeTheme);
        setActiveTheme(resolvedActive);
        setDraft(resolvedActive);
        setCustomThemes(data.customThemes ?? []);
        setThemeRevision(data.themeRevision ?? 1);
        if (data.schoolBrand) setSchoolBrand(data.schoolBrand);
      })
      .catch((err) => {
        if (!active) return;
        onFeedback("error", err instanceof Error ? err.message : "Failed to load theme studio.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visiblePresets = useMemo(() => {
    if (categoryFilter === "ALL") return REPORT_CARD_THEME_PRESETS;
    return REPORT_CARD_THEME_PRESETS.filter((p) => p.category === categoryFilter);
  }, [categoryFilter]);

  const demoPdfUrl = useMemo(() => {
    const encoded = encodeURIComponent(JSON.stringify(draft));
    return `/api/school/exams/report-card/pdf?demo=1&disposition=inline&config=${encoded}`;
  }, [draft]);

  const demoDownloadUrl = useMemo(() => {
    const encoded = encodeURIComponent(JSON.stringify(draft));
    return `/api/school/exams/report-card/pdf?demo=1&disposition=attachment&config=${encoded}`;
  }, [draft]);

  const displayExam = useLiveStudent && previewExam ? previewExam : DEMO_REPORT_CARD_SAMPLE.exam;
  const displayResult =
    useLiveStudent && previewResult ? previewResult : DEMO_REPORT_CARD_SAMPLE.result;

  const applyPresetBase = (preset: ReportCardThemePreset) => {
    setDraft((prev) => ({
      ...prev,
      presetId: undefined,
      presetName: undefined,
      themeId: preset.id,
      primaryHex: preset.primaryHex,
      secondaryHex: preset.secondaryHex,
      accentHex: preset.accentHex,
      borderStyle: preset.borderStyle,
      headerStyle: preset.headerStyle,
      fontStyle: preset.fontStyle,
      motto: prev.motto.trim() ? prev.motto : preset.defaultMotto,
      compactSinglePage: preset.compactSinglePage,
    }));
  };

  const handleSavePreset = async () => {
    const cleanName = presetNameInput.trim();
    if (cleanName.length < 2) {
      onFeedback("error", "Enter a name (at least 2 characters) to save this custom theme preset.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/school/exams/report-card/themes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "SAVE_TEACHER_PRESET",
          config: { ...draft, presetName: cleanName },
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        customThemes?: ReportCardCustomizationConfig[];
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Could not save custom preset.");
      }
      setCustomThemes(json.customThemes ?? []);
      setPresetNameInput("");
      onFeedback("success", `Saved custom preset "${cleanName}". Authorized admins can activate it for the school.`);
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Failed to save custom preset.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    setSaving(true);
    try {
      const res = await fetch("/api/school/exams/report-card/themes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "DELETE_CUSTOM_PRESET", presetId }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        customThemes?: ReportCardCustomizationConfig[];
      };
      if (!res.ok || !json.success) throw new Error(json.error || "Delete failed.");
      setCustomThemes(json.customThemes ?? []);
      onFeedback("success", "Removed custom theme preset.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Failed to remove preset.");
    } finally {
      setSaving(false);
    }
  };

  const handleActivateSchoolTheme = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/school/exams/report-card/themes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "ACTIVATE_SCHOOL_THEME",
          config: draft,
          regeneratePublished: true,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        activeTheme?: ReportCardCustomizationConfig;
        themeRevision?: number;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to activate school theme.");
      }
      const nextActive = resolveEffectiveReportCardTheme(json.activeTheme ?? draft);
      setActiveTheme(nextActive);
      setDraft(nextActive);
      if (json.themeRevision) setThemeRevision(json.themeRevision);
      onFeedback(
        "success",
        `Activated "${REPORT_CARD_THEME_PRESETS.find((p) => p.id === nextActive.themeId)?.name ?? nextActive.themeId}" (rev ${json.themeRevision ?? themeRevision + 1}) for all school report cards.`,
      );
      onActiveThemeChanged?.();
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Could not activate school theme.");
    } finally {
      setSaving(false);
    }
  };

  const addressText = [schoolBrand.city, schoolBrand.state].filter(Boolean).join(", ");
  const affiliationText = [
    schoolBrand.affiliationBoard ? `Board: ${schoolBrand.affiliationBoard}` : "",
    schoolBrand.uniqueId ? `Code: ${schoolBrand.uniqueId}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  if (loading) {
    return (
      <div className={CARD_SURFACE}>
        <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
          <RefreshCw className="h-4 w-4 animate-spin text-[#7A38E5]" />
          <span>Loading 12 customizable report card themes...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Role Status Strip */}
      <div className={`${CARD_SURFACE} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#29D8F5]">
            <Palette className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Result Theme Studio &middot; 12 Customizable Themes
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Active School Theme:{" "}
              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {REPORT_CARD_THEME_PRESETS.find((p) => p.id === activeTheme.themeId)?.name ??
                  activeTheme.themeId}
              </span>{" "}
              (rev {themeRevision}). School logo, address, board &amp; student details auto-populate.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={demoPdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Preview / Print Demo PDF</span>
          </a>
          <a
            href={demoDownloadUrl}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <FileDown className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span>Download Demo</span>
          </a>
          {canActivateSchoolTheme ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleActivateSchoolTheme()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Set as School Active Theme</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              <Lock className="h-3.5 w-3.5" />
              <span>Save preset for Admin approval</span>
            </span>
          )}
        </div>
      </div>

      {/* 12-Theme Gallery */}
      <section className={CARD_SURFACE}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
              Select a Base Theme ({visiblePresets.length} / 12)
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["ALL", "CLASSIC", "MODERN", "PRESTIGE", "PRINT"] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  categoryFilter === cat
                    ? "bg-[#7A38E5] text-white"
                    : "border border-slate-200 bg-white text-[#475569] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                }`}
              >
                {cat === "ALL" ? "All 12" : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visiblePresets.map((preset) => {
            const isSelected = draft.themeId === preset.id;
            const isSchoolActive = activeTheme.themeId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPresetBase(preset)}
                className={`group rounded-2xl border p-3 text-left transition ${
                  isSelected
                    ? "border-[#7A38E5] bg-violet-50/60 ring-2 ring-[#7A38E5]/20 dark:border-[#29D8F5] dark:bg-violet-950/30"
                    : "border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#7A38E5]/60 dark:border-[#1E293B] dark:bg-[#0B1222]"
                }`}
              >
                {/* Mini Theme Thumbnail */}
                <div className="mb-2.5 overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#334155]">
                  <div
                    className="flex h-6 items-center justify-between px-2"
                    style={{ backgroundColor: preset.primaryHex }}
                  >
                    <span className="h-2 w-12 rounded-xs bg-white/90" />
                    <span
                      className="h-2 w-5 rounded-xs"
                      style={{ backgroundColor: preset.secondaryHex }}
                    />
                  </div>
                  <div className="space-y-1 p-2">
                    <div className="flex gap-1">
                      <span
                        className="h-1.5 w-8 rounded-xs"
                        style={{ backgroundColor: preset.accentHex }}
                      />
                      <span className="h-1.5 flex-1 rounded-xs bg-slate-200" />
                    </div>
                    <div className="h-1 w-full rounded-xs bg-slate-100" />
                    <div className="h-1 w-4/5 rounded-xs bg-slate-100" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {preset.name}
                  </span>
                  <div className="flex items-center gap-1">
                    {isSchoolActive && (
                      <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                        Active
                      </span>
                    )}
                    {isSelected && (
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#7A38E5] text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-1 line-clamp-2 text-[10.5px] leading-snug text-[#64748B] dark:text-[#94A3B8]">
                  {preset.tagline}
                </p>
                <div className="mt-2 flex items-center gap-1.5">
                  {[preset.primaryHex, preset.secondaryHex, preset.accentHex].map((hex) => (
                    <span
                      key={hex}
                      className="h-3 w-3 rounded-full border border-slate-300 dark:border-slate-600"
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                  <span className="ml-auto text-[10px] font-semibold uppercase text-[#64748B] dark:text-[#94A3B8]">
                    {preset.fontStyle}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Saved Teacher Custom Presets */}
        {customThemes.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-3 dark:border-[#1E293B]">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]">
              Saved Custom Presets ({customThemes.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {customThemes.map((preset) => (
                <div
                  key={preset.presetId}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs dark:border-[#334155] dark:bg-[#0B1222]"
                >
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: preset.primaryHex }}
                  />
                  <button
                    type="button"
                    onClick={() => setDraft(resolveEffectiveReportCardTheme(preset))}
                    className="font-bold text-[#0F172A] hover:text-[#7A38E5] dark:text-[#F8FAFC]"
                  >
                    {preset.presetName || preset.themeId}
                  </button>
                  {preset.presetId && (
                    <button
                      type="button"
                      aria-label={`Delete preset ${preset.presetName || preset.themeId}`}
                      onClick={() => void handleDeletePreset(preset.presetId!)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Customization Controls + Live Demo Preview */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Controls (6 cols) */}
        <section className={`${CARD_SURFACE} space-y-4 xl:col-span-6`}>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
            Customize Colors, Layout &amp; School Elements
          </h3>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="rc-primary-hex" className={LABEL_CLASS}>Primary</label>
              <div className="flex items-center gap-1.5">
                <input
                  id="rc-primary-hex"
                  type="color"
                  value={draft.primaryHex}
                  onChange={(e) => setDraft((d) => ({ ...d, primaryHex: e.target.value.toUpperCase() }))}
                  className="h-9 w-10 cursor-pointer rounded-lg border border-slate-300 bg-transparent p-0.5 dark:border-[#334155]"
                />
                <input
                  type="text"
                  value={draft.primaryHex}
                  aria-label="Primary hex"
                  onChange={(e) => setDraft((d) => ({ ...d, primaryHex: e.target.value.toUpperCase() }))}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="rc-secondary-hex" className={LABEL_CLASS}>Secondary</label>
              <div className="flex items-center gap-1.5">
                <input
                  id="rc-secondary-hex"
                  type="color"
                  value={draft.secondaryHex}
                  onChange={(e) => setDraft((d) => ({ ...d, secondaryHex: e.target.value.toUpperCase() }))}
                  className="h-9 w-10 cursor-pointer rounded-lg border border-slate-300 bg-transparent p-0.5 dark:border-[#334155]"
                />
                <input
                  type="text"
                  value={draft.secondaryHex}
                  aria-label="Secondary hex"
                  onChange={(e) => setDraft((d) => ({ ...d, secondaryHex: e.target.value.toUpperCase() }))}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="rc-accent-hex" className={LABEL_CLASS}>Accent</label>
              <div className="flex items-center gap-1.5">
                <input
                  id="rc-accent-hex"
                  type="color"
                  value={draft.accentHex}
                  onChange={(e) => setDraft((d) => ({ ...d, accentHex: e.target.value.toUpperCase() }))}
                  className="h-9 w-10 cursor-pointer rounded-lg border border-slate-300 bg-transparent p-0.5 dark:border-[#334155]"
                />
                <input
                  type="text"
                  value={draft.accentHex}
                  aria-label="Accent hex"
                  onChange={(e) => setDraft((d) => ({ ...d, accentHex: e.target.value.toUpperCase() }))}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="rc-header-style" className={LABEL_CLASS}>Header Layout</label>
              <select
                id="rc-header-style"
                value={draft.headerStyle}
                onChange={(e) => setDraft((d) => ({ ...d, headerStyle: e.target.value as ReportCardHeaderStyle }))}
                className={INPUT_CLASS}
              >
                {HEADER_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rc-border-style" className={LABEL_CLASS}>Border Frame</label>
              <select
                id="rc-border-style"
                value={draft.borderStyle}
                onChange={(e) => setDraft((d) => ({ ...d, borderStyle: e.target.value as ReportCardBorderStyle }))}
                className={INPUT_CLASS}
              >
                {BORDER_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rc-font-style" className={LABEL_CLASS}>Typography</label>
              <select
                id="rc-font-style"
                value={draft.fontStyle}
                onChange={(e) => setDraft((d) => ({ ...d, fontStyle: e.target.value as ReportCardFontStyle }))}
                className={INPUT_CLASS}
              >
                <option value="sans">Modern Sans (Helvetica)</option>
                <option value="serif">Classic Serif (Times)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rc-motto" className={LABEL_CLASS}>School Motto / Tagline</label>
              <input
                id="rc-motto"
                type="text"
                maxLength={140}
                value={draft.motto}
                onChange={(e) => setDraft((d) => ({ ...d, motto: e.target.value }))}
                placeholder="Excellence in Knowledge & Character"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="rc-watermark" className={LABEL_CLASS}>Watermark Text (optional)</label>
              <input
                id="rc-watermark"
                type="text"
                maxLength={32}
                value={draft.watermarkText}
                onChange={(e) => setDraft((d) => ({ ...d, watermarkText: e.target.value }))}
                placeholder="e.g. CONFIDENTIAL / SCHOOL NAME"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="rc-footer" className={LABEL_CLASS}>Footer Verification Note</label>
            <input
              id="rc-footer"
              type="text"
              maxLength={180}
              value={draft.footerNote}
              onChange={(e) => setDraft((d) => ({ ...d, footerNote: e.target.value }))}
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="rc-sig-l" className={LABEL_CLASS}>Left Sig.</label>
              <input
                id="rc-sig-l"
                type="text"
                maxLength={40}
                value={draft.signatureLeftLabel}
                onChange={(e) => setDraft((d) => ({ ...d, signatureLeftLabel: e.target.value }))}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="rc-sig-c" className={LABEL_CLASS}>Center Sig.</label>
              <input
                id="rc-sig-c"
                type="text"
                maxLength={40}
                value={draft.signatureCenterLabel}
                onChange={(e) => setDraft((d) => ({ ...d, signatureCenterLabel: e.target.value }))}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="rc-sig-r" className={LABEL_CLASS}>Right Sig.</label>
              <input
                id="rc-sig-r"
                type="text"
                maxLength={40}
                value={draft.signatureRightLabel}
                onChange={(e) => setDraft((d) => ({ ...d, signatureRightLabel: e.target.value }))}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs sm:grid-cols-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
            {(
              [
                ["showSchoolLogo", "School Logo"],
                ["showSchoolAddress", "School Address"],
                ["showSchoolContact", "Phone & Email"],
                ["showRank", "Class Rank"],
                ["showAttendance", "Attendance"],
                ["showClassAverage", "Class Average"],
                ["showGradeScale", "Grade Scale"],
                ["showRemarks", "Remarks"],
                ["showQrVerification", "QR Verification"],
                ["showSignatures", "Signatures"],
                ["compactSinglePage", "Fit 1 A4 Page"],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#334155] dark:text-[#CBD5E1]"
              >
                <input
                  type="checkbox"
                  checked={draft[key]}
                  onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.checked }))}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          {/* Save Teacher Custom Preset */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-[#1E293B]">
            <input
              type="text"
              value={presetNameInput}
              onChange={(e) => setPresetNameInput(e.target.value)}
              placeholder="Preset name (e.g. Annual Gold 2027)"
              className={`${INPUT_CLASS} min-w-[180px] flex-1`}
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSavePreset()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#7A38E5] bg-violet-50 px-3.5 py-2 text-xs font-extrabold text-[#5B21B6] hover:bg-violet-100 disabled:opacity-50 dark:border-[#29D8F5] dark:bg-violet-950/50 dark:text-[#C4B5FD]"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Custom Preset</span>
            </button>
          </div>
        </section>

        {/* Live Demo Card Preview (6 cols — always light paper sheet so contrast matches print!) */}
        <section className={`${CARD_SURFACE} xl:col-span-6`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
                Live Print Sheet Preview
              </h3>
            </div>
            {previewResult && (
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold dark:border-[#334155] dark:bg-[#0B1222]">
                <button
                  type="button"
                  onClick={() => setUseLiveStudent(true)}
                  className={`rounded-md px-2 py-1 ${useLiveStudent ? "bg-[#7A38E5] text-white" : "text-[#475569] dark:text-[#CBD5E1]"}`}
                >
                  Selected Student
                </button>
                <button
                  type="button"
                  onClick={() => setUseLiveStudent(false)}
                  className={`rounded-md px-2 py-1 ${!useLiveStudent ? "bg-[#7A38E5] text-white" : "text-[#475569] dark:text-[#CBD5E1]"}`}
                >
                  Demo Student
                </button>
              </div>
            )}
          </div>

          {/* Paper preview canvas — intentionally white paper matching the PDF output */}
          <div
            className={`relative overflow-hidden rounded-xl bg-white p-4 text-[#0F172A] shadow-sm ${
              draft.fontStyle === "serif" ? "font-serif" : "font-sans"
            }`}
            style={{
              border:
                draft.borderStyle === "none"
                  ? "1px solid #E2E8F0"
                  : draft.borderStyle === "bold-frame"
                    ? `4px solid ${draft.primaryHex}`
                    : draft.borderStyle === "double-frame" || draft.borderStyle === "ornate"
                      ? `3px double ${draft.primaryHex}`
                      : `1.5px solid ${draft.primaryHex}`,
              borderLeftWidth: draft.borderStyle === "left-stripe" ? "8px" : undefined,
            }}
          >
            {/* Optional watermark */}
            {draft.watermarkText.trim() && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center text-3xl font-extrabold uppercase opacity-[0.07]"
                style={{ color: draft.primaryHex, transform: "rotate(-28deg)" }}
              >
                {draft.watermarkText}
              </span>
            )}

            {/* Header */}
            <div
              className={`rounded-lg p-3 ${
                draft.headerStyle === "banner" ? "text-white" : "text-[#0F172A]"
              } ${
                draft.headerStyle === "centered-crest" || draft.headerStyle === "certificate"
                  ? "text-center"
                  : "flex items-center gap-3"
              }`}
              style={{
                backgroundColor:
                  draft.headerStyle === "banner" ? draft.primaryHex : "#F8FAFC",
                borderBottom:
                  draft.headerStyle === "ribbon" || draft.headerStyle === "certificate"
                    ? `3px solid ${draft.secondaryHex}`
                    : `1px solid ${draft.accentHex}44`,
              }}
            >
              {draft.showSchoolLogo && (
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white text-xs font-extrabold ${
                    draft.headerStyle === "centered-crest" || draft.headerStyle === "certificate"
                      ? "mx-auto mb-1.5"
                      : ""
                  }`}
                  style={{ borderColor: draft.secondaryHex, color: draft.primaryHex }}
                >
                  {schoolBrand.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={schoolBrand.logoUrl}
                      alt={schoolBrand.name}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    (schoolBrand.name || "SC")
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0] ?? "")
                      .join("")
                      .toUpperCase()
                  )}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold uppercase tracking-wide">
                  {schoolBrand.name}
                </p>
                {draft.showSchoolAddress && (addressText || affiliationText) && (
                  <p className="truncate text-[10px] opacity-85">
                    {[addressText, affiliationText].filter(Boolean).join(" · ")}
                  </p>
                )}
                {draft.showSchoolContact && (schoolBrand.contactPhone || schoolBrand.contactEmail) && (
                  <p className="truncate text-[9.5px] opacity-80">
                    {[schoolBrand.contactPhone, schoolBrand.contactEmail].filter(Boolean).join(" · ")}
                  </p>
                )}
                {draft.motto && (
                  <p
                    className="mt-0.5 truncate text-[10px] italic"
                    style={{
                      color:
                        draft.headerStyle === "banner" ? "#FEF3C7" : draft.secondaryHex,
                    }}
                  >
                    &ldquo;{draft.motto}&rdquo;
                  </p>
                )}
              </div>
            </div>

            {/* KPI Strip */}
            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[10px]">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-1.5">
                <p className="font-bold text-slate-500">Status</p>
                <p className="font-extrabold text-emerald-700">{displayResult.overallStatus}</p>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-1.5">
                <p className="font-bold text-slate-500">Score</p>
                <p className="font-extrabold">
                  {displayResult.totalObtainedMarks}/{displayResult.totalMaxMarks}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-1.5">
                <p className="font-bold text-slate-500">Percent</p>
                <p className="font-extrabold" style={{ color: draft.primaryHex }}>
                  {displayResult.percentage}%
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-1.5">
                <p className="font-bold text-slate-500">
                  {draft.showRank ? "Rank" : "Grade"}
                </p>
                <p className="font-extrabold" style={{ color: draft.secondaryHex }}>
                  {draft.showRank
                    ? displayResult.classRank
                      ? `#${displayResult.classRank}`
                      : "N/A"
                    : displayResult.grade}
                </p>
              </div>
            </div>

            {/* Student info */}
            <div className="mt-2.5 flex flex-wrap justify-between gap-1 rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-[10px]">
              <span>
                <strong>{displayResult.studentName}</strong> ({displayResult.admissionNumber})
              </span>
              <span>
                {displayResult.className} - {displayResult.sectionName} · {displayExam.term}
              </span>
            </div>

            {/* Subject Table */}
            <div className="mt-2.5 overflow-hidden rounded-md border border-slate-200">
              <table className="w-full text-left text-[10px]">
                <thead>
                  <tr style={{ backgroundColor: draft.primaryHex, color: "#FFFFFF" }}>
                    <th className="px-2 py-1">Subject</th>
                    <th className="px-2 py-1 text-right">Max</th>
                    <th className="px-2 py-1 text-right">Obt.</th>
                    <th className="px-2 py-1 text-center">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayResult.subjects.slice(0, 6).map((s) => (
                    <tr key={s.paperId}>
                      <td className="px-2 py-1 font-semibold">{s.subjectName}</td>
                      <td className="px-2 py-1 text-right">{s.maxMarks}</td>
                      <td className="px-2 py-1 text-right font-bold">
                        {s.isAbsent ? "AB" : (s.marksObtained ?? "—")}
                      </td>
                      <td
                        className="px-2 py-1 text-center font-extrabold"
                        style={{ color: draft.primaryHex }}
                      >
                        {s.grade}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(draft.showRemarks || draft.showQrVerification) && (
              <div className="mt-2.5 flex items-center justify-between gap-2 text-[9.5px] text-slate-600">
                <p className="flex-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5">
                  <strong>Remarks:</strong>{" "}
                  {displayResult.overallStatus === "PASS"
                    ? "Commendable effort and steady progress."
                    : "Needs focused improvement."}
                </p>
                {draft.showQrVerification && (
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border text-[8px] font-bold"
                    style={{ borderColor: draft.primaryHex, color: draft.primaryHex }}
                  >
                    QR
                  </div>
                )}
              </div>
            )}

            {draft.showSignatures && (
              <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-2 text-[9.5px] font-bold text-slate-700">
                <span>{draft.signatureLeftLabel}</span>
                <span>{draft.signatureCenterLabel}</span>
                <span>{draft.signatureRightLabel}</span>
              </div>
            )}

            <p className="mt-2 text-center text-[8.5px] text-slate-500">
              {draft.footerNote}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
