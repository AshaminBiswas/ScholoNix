"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Headphones,
  HelpCircle,
  Loader2,
  MessageSquare,
  Send,
} from "lucide-react";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";

interface ContactFormData {
  name: string;
  email: string;
  phone: string;
  schoolName: string;
  role: string;
  subject: string;
  message: string;
}

const INITIAL_FORM: ContactFormData = {
  name: "",
  email: "",
  phone: "",
  schoolName: "",
  role: "Principal / Administrator",
  subject: "Request a Product Demonstration",
  message: "",
};

export function ContactPage() {
  const [formData, setFormData] = useState<ContactFormData>(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [referenceId, setReferenceId] = useState("");

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!formData.name.trim() || formData.name.trim().length < 2) {
      errors.name = "Please enter your full name (minimum 2 characters).";
    }
    if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errors.email = "Please enter a valid work or school email address.";
    }
    if (!formData.subject.trim()) {
      errors.subject = "Please select or enter an inquiry topic.";
    }
    if (!formData.message.trim() || formData.message.trim().length < 10) {
      errors.message = "Message must be at least 10 characters long.";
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
    setFormErrors({});

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        if (data.errors) {
          const mapped: Record<string, string> = {};
          for (const key in data.errors) {
            mapped[key] = data.errors[key][0];
          }
          setFormErrors(mapped);
        }
        setServerError(data.message || "Failed to submit. Please try again.");
      } else {
        setSubmitSuccess(true);
        setReferenceId(data.referenceId || `CNTC-${Date.now().toString().slice(-6)}`);
      }
    } catch {
      setServerError("A network error occurred. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader activePath="/contact" />

      <main id="main-content">
        <MarketingPageHero
          badge="Contact & Support Desk"
          title="Let’s Talk About"
          highlight="Your School."
          description="Request a live walkthrough, ask about onboarding or migration, or reach our school operations support team."
          align="center"
          compact
        />

        <section className="bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            {/* Left Support Links */}
            <aside className="space-y-4 lg:col-span-4">
              {[
                {
                  title: "Help Center",
                  desc: "Step-by-step setup documentation for every module.",
                  href: "/help",
                  icon: BookOpen,
                },
                {
                  title: "Frequently Asked Questions",
                  desc: "Quick answers on billing, RBAC, security & apps.",
                  href: "/faqs",
                  icon: HelpCircle,
                },
                {
                  title: "Share Feedback",
                  desc: "Suggest improvements or report a glitch directly.",
                  href: "/feedback",
                  icon: MessageSquare,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.title}
                    href={item.href as never}
                    className="snx-card-interactive flex items-start gap-4 rounded-[20px] border border-[#e2e0ef] bg-white p-5 dark:border-[#29304D] dark:bg-[#11152D]"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#eaeaff] text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-base font-bold text-[#24184d] dark:text-[#F8FAFF]">
                        {item.title}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                        {item.desc}
                      </p>
                    </div>
                  </Link>
                );
              })}

              <div className="rounded-[20px] border border-[#DDD6FE] bg-[#EFEAFE] p-5 dark:border-[#3D3170] dark:bg-[#1D183D]">
                <Headphones className="h-5 w-5 text-[#5025d1] dark:text-[#C4B5FD]" aria-hidden="true" />
                <h3 className="mt-2.5 text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  Guided Demo Sessions
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                  Submit the form and our team will share available demo slots covering web
                  portals, Campus App, Driver App, and 12-theme report cards.
                </p>
              </div>
            </aside>

            {/* Right Contact Form */}
            <div className="rounded-[28px] border border-[#e2e0ef] bg-white p-6 shadow-sm dark:border-[#29304D] dark:bg-[#11152D] sm:p-10 lg:col-span-8">
              {submitSuccess ? (
                <div className="py-10 text-center">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-[#16A34A] dark:text-[#4ADE80]" aria-hidden="true" />
                  <h2 className="mt-4 text-2xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                    Message Received
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-sm text-[#475569] dark:text-[#CBD5E1]">
                    Reference ID: <strong className="font-mono">{referenceId}</strong>. Our team
                    will get back to you shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFormData(INITIAL_FORM);
                      setSubmitSuccess(false);
                      setReferenceId("");
                    }}
                    className="snx-tap mt-6 rounded-full bg-[#673de6] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#5025d1]"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                  <div>
                    <h2 className="text-2xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                      Send Us a Message
                    </h2>
                    <p className="mt-1 text-sm text-[#475569] dark:text-[#A5B0C8]">
                      Tell us about your school and what you would like to see.
                    </p>
                  </div>

                  {serverError && (
                    <div className="flex items-start gap-2 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#DC2626] dark:border-[#6E273B] dark:bg-[#331624] dark:text-[#FB7185]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{serverError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5 text-sm">
                      <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">Full Name *</span>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="e.g. Principal Ananya Roy"
                        className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 text-[#0B1035] focus:border-[#673de6] focus:outline-none focus:ring-2 focus:ring-[#673de6]/20 dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                      />
                      {formErrors.name && (
                        <span className="block text-xs text-[#DC2626] dark:text-[#FB7185]">{formErrors.name}</span>
                      )}
                    </label>

                    <label className="block space-y-1.5 text-sm">
                      <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">School Email *</span>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="principal@school.edu.in"
                        className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 text-[#0B1035] focus:border-[#673de6] focus:outline-none focus:ring-2 focus:ring-[#673de6]/20 dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                      />
                      {formErrors.email && (
                        <span className="block text-xs text-[#DC2626] dark:text-[#FB7185]">{formErrors.email}</span>
                      )}
                    </label>

                    <label className="block space-y-1.5 text-sm">
                      <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">School Name</span>
                      <input
                        type="text"
                        value={formData.schoolName}
                        onChange={(e) => setFormData({ ...formData, schoolName: e.target.value })}
                        placeholder="e.g. Greenfield Public School"
                        className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 text-[#0B1035] focus:border-[#673de6] focus:outline-none focus:ring-2 focus:ring-[#673de6]/20 dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                      />
                    </label>

                    <label className="block space-y-1.5 text-sm">
                      <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">Phone (Optional)</span>
                      <input
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="+91 98XXXXXXXX"
                        className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 text-[#0B1035] focus:border-[#673de6] focus:outline-none focus:ring-2 focus:ring-[#673de6]/20 dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5 text-sm">
                      <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">Your Role</span>
                      <select
                        value={formData.role}
                        onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                        className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 text-[#0B1035] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                      >
                        <option>Principal / Administrator</option>
                        <option>School Owner / Trustee</option>
                        <option>Teacher / Coordinator</option>
                        <option>Accountant</option>
                        <option>IT Lead</option>
                      </select>
                    </label>

                    <label className="block space-y-1.5 text-sm">
                      <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">Inquiry Topic *</span>
                      <select
                        value={formData.subject}
                        onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                        className="h-11 w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 text-[#0B1035] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                      >
                        <option>Request a Product Demonstration</option>
                        <option>Pricing &amp; Custom Plans</option>
                        <option>Mobile App Rollout</option>
                        <option>Data Migration &amp; Onboarding</option>
                        <option>Technical Support</option>
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1.5 text-sm">
                    <span className="font-semibold text-[#24184d] dark:text-[#CBD5E1]">Message *</span>
                    <textarea
                      rows={5}
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      placeholder="Share your student count, boards, or questions..."
                      className="w-full rounded-[12px] border border-[#CBD5E1] bg-white p-3.5 text-[#0B1035] focus:border-[#673de6] focus:outline-none focus:ring-2 focus:ring-[#673de6]/20 dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                    />
                    {formErrors.message && (
                      <span className="block text-xs text-[#DC2626] dark:text-[#FB7185]">{formErrors.message}</span>
                    )}
                  </label>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="snx-btn-shine inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#673de6] px-8 text-sm font-bold text-white shadow-[0_12px_28px_rgba(103,61,230,0.3)] hover:bg-[#5025d1] disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{isSubmitting ? "Sending..." : "Send Message"}</span>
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
