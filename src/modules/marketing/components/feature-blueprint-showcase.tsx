"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  Award,
  Check,
  FileText,
  Globe2,
  IdCard,
  Layers,
  Laptop,
  Smartphone,
  Sparkles,
} from "lucide-react";
import type { FeatureModuleBlueprint } from "../data/feature-module-blueprints";

interface FeatureBlueprintShowcaseProps {
  blueprint: FeatureModuleBlueprint;
}

const QUESTION_SAMPLES: Record<
  string,
  { badge: string; prompt: string; meta: string }
> = {
  MCQ: {
    badge: "Single / Multi Choice",
    prompt: "Which organelle is responsible for ATP generation in a plant cell?",
    meta: "4 options · Auto answer key · 1 mark",
  },
  SHORT: {
    badge: "Short Answer",
    prompt: "State two differences between uniform and non-uniform motion with examples.",
    meta: "2–3 lines · Marking rubric · 2 marks",
  },
  LONG: {
    badge: "Long Answer",
    prompt: "Explain the causes and economic impact of the Non-Cooperation Movement.",
    meta: "Structured explanation · 5 marks",
  },
  NUMERICAL: {
    badge: "Numerical Problem",
    prompt: "A resistor of 6 Ω carries a 2 A current. Calculate the potential difference.",
    meta: "Formula + units · Diagram optional · 3 marks",
  },
  TRUE_FALSE: {
    badge: "True / False",
    prompt: "The sum of interior angles of any quadrilateral equals 360°.",
    meta: "Quick check · Instant key · 1 mark",
  },
  FILL_BLANK: {
    badge: "Fill in the Blank",
    prompt: "Photosynthesis converts light energy into ________ energy.",
    meta: "Keyword answer · Revision friendly · 1 mark",
  },
};

const ID_CARD_FONTS = [
  { id: "sans", label: "Modern Sans", cls: "font-sans" },
  { id: "serif", label: "Classic Serif", cls: "font-serif" },
  { id: "mono", label: "Crisp Mono", cls: "font-mono" },
] as const;

const ID_CARD_PALETTES = [
  { label: "Navy", primary: "#0B2347", accent: "#E5A922" },
  { label: "Royal", primary: "#2F1C6A", accent: "#673DE6" },
  { label: "Emerald", primary: "#064E3B", accent: "#10B981" },
  { label: "Crimson", primary: "#7F1D1D", accent: "#F59E0B" },
] as const;

