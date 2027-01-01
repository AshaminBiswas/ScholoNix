"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Send,
  Star,
} from "lucide-react";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";

const CATEGORIES = [
  "General Experience",
  "Feature Request",
  "Bug Report",
  "Design & Usability",
  "Administration & Billing",
] as const;

export function FeedbackPage() {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("General Experience");
  const [rating, setRating] = useState(5);
  const [moduleUsed, setModuleUsed] = useState("Overall Platform");
  const [feedbackText, setFeedbackText] = useState("");
  const [role, setRole] = useState("Principal / Administrator");
  const [email, setEmail] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [referenceId, setReferenceId] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (feedbackText.trim().length < 10) {
      errs.feedback = "Please share at least 10 characters of feedback.";
    }
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setIsSubmitting(true);
    setServerError("");
    setFormErrors({});

    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          rating,
          module: moduleUsed,
          feedback: feedbackText,
          role,
          email: email.trim() || undefined,
          schoolName: schoolName.trim() || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        setServerError(data.message || "Failed to submit feedback. Please try again.");
      } else {
        setSubmitSuccess(true);
        setReferenceId(data.referenceId || `FDBK-${Date.now().toString().slice(-6)}`);
      }
    } catch {
      setServerError("A network error occurred. Please check your connection.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader />

      <main id="main-content">
        <MarketingPageHero
          badge="Product Feedback"
          title="Help Shape What"
          highlight="We Build Next."
          description="Tell us what works well for your campus, what slows you down, or which feature would save your team the most time."
          align="center"
          compact
        />

        <section className="bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
            <div className="rounded-[28px] border border-[#e2e0ef] bg-white p-6 shadow-sm dark:border-[#29304D] dark:bg-[#11152D] sm:p-10">
              {submitSuccess ? (
                <div className="py-10 text-center">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-[#16A34A] dark:text-[#4ADE80]" aria-hidden="true" />
                  <h2 className="mt-4 text-2xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                    Thank You for Your Feedback
                  </h2>
                  <p className="mt-2 text-sm text-[#475569] dark:text-[#CBD5E1]">
                    Reference ID: <strong className="font-mono">{referenceId}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFeedbackText("");
                      setSubmitSuccess(false);
                    }}
                    className="snx-tap mt-6 rounded-full bg-[#673de6] px-6 py-2.5 text-sm font-bold text-white"
                  >
                    Submit More Feedback
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6" noValidate>
                  {serverError && (
                    <div className="flex items-start gap-2 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#DC2626] dark:border-[#6E273B] dark:bg-[#331624] dark:text-[#FB7185]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{serverError}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <span className="text-sm font-bold text-[#24184d] dark:text-[#CBD5E1]">Category</span>
                    <div className="flex flex-wrap gap-2">
                      {CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategory(cat)}
                          className={`snx-tap rounded-full px-3.5 py-2 text-xs font-bold ${
                            category === cat
                              ? "bg-[#673de6] text-white"
                              : "border border-[#e2e0ef] bg-[#F8F9FF] text-[#24184d] dark:border-[#29304D] dark:bg-[#0D1128] dark:text-[#CBD5E1]"
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-sm font-bold text-[#24184d] dark:text-[#CBD5E1]">Overall Rating</span>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          aria-label={`Rate ${star} out of 5`}
                          onClick={() => setRating(star)}
                          className="p-1"
                        >
                          <Star
                            className={`h-7 w-7 transition-colors ${
                              star <= rating
                                ? "fill-[#F59E0B] text-[#F59E0B]"
                                : "text-[#CBD5E1] dark:text-[#3A4368]"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5 text-sm">
                      <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">Module</span>
                      <input
                        type="text"
                        value={moduleUsed}
                        onChange={(e) => setModuleUsed(e.target.value)}
                        className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 text-[#0B1035] dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                      />
                    </label>
                    <label className="block space-y-1.5 text-sm">
                      <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">Your Role</span>
                      <input
                        type="text"
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 text-[#0B1035] dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1.5 text-sm">
                    <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">Your Feedback *</span>
                    <textarea
                      rows={5}
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      placeholder="Describe your idea, suggestion, or issue..."
                      className="w-full rounded-[12px] border border-[#CBD5E1] bg-white p-3.5 text-[#0B1035] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                    />
                    {formErrors.feedback && (
                      <span className="block text-xs text-[#DC2626] dark:text-[#FB7185]">{formErrors.feedback}</span>
                    )}
                  </label>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5 text-sm">
                      <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">Email (Optional)</span>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 text-[#0B1035] dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                      />
                    </label>
                    <label className="block space-y-1.5 text-sm">
                      <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">School Name (Optional)</span>
                      <input
                        type="text"
                        value={schoolName}
                        onChange={(e) => setSchoolName(e.target.value)}
                        className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 text-[#0B1035] dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="snx-btn-shine inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#673de6] px-8 text-sm font-bold text-white hover:bg-[#5025d1] disabled:opacity-60"
                  >
                    {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    <span>{isSubmitting ? "Submitting..." : "Submit Feedback"}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>

        <ScrollReveal direction="scale">
          <FinalCtaSection />
        </ScrollReveal>
      </main>

      <MarketingFooter />
    </div>
  );
}
