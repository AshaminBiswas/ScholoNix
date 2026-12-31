"use client";

import React, { useState } from "react";
import {
  Sparkles,
  Star,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Heart,
  Lightbulb,
  Bug,
  Layout,
  Briefcase,
} from "lucide-react";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";

type FeedbackCategory =
  | "General Experience"
  | "Feature Request"
  | "Bug Report"
  | "Design & Usability"
  | "Administration & Billing";

interface CategoryOption {
  id: FeedbackCategory;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  bgLight: string;
  ringColor: string;
}

const CATEGORIES: CategoryOption[] = [
  {
    id: "General Experience",
    title: "General Experience",
    desc: "Your overall thoughts on using ScholoNix daily",
    icon: Heart,
    accentColor: "text-[#7A38E5] dark:text-[#C4B5FD]",
    bgLight: "bg-[#F6F2FF] dark:bg-[#1D1538]",
    ringColor: "ring-[#E4D8FD] dark:ring-[#4C2C96]",
  },
  {
    id: "Feature Request",
    title: "Feature Request",
    desc: "Suggest a tool, workflow, or shortcut you need",
    icon: Lightbulb,
    accentColor: "text-[#1FA2FF] dark:text-[#29D8F5]",
    bgLight: "bg-[#EFFAFF] dark:bg-[#0A2236]",
    ringColor: "ring-[#CBEBFA] dark:ring-[#164E63]",
  },
  {
    id: "Bug Report",
    title: "Bug or Glitch Report",
    desc: "Report an issue, error banner, or unexpected glitch",
    icon: Bug,
    accentColor: "text-[#DC2626] dark:text-[#FB7185]",
    bgLight: "bg-[#FEE2E2] dark:bg-[#331624]",
    ringColor: "ring-[#FECACA] dark:ring-[#6E273B]",
  },
  {
    id: "Design & Usability",
    title: "Design & Usability",
    desc: "Feedback on clarity, colors, layouts, or speed",
    icon: Layout,
    accentColor: "text-[#7A38E5] dark:text-[#B99BFF]",
    bgLight: "bg-[#F5F3FF] dark:bg-[#221B44]",
    ringColor: "ring-[#E4D8FD] dark:ring-[#4C2C96]",
  },
  {
    id: "Administration & Billing",
    title: "Administration & Billing",
    desc: "Subscription, fee receipts, or licensing questions",
    icon: Briefcase,
    accentColor: "text-[#D97706] dark:text-[#FBBF24]",
    bgLight: "bg-[#FEF3C7] dark:bg-[#2B2010]",
    ringColor: "ring-[#FDE68A] dark:ring-[#6E4F1A]",
  },
];

const RATING_LABELS: Record<number, { text: string; emoji: string; color: string }> = {
  1: { text: "Needs Significant Work", emoji: "🙁", color: "text-red-500 dark:text-rose-400" },
  2: { text: "Could Be Better", emoji: "😐", color: "text-amber-500 dark:text-amber-400" },
  3: { text: "Good & Useful", emoji: "🙂", color: "text-blue-500 dark:text-[#60A5FA]" },
  4: { text: "Very Good Experience", emoji: "😊", color: "text-[#7A38E5] dark:text-[#C4B5FD]" },
  5: { text: "Outstanding & Essential!", emoji: "🌟", color: "text-emerald-600 dark:text-emerald-400" },
};

const COMMUNITY_CHANGELOG = [
  {
    tag: "Shipped in v2.4",
    title: "Bulk WhatsApp Fee Receipts",
    origin: "Suggested by 38+ School Accountants & Principals",
    desc: "Instant automated WhatsApp receipt dispatch directly to parent mobile numbers upon fee payment.",
    icon: CheckCircle2,
    badgeBg: "bg-[#DCFCE7] dark:bg-[#0F2C24] text-[#15803D] dark:text-[#4ADE80]",
  },
  {
    tag: "Shipped in v2.3",
    title: "One-Click CBSE Term Grade Sheet Generator",
    origin: "Suggested by St. Jude's High School & DPS Mathura",
    desc: "Fully automated grading formula calculation adhering to standard 9-point board criteria.",
    icon: CheckCircle2,
    badgeBg: "bg-[#EFFAFF] dark:bg-[#0A2236] text-[#1FA2FF] dark:text-[#29D8F5]",
  },
  {
    tag: "Shipped in v2.2",
    title: "Single Sign-On for Multi-Child Parents",
    origin: "Suggested by Over 120 Parent Users",
    desc: "Seamless one-tap switching between siblings across different grades without logging out.",
    icon: CheckCircle2,
    badgeBg: "bg-[#F6F2FF] dark:bg-[#1D1538] text-[#7A38E5] dark:text-[#C4B5FD]",
  },
];