function SurfaceIcon({ surface }: { surface: string }) {
  if (surface.includes("App") || surface.includes("Parent") || surface.includes("Student")) {
    return <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  return <Laptop className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

export function FeatureBlueprintShowcase({
  blueprint,
}: FeatureBlueprintShowcaseProps) {
  const [selectedThemeIdx, setSelectedThemeIdx] = useState(0);
  const [selectedLangIdx, setSelectedLangIdx] = useState(0);
  const [selectedQuestionKey, setSelectedQuestionKey] = useState("MCQ");
  const [cardFontId, setCardFontId] = useState<(typeof ID_CARD_FONTS)[number]["id"]>("sans");
  const [cardPaletteIdx, setCardPaletteIdx] = useState(0);
  const [showBleed, setShowBleed] = useState(true);
  const [showLanyard, setShowLanyard] = useState(true);

  const themes = blueprint.themeSwatches ?? [];
  const activeTheme = themes[selectedThemeIdx] ?? themes[0];
  const languages = blueprint.languageCards ?? [];
  const activeLang = languages[selectedLangIdx] ?? languages[0];
  const activePalette = ID_CARD_PALETTES[cardPaletteIdx] ?? ID_CARD_PALETTES[0];
  const activeFont =
    ID_CARD_FONTS.find((f) => f.id === cardFontId)?.cls ?? "font-sans";
  const activeQuestion =
    QUESTION_SAMPLES[selectedQuestionKey] ?? QUESTION_SAMPLES.MCQ;

  return (
    <div className="space-y-8">
      {/* 1. 4 Real Module Spec Cards (2×2 compact mobile, 4-col desktop) */}
      <div className="snx-stagger-grid grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
        {blueprint.metrics.map((metric) => (
          <div
            key={metric.label}
            className="snx-card-interactive rounded-[20px] border border-[#E4E1F3] bg-white p-4 shadow-[0_8px_22px_rgba(39,31,80,0.05)] dark:border-[#29304D] dark:bg-[#11152D] sm:p-5"
          >
            <p className="text-[clamp(1.25rem,2.4vw,1.7rem)] font-extrabold leading-none tracking-[-0.02em] text-[#653EE6] dark:text-[#C4B5FD]">
              {metric.value}
            </p>
            <p className="mt-2 text-xs font-bold text-[#271F50] dark:text-[#F8FAFF] sm:text-sm">
              {metric.label}
            </p>
            <p className="mt-1 text-[11px] leading-snug text-[#605E77] dark:text-[#94A3B8] sm:text-xs">
              {metric.note}
            </p>
          </div>
        ))}
      </div>

      {/* 2. Variant-Specific Interactive Module Preview */}
      {blueprint.previewVariant === "themes" && activeTheme && (
        <div className="overflow-hidden rounded-[26px] border border-[#E4E1F3] bg-[#FAF9FF] p-5 dark:border-[#2B2552] dark:bg-[#10142C] sm:rounded-[32px] sm:p-7">
          <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-[0.11em] text-[#653EE6] dark:text-[#C4B5FD]">
                  Tap any of the 12 built-in themes
                </p>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#4F4D66] dark:bg-[#1B1F42] dark:text-[#CBD5E1]">
                  {selectedThemeIdx + 1} / {themes.length}
                </span>
              </div>
              <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {themes.map((swatch, idx) => {
                  const active = idx === selectedThemeIdx;
                  return (
                    <button
                      key={swatch.name}
                      type="button"
                      onClick={() => setSelectedThemeIdx(idx)}
                      className={`snx-tap flex items-center gap-2.5 rounded-[14px] border px-3 py-2.5 text-left transition-all ${
                        active
                          ? "border-[#653EE6] bg-white shadow-[0_8px_18px_rgba(101,62,230,0.16)] dark:border-[#A78BFA] dark:bg-[#1E1842]"
                          : "border-[#E4E1F3] bg-white/75 hover:border-[#7952FF]/55 hover:bg-white dark:border-[#262D4D] dark:bg-[#151933] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1D2245]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-7 w-7 shrink-0 rounded-lg shadow-inner"
                        style={{
                          background: `linear-gradient(135deg, ${swatch.band} 0%, ${swatch.accent} 100%)`,
                        }}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-bold text-[#271F50] dark:text-[#F8FAFF]">
                          {swatch.name}
                        </span>
                        <span className="block text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {swatch.tag}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Miniature Report Card Preview */}
            <div className="lg:col-span-5">
              <div
                key={activeTheme.name}
                className="snx-panel-swap snx-float-subtle mx-auto max-w-[340px] overflow-hidden rounded-[22px] border border-[#E4E1F3] bg-white shadow-[0_22px_48px_rgba(39,31,80,0.14)] dark:border-[#343C66] dark:bg-[#141834]"
              >
                <div
                  className="px-5 py-4 text-white"
                  style={{
                    background: `linear-gradient(120deg, ${activeTheme.band} 0%, ${activeTheme.accent} 100%)`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/20">
                        <Award className="h-4 w-4 text-white" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-xs font-extrabold tracking-wide">
                          SAMPLE SCHOOL CREST
                        </p>
                        <p className="text-[10px] opacity-85">
                          Theme: {activeTheme.name}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                      {activeTheme.tag}
                    </span>
                  </div>
                </div>
                <div className="space-y-3 p-5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      Student Sample · X-A
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: activeTheme.accent }}
                    >
                      Grade A+
                    </span>
                  </div>
                  {[
                    ["Mathematics", "96 / 100"],
                    ["Science", "92 / 100"],
                    ["English", "89 / 100"],
                  ].map(([subject, score]) => (
                    <div
                      key={subject}
                      className="flex items-center justify-between border-b border-[#EFEAFE] pb-2 text-xs last:border-b-0 last:pb-0 dark:border-[#242B48]"
                    >
                      <span className="font-semibold text-[#271F50] dark:text-[#E2E8F0]">
                        {subject}
                      </span>
                      <span className="font-bold tabular-nums text-[#4F4D66] dark:text-[#C4B5FD]">
                        {score}
                      </span>
                    </div>
                  ))}
                  <p className="pt-1 text-center text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Illustrative preview · Real school logo auto-fills in SaaS
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {blueprint.previewVariant === "languages" && activeLang && (
        <div className="overflow-hidden rounded-[26px] border border-[#E4E1F3] bg-[#FAF9FF] p-5 dark:border-[#2B2552] dark:bg-[#10142C] sm:rounded-[32px] sm:p-7">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div className="grid grid-cols-2 gap-3 lg:col-span-6">
              {languages.map((lang, idx) => {
                const selected = idx === selectedLangIdx;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setSelectedLangIdx(idx)}
                    className={`snx-tap rounded-[18px] border p-4 text-left transition-all ${
                      selected
                        ? "border-2 border-[#653EE6] bg-white shadow-[0_12px_26px_rgba(101,62,230,0.16)] dark:border-[#A78BFA] dark:bg-[#1E1842]"
                        : "border-[#E4E1F3] bg-white/80 hover:border-[#7952FF]/55 hover:bg-white dark:border-[#262D4D] dark:bg-[#151933] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1D2245]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-[#EFEAFE] px-2 py-0.5 text-xs font-extrabold text-[#653EE6] dark:bg-[#2A2057] dark:text-[#C4B5FD]">
                        {lang.code}
                      </span>
                      <span className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                        {lang.direction}
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm font-bold text-[#271F50] dark:text-[#F8FAFF]">
                      {lang.nativeName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#605E77] dark:text-[#94A3B8]">
                      {lang.apps}
                    </p>
                  </button>
                );
              })}
            </div>
            <div className="lg:col-span-6">
              <div
                key={activeLang.code}
                dir={activeLang.direction === "RTL" ? "rtl" : "ltr"}
                className="snx-panel-swap rounded-[24px] border border-[#E4E1F3] bg-white p-6 shadow-[0_18px_42px_rgba(39,31,80,0.1)] dark:border-[#343C66] dark:bg-[#141834]"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-[#653EE6] dark:text-[#C4B5FD]">
                  <Globe2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {activeLang.nativeName} · {activeLang.direction} Layout Active
                  </span>
                </div>
                <p className="mt-4 text-xl font-bold leading-snug text-[#271F50] dark:text-[#F8FAFF] sm:text-2xl">
                  {activeLang.sample}
                </p>
                <p className="mt-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Available on: {activeLang.apps}. Switching languages on one phone
                  never changes another family member&apos;s app.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {blueprint.previewVariant === "id-card" && (
        <div className="overflow-hidden rounded-[26px] border border-[#E4E1F3] bg-[#FAF9FF] p-5 dark:border-[#2B2552] dark:bg-[#10142C] sm:rounded-[32px] sm:p-7">
          <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <p className="text-xs font-bold uppercase tracking-[0.11em] text-[#653EE6] dark:text-[#C4B5FD]">
                Try the CR80 print controls
              </p>
              <div className="flex flex-wrap gap-2">
                {ID_CARD_PALETTES.map((pal, idx) => (
                  <button
                    key={pal.label}
                    type="button"
                    onClick={() => setCardPaletteIdx(idx)}
                    className={`snx-tap inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all ${
                      idx === cardPaletteIdx
                        ? "border-[#653EE6] bg-white text-[#271F50] shadow-sm dark:border-[#A78BFA] dark:bg-[#1E1842] dark:text-white"
                        : "border-[#E4E1F3] bg-white/75 text-[#4F4D66] hover:bg-white dark:border-[#262D4D] dark:bg-[#151933] dark:text-[#CBD5E1] dark:hover:bg-[#1D2245]"
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ backgroundColor: pal.primary }}
                    />
                    <span>{pal.label}</span>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {ID_CARD_FONTS.map((font) => (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => setCardFontId(font.id)}
                    className={`snx-tap rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all ${
                      cardFontId === font.id
                        ? "border-[#653EE6] bg-[#653EE6] text-white dark:border-[#A78BFA] dark:bg-[#653EE6]"
                        : "border-[#E4E1F3] bg-white text-[#4F4D66] hover:border-[#653EE6] dark:border-[#262D4D] dark:bg-[#151933] dark:text-[#CBD5E1] dark:hover:bg-[#1D2245]"
                    }`}
                  >
                    {font.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setShowLanyard((v) => !v)}
                  className="snx-tap inline-flex items-center gap-2 rounded-[12px] border border-[#E4E1F3] bg-white px-3.5 py-2 text-xs font-bold text-[#271F50] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#E2E8F0] dark:hover:bg-[#1D2245]"
                >
                  <Check
                    className={`h-3.5 w-3.5 ${showLanyard ? "text-[#09AD91]" : "opacity-25"}`}
                    aria-hidden="true"
                  />
                  <span>Lanyard Slot</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowBleed((v) => !v)}
                  className="snx-tap inline-flex items-center gap-2 rounded-[12px] border border-[#E4E1F3] bg-white px-3.5 py-2 text-xs font-bold text-[#271F50] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#E2E8F0] dark:hover:bg-[#1D2245]"
                >
                  <Check
                    className={`h-3.5 w-3.5 ${showBleed ? "text-[#09AD91]" : "opacity-25"}`}
                    aria-hidden="true"
                  />
                  <span>3 mm Bleed Marks</span>
                </button>
              </div>
              {blueprint.specNote && (
                <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  {blueprint.specNote}
                </p>
              )}
            </div>

            <div className="flex justify-center lg:col-span-5">
              <div
                className={`relative rounded-[20px] p-4 transition-all ${
                  showBleed
                    ? "border-2 border-dashed border-[#653EE6]/55 dark:border-[#A78BFA]/55"
                    : "border border-transparent"
                }`}
              >
                <div
                  className={`${activeFont} snx-float-subtle w-[210px] overflow-hidden rounded-[16px] border border-[#CBD5E1] bg-white text-center shadow-[0_20px_44px_rgba(39,31,80,0.18)] dark:border-[#3A436C] dark:bg-[#141834]`}
                >
                  <div
                    className="relative px-4 pt-4 pb-5 text-white"
                    style={{ backgroundColor: activePalette.primary }}
                  >
                    {showLanyard && (
                      <div
                        aria-hidden="true"
                        className="mx-auto mb-2 h-2 w-10 rounded-full bg-white/85"
                      />
                    )}
                    <p className="text-[11px] font-extrabold tracking-wide">
                      SAMPLE SCHOOL
                    </p>
                    <p className="text-[9px] opacity-80">SESSION 2026–27</p>
                  </div>
                  <div className="-mt-5 flex justify-center">
                    <span
                      className="flex h-12 w-12 items-center justify-center rounded-full border-4 border-white bg-[#EFEAFE] text-[#653EE6] dark:border-[#141834]"
                      style={{ color: activePalette.primary }}
                    >
                      <IdCard className="h-5 w-5" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="space-y-1.5 px-4 pt-2 pb-5">
                    <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFF]">
                      Student Name
                    </p>
                    <p
                      className="text-[11px] font-bold"
                      style={{ color: activePalette.accent }}
                    >
                      Class VIII · Section A
                    </p>
                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      Adm No: SNX-2026-041
                    </p>
                    <div className="mx-auto mt-3 h-7 w-24 rounded bg-[#F1F5F9] dark:bg-[#1F2547]" />
                    <p className="text-[9px] text-[#64748B] dark:text-[#94A3B8]">
                      CR80 Portrait · 300 DPI
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {blueprint.previewVariant === "question-types" && activeQuestion && (
        <div className="overflow-hidden rounded-[26px] border border-[#E4E1F3] bg-[#FAF9FF] p-5 dark:border-[#2B2552] dark:bg-[#10142C] sm:rounded-[32px] sm:p-7">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div className="flex flex-wrap gap-2.5 lg:col-span-6">
              {Object.keys(QUESTION_SAMPLES).map((key) => {
                const selected = key === selectedQuestionKey;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedQuestionKey(key)}
                    className={`snx-tap rounded-full border px-4 py-2 text-xs font-extrabold transition-all ${
                      selected
                        ? "border-[#653EE6] bg-[#653EE6] text-white shadow-[0_8px_20px_rgba(101,62,230,0.3)]"
                        : "border-[#E4E1F3] bg-white text-[#271F50] hover:border-[#653EE6] dark:border-[#262D4D] dark:bg-[#151933] dark:text-[#E2E8F0] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1D2245]"
                    }`}
                  >
                    {key.replace("_", " ")}
                  </button>
                );
              })}
            </div>
            <div className="lg:col-span-6">
              <div
                key={selectedQuestionKey}
                className="snx-panel-swap rounded-[22px] border border-[#E4E1F3] bg-white p-5 shadow-[0_14px_32px_rgba(39,31,80,0.08)] dark:border-[#343C66] dark:bg-[#141834] sm:p-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFEAFE] px-3 py-1 text-[11px] font-bold text-[#653EE6] dark:bg-[#231B4B] dark:text-[#C4B5FD]">
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{activeQuestion.badge}</span>
                  </span>
                  <span className="text-[11px] font-bold text-[#09AD91] dark:text-[#4ADE80]">
                    Sample item
                  </span>
                </div>
                <p className="mt-3.5 text-sm font-bold leading-relaxed text-[#271F50] dark:text-[#F8FAFF] sm:text-base">
                  {activeQuestion.prompt}
                </p>
                <p className="mt-2.5 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  {activeQuestion.meta}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {blueprint.previewVariant === "pipeline" && blueprint.pipelineStages && (
        <div className="overflow-hidden rounded-[26px] border border-[#E4E1F3] bg-[#FAF9FF] p-5 dark:border-[#2B2552] dark:bg-[#10142C] sm:rounded-[32px] sm:p-7">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.11em] text-[#653EE6] dark:text-[#C4B5FD]">
            Live workflow pipeline
          </p>
          <div className="snx-stagger-grid flex flex-col gap-3 md:flex-row md:items-center">
            {blueprint.pipelineStages.map((stage, idx) => (
              <React.Fragment key={stage}>
                <div className="snx-card-interactive flex flex-1 items-center gap-3 rounded-[16px] border border-[#E4E1F3] bg-white p-3.5 dark:border-[#29304D] dark:bg-[#141834] md:flex-col md:items-start md:p-4">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#653EE6] text-[11px] font-extrabold tabular-nums text-white">
                    {idx + 1}
                  </span>
                  <span className="text-xs font-bold leading-snug text-[#271F50] dark:text-[#F8FAFF]">
                    {stage}
                  </span>
                </div>
                {idx < blueprint.pipelineStages!.length - 1 && (
                  <ArrowRight
                    className="hidden h-4 w-4 shrink-0 text-[#8B5CF6] md:block"
                    aria-hidden="true"
                  />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* 3. Real Codebase Enums / Chips Strip + Where This Module Lives */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-[24px] border border-[#E4E1F3] bg-white p-5 dark:border-[#29304D] dark:bg-[#11152D] sm:p-6 lg:col-span-6">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-[#653EE6] dark:text-[#C4B5FD]">
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>{blueprint.chipsTitle}</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {blueprint.chips.map((chip) => (
              <span
                key={chip}
                className="snx-tap rounded-full border border-[#E4E1F3] bg-[#F8F7FF] px-3 py-1.5 text-xs font-semibold text-[#271F50] dark:border-[#2C3357] dark:bg-[#171B38] dark:text-[#E2E8F0]"
              >
                {chip}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-[24px] border border-[#E4E1F3] bg-white p-5 dark:border-[#29304D] dark:bg-[#11152D] sm:p-6 lg:col-span-6">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-[#09AD91] dark:text-[#4ADE80]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Where it lives in ScholoNix</span>
          </div>
          <div className="mt-4 space-y-2.5">
            {blueprint.workspaces.map((ws) => (
              <div
                key={`${ws.surface}-${ws.screen}`}
                className="snx-micro-row flex items-start gap-3 rounded-[14px] border border-[#EFEAFE] bg-[#FAF9FF] p-3 dark:border-[#262C4A] dark:bg-[#161A36]"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#653EE6]/12 text-[#653EE6] dark:bg-[#653EE6]/25 dark:text-[#C4B5FD]">
                  <SurfaceIcon surface={ws.surface} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#271F50] dark:text-[#F8FAFF]">
                    {ws.surface} · {ws.screen}
                  </p>
                  <p className="mt-0.5 text-xs text-[#605E77] dark:text-[#A5B0C8]">
                    {ws.action}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