const DEFAULT_RATING_INFO = { text: "Outstanding & Essential!", emoji: "🌟", color: "text-emerald-600 dark:text-emerald-400" };

export function FeedbackPage() {

  // Form State
  const [category, setCategory] = useState<FeedbackCategory>("General Experience");
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [moduleUsed, setModuleUsed] = useState("Overall Platform Experience");
  const [role, setRole] = useState("School Principal / Administrator");
  const [schoolName, setSchoolName] = useState("");
  const [feedbackText, setFeedbackText] = useState("");
  const [email, setEmail] = useState("");

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [referenceId, setReferenceId] = useState("");
  const [serverError, setServerError] = useState("");

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!feedbackText.trim() || feedbackText.trim().length < 5) {
      errors.feedbackText = "Please write at least 5 characters sharing your feedback";
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Please enter a valid email address if providing contact info";
    }
    return errors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setIsSubmitting(true);
    setServerError("");

    try {
      const payload = {
        category,
        rating,
        module: moduleUsed,
        feedback: feedbackText,
        role,
        email: email.trim() || undefined,
        schoolName: schoolName.trim() || undefined,
      };

      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        if (data.errors) {
          const mappedErrors: Record<string, string> = {};
          for (const key in data.errors) {
            mappedErrors[key] = data.errors[key][0];
          }
          setFormErrors(mappedErrors);
        }
        setServerError(data.message || "Failed to submit feedback. Please try again.");
      } else {
        setSubmitSuccess(true);
        setReferenceId(data.referenceId || `FDBK-${Date.now().toString().slice(-6)}`);
      }
    } catch {
      setServerError("A network error occurred. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setFeedbackText("");
    setEmail("");
    setSchoolName("");
    setFormErrors({});
    setSubmitSuccess(false);
    setReferenceId("");
  };

  const activeRating = hoverRating || rating;
  const currentRatingInfo = RATING_LABELS[activeRating] ?? DEFAULT_RATING_INFO;

  return (
    <div className="relative min-h-screen overflow-x-clip text-[#1E293B] dark:text-[#F8FAFC]">
      {/* Background Ambience */}
      <AtmosphericBackground />

      {/* =========================================================================
          1. HEADER / NAVBAR
          ========================================================================= */}
      <MarketingHeader />

      {/* =========================================================================
          2. HERO SECTION
          ========================================================================= */}
      <section className="relative px-4 pt-4 pb-4 sm:px-4 sm:pt-4 sm:pb-4 lg:px-4">
        <div className="mx-auto max-w-3xl text-center">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E4D8FD] dark:border-[#4C2C96] bg-gradient-to-r from-[#F6F2FF] dark:from-[#231B47] via-[#F6F2FF] dark:via-[#1D1538] to-[#F6F2FF] dark:to-[#1D1538] px-3.5 py-1.5 shadow-xs transition-all duration-300 hover:scale-105">
            <Sparkles className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" />
            <span className="text-xs font-bold text-[#4666E5] dark:text-[#C4B5FD]">
              Your Voice Drives Our Product Roadmap
            </span>
          </div>

          {/* Heading */}
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-4xl md:text-5xl lg:text-[2.75rem] leading-tight">
            Help Us Shape the{" "}
            <span className="bg-gradient-to-r from-[#7A38E5] dark:from-[#A98BFF] via-[#7A38E5] dark:via-[#C4B5FD] to-[#4666E5] dark:to-[#B99BFF] bg-clip-text text-transparent">
              Future of ScholoNix
            </span>
          </h1>

          {/* Subtitle */}
          <p className="mt-4 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1] sm:text-base md:text-lg max-w-2xl mx-auto font-medium">
            Whether you have an idea for a feature, want to report an unexpected glitch, or wish to
            rate your daily experience—our engineering team reviews every single comment.
          </p>
        </div>
      </section>

      {/* =========================================================================
          3. CATEGORY SELECTION CARDS
          ========================================================================= */}
      <section className="px-4 py-4 sm:px-4 lg:px-4">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#CBD5E1]">
              Select What You&apos;d Like to Share
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isSelected = category === cat.id;
              return (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={`group relative flex flex-col items-center justify-center rounded-[18px] border p-4 text-center transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? "border-[#7A38E5] dark:border-[#1FA2FF] bg-gradient-to-b from-[#F6F2FF]/70 dark:from-[#1D1538]/80 to-white dark:to-[#0F172A] shadow-[0_8px_24px_rgba(122,56,229,0.18)] scale-[1.03] ring-2 ring-[#7A38E5]/30"
                      : "border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] hover:border-[#7A38E5] dark:hover:border-[#C4B5FD] hover:bg-[#F6F2FF] dark:hover:bg-[#1B1F40] shadow-xs hover:-translate-y-0.5"
                  }`}
                >
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-[12px] ${cat.bgLight} ${cat.accentColor} ring-1 ${cat.ringColor} transition-transform duration-200 group-hover:scale-110`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3
                    className={`mt-2.5 text-xs font-extrabold ${
                      isSelected ? "text-[#4666E5] dark:text-[#C4B5FD]" : "text-[#0F172A] dark:text-[#F8FAFC]"
                    }`}
                  >
                    {cat.title}
                  </h3>
                  <p className="mt-1 text-[11px] text-[#475569] dark:text-[#CBD5E1] leading-tight line-clamp-2">
                    {cat.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* =========================================================================
          4. MAIN FEEDBACK FORM
          ========================================================================= */}
      <section className="px-4 py-4 sm:px-4 sm:py-4 lg:px-4">
        <div className="mx-auto max-w-3xl">
          <div className="relative overflow-hidden rounded-[24px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 sm:p-4 md:p-4 shadow-[0_12px_36px_rgba(15,23,42,0.06)]">
            {/* Top Stripe */}
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#7A38E5] via-[#7A38E5] to-[#1FA2FF]" />

            {submitSuccess ? (
              <div className="py-4 text-center space-y-4">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#DCFCE7] dark:bg-[#0F2C24] text-[#15803D] dark:text-[#4ADE80] ring-8 ring-[#DCFCE7]/40 dark:ring-[#164234]/50 animate-bounce">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <h3 className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Feedback Submitted!</h3>
                <p className="mx-auto max-w-md text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                  Thank you for contributing to ScholoNix. Your input has been logged and assigned
                  to our product engineering roadmap.
                </p>
                <div className="inline-block rounded-[12px] border border-[#E4D8FD] dark:border-[#4C2C96] bg-[#F6F2FF] dark:bg-[#221B44] px-4 py-2 text-xs font-mono font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
                  Reference ID: {referenceId}
                </div>
                <div className="pt-4">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-2 rounded-[12px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-4 py-2.5 text-xs font-bold text-[#4666E5] dark:text-[#C4B5FD] shadow-xs transition hover:bg-[#F6F2FF] dark:hover:bg-[#1D1538]"
                  >
                    Submit Additional Feedback
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-4 border-b border-[#E2E8F0]/80 dark:border-[#334155]/90 pb-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#F6F2FF] dark:bg-[#1D1538] px-3 py-1 text-xs font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
                      {category}
                    </span>
                    <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">· Community Feedback Form</span>
                  </div>
                  <h2 className="mt-2 text-xl sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    How Would You Rate Your Experience?
                  </h2>

                  {/* Interactive Star / Sentiment Rating */}
                  <div className="mt-4 flex flex-col sm:flex-row items-center gap-4 rounded-[16px] bg-[#F6F2FF] dark:bg-[#0B1222] border border-[#E4D8FD]/60 dark:border-[#4C2C96]/70 p-4">
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      {[1, 2, 3, 4, 5].map((starVal) => {
                        const isFilled = starVal <= activeRating;
                        return (
                          <button
                            type="button"
                            key={starVal}
                            onClick={() => setRating(starVal)}
                            onMouseEnter={() => setHoverRating(starVal)}
                            onMouseLeave={() => setHoverRating(null)}
                            aria-label={`Rate ${starVal} out of 5 stars`}
                            className="p-1 transition-transform duration-150 hover:scale-125 focus:outline-none"
                          >
                            <Star
                              className={`h-7 w-7 sm:h-8 sm:w-8 transition-colors ${
                                isFilled
                                  ? "fill-[#F59E0B] text-[#F59E0B] dark:text-[#FBBF24] drop-shadow-[0_2px_8px_rgba(245,158,11,0.35)]"
                                  : "text-[#CBD5E1] dark:text-[#666D99] hover:text-[#F59E0B] dark:hover:text-amber-300"
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>

                    <div className="text-center sm:text-left border-t sm:border-t-0 sm:border-l border-[#E2E8F0] dark:border-[#334155] pt-2 sm:pt-0 sm:pl-4">
                      <span className="text-base mr-1.5">{currentRatingInfo.emoji}</span>
                      <span className={`text-xs sm:text-sm font-bold ${currentRatingInfo.color}`}>
                        {currentRatingInfo.text}
                      </span>
                    </div>
                  </div>
                </div>

                {serverError && (
                  <div className="mb-4 flex items-start gap-2.5 rounded-[12px] border border-red-200 dark:border-rose-800/70 bg-red-50 dark:bg-red-950/45 p-3.5 text-xs text-red-700 dark:text-rose-300">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-500 dark:text-rose-400" />
                    <span>{serverError}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="space-y-4 sm:space-y-4">
                  {/* Module & Role Row */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="moduleUsed"
                        className="block text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC] mb-1.5"
                      >
                        Which Module / Area?
                      </label>
                      <select
                        id="moduleUsed"
                        value={moduleUsed}
                        onChange={(e) => setModuleUsed(e.target.value)}
                        className="w-full rounded-[10px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3.5 py-2.5 text-xs sm:text-sm text-[#1E293B] dark:text-[#F8FAFC] transition-all hover:border-[#7A38E5] dark:hover:border-[#C4B5FD] focus:border-[#7A38E5] dark:focus:border-[#1FA2FF] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 cursor-pointer"
                      >
                        <option>Overall Platform Experience</option>
                        <option>Student Attendance & Leave</option>
                        <option>Exams, Marks & Report Cards</option>
                        <option>Fee Management & Invoicing</option>
                        <option>Class Scheduling & Timetable</option>
                        <option>Parent & Student Mobile Portal</option>
                        <option>Staff & Teacher Administration</option>
                        <option>Reports, Analytics & Exports</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="role"
                        className="block text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC] mb-1.5"
                      >
                        Your Role
                      </label>
                      <select
                        id="role"
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        className="w-full rounded-[10px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3.5 py-2.5 text-xs sm:text-sm text-[#1E293B] dark:text-[#F8FAFC] transition-all hover:border-[#7A38E5] dark:hover:border-[#C4B5FD] focus:border-[#7A38E5] dark:focus:border-[#1FA2FF] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 cursor-pointer"
                      >
                        <option>School Principal / Administrator</option>
                        <option>Teacher / Subject Educator</option>
                        <option>Parent / Guardian</option>
                        <option>Student</option>
                        <option>IT / Systems Coordinator</option>
                        <option>Accountant / Cashier</option>
                        <option>EdTech Consultant / Other</option>
                      </select>
                    </div>
                  </div>

                  {/* Feedback Message */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="feedbackText"
                        className="block text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        Your Comments or Suggestion <span className="text-red-500 dark:text-rose-400">*</span>
                      </label>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {feedbackText.length}/2500
                      </span>
                    </div>
                    <textarea
                      id="feedbackText"
                      rows={5}
                      value={feedbackText}
                      onChange={(e) => {
                        setFeedbackText(e.target.value);
                        if (formErrors.feedbackText) {
                          setFormErrors((prev) => {
                            const copy = { ...prev };
                            delete copy.feedbackText;
                            return copy;
                          });
                        }
                      }}
                      maxLength={2500}
                      placeholder={
                        category === "Feature Request"
                          ? "Describe the feature you'd love to see: What problem does it solve? How should it work?"
                          : category === "Bug Report"
                          ? "What happened, and what did you expect? Steps to reproduce or error message details are very helpful."
                          : "Share what works well, what feels slow, or any ideas you have to improve our platform..."
                      }
                      required
                      className={`w-full rounded-[10px] border px-3.5 py-2.5 text-xs sm:text-sm text-[#1E293B] dark:text-[#F8FAFC] transition-all placeholder:text-[#64748B] dark:placeholder:text-[#7A81AC] focus:outline-none focus:ring-2 ${
                        formErrors.feedbackText
                          ? "border-red-400 dark:border-rose-500/70 bg-red-50/30 dark:bg-red-950/30 focus:ring-red-400/30"
                          : "border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] hover:border-[#7A38E5] dark:hover:border-[#C4B5FD] focus:border-[#7A38E5] dark:focus:border-[#1FA2FF] focus:ring-[#7A38E5]/20"
                      }`}
                    />
                    {formErrors.feedbackText && (
                      <p className="mt-1 text-[11px] font-semibold text-red-600 dark:text-rose-400">
                        {formErrors.feedbackText}
                      </p>
                    )}
                  </div>

                  {/* School Name & Email Row (Optional) */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="schoolName"
                        className="block text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC] mb-1.5"
                      >
                        School Name <span className="text-xs font-normal text-[#64748B] dark:text-[#94A3B8]">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        id="schoolName"
                        value={schoolName}
                        onChange={(e) => setSchoolName(e.target.value)}
                        placeholder="e.g. Modern Public School"
                        className="w-full rounded-[10px] border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3.5 py-2.5 text-xs sm:text-sm text-[#1E293B] dark:text-[#F8FAFC] transition-all placeholder:text-[#64748B] dark:placeholder:text-[#7A81AC] hover:border-[#7A38E5] dark:hover:border-[#C4B5FD] focus:border-[#7A38E5] dark:focus:border-[#1FA2FF] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="email"
                        className="block text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC] mb-1.5"
                      >
                        Your Email <span className="text-xs font-normal text-[#64748B] dark:text-[#94A3B8]">(For follow-up)</span>
                      </label>
                      <input
                        type="email"
                        id="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (formErrors.email) {
                            setFormErrors((prev) => {
                              const copy = { ...prev };
                              delete copy.email;
                              return copy;
                            });
                          }
                        }}
                        placeholder="educator@school.edu"
                        className={`w-full rounded-[10px] border px-3.5 py-2.5 text-xs sm:text-sm text-[#1E293B] dark:text-[#F8FAFC] transition-all placeholder:text-[#64748B] dark:placeholder:text-[#7A81AC] focus:outline-none focus:ring-2 ${
                          formErrors.email
                            ? "border-red-400 dark:border-rose-500/70 bg-red-50/30 dark:bg-red-950/30 focus:ring-red-400/30"
                            : "border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] hover:border-[#7A38E5] dark:hover:border-[#C4B5FD] focus:border-[#7A38E5] dark:focus:border-[#1FA2FF] focus:ring-[#7A38E5]/20"
                        }`}
                      />
                      {formErrors.email && (
                        <p className="mt-1 text-[11px] font-semibold text-red-600 dark:text-rose-400">
                          {formErrors.email}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Submit Button */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-[12px] bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-3.5 text-xs sm:text-sm font-bold text-white shadow-md transition-all duration-300 hover:from-[#6528C8] hover:to-[#1E40AF] hover:shadow-lg disabled:opacity-70 active:scale-[0.99] cursor-pointer"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Submitting Your Feedback...</span>
                        </>
                      ) : (
                        <>
                          <span>Submit Feedback</span>
                          <Send className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                        </>
                      )}
                    </button>
                    <p className="mt-2 text-center text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      ✨ Every message is reviewed by our engineering and UX team.
                    </p>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* =========================================================================
          5. COMMUNITY ROADMAP / YOU SPOKE, WE BUILT
          ========================================================================= */}
      <section className="px-4 py-4 sm:px-4 sm:py-4 lg:px-4">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-4">
            <span className="rounded-full bg-[#DCFCE7] dark:bg-[#0F2C24] px-3.5 py-1 text-xs font-bold text-[#15803D] dark:text-[#4ADE80]">
              You Spoke, We Built
            </span>
            <h2 className="mt-3 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl">
              Recent Features Inspired by Community Feedback
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-[#475569] dark:text-[#CBD5E1] max-w-xl mx-auto font-medium">
              We release continuous improvements every two weeks based directly on the feedback
              teachers and school managers submit right here.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:gap-4 md:grid-cols-3">
            {COMMUNITY_CHANGELOG.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={idx}
                  className="rounded-[20px] border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] p-4 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:border-[#7A38E5] dark:hover:border-[#C4B5FD] hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${item.badgeBg}`}>
                      {item.tag}
                    </span>
                    <Icon className="h-4 w-4 text-[#15803D] dark:text-[#4ADE80]" />
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-[11px] font-semibold text-[#7A38E5] dark:text-[#C4B5FD]">
                    {item.origin}
                  </p>
                  <p className="mt-2 text-xs text-[#475569] dark:text-[#CBD5E1] leading-relaxed font-medium">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =========================================================================
          6. FOOTER
          ========================================================================= */}
      <MarketingFooter />
    </div>
  );
}
