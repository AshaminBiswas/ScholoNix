import React from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { LANDING_FAQS } from "../../data/landing-data";

export function OnboardingFaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="landing-faq-heading"
      className="bg-[#f9fafb] py-16 dark:bg-[#0B0E23] sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="mb-12 text-center">
          <span className="inline-flex rounded-full bg-[#f4f5ff] px-4 py-1.5 text-xs font-bold uppercase tracking-[0.09em] text-[#673de6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
            Support &amp; Answers
          </span>
          <h2
            id="landing-faq-heading"
            className="mt-4 text-3xl font-bold tracking-[-0.025em] text-[#2f1c6a] dark:text-[#F8FAFF] sm:text-4xl lg:text-[44px] lg:leading-[1.12]"
          >
            Questions Schools Often Ask
          </h2>
          <p className="mt-3 text-base text-[#555555] dark:text-[#A5B0C8]">
            Clear answers about getting started, modules, pricing, and security.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {LANDING_FAQS.map((faq, idx) => (
            <details
              key={faq.id}
              id={faq.id}
              open={idx === 0}
              className="group overflow-hidden rounded-[16px] border border-[#E5E7F2] bg-white transition-colors open:border-[#673de6]/50 open:shadow-sm dark:border-[#252C49] dark:bg-[#11152D] dark:open:border-[#8B5CF6]"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-left marker:content-none hover:bg-[#f4f5ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#673de6] dark:hover:bg-[#181D3A] dark:focus-visible:ring-[#B6A1FF]">
                <span className="text-[16px] font-bold text-[#2f1c6a] dark:text-[#F8FAFF] sm:text-[17px]">
                  {faq.question}
                </span>
                <ChevronDown
                  className="h-5 w-5 shrink-0 text-[#673de6] transition-transform duration-200 group-open:rotate-180 dark:text-[#B5A3FF]"
                  aria-hidden="true"
                />
              </summary>
              <div className="border-t border-[#E5E7F2]/70 px-5 pt-3 pb-5 dark:border-[#29304D]">
                <p className="text-sm leading-relaxed text-[#555555] dark:text-[#CBD5E1] sm:text-base">
                  {faq.answer}
                </p>
              </div>
            </details>
          ))}
        </div>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-6">
          <Link
            href="/contact"
            className="group inline-flex items-center gap-1.5 text-sm font-bold text-[#673de6] transition-colors hover:text-[#5025d1] dark:text-[#B5A3FF] dark:hover:text-[#DDD6FE]"
          >
            <span>Still have questions? Contact Support</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>
          <Link
            href="/faqs"
            className="text-sm font-semibold text-[#555555] hover:text-[#2f1c6a] dark:text-[#A5B0C8] dark:hover:text-[#F8FAFF]"
          >
            View all FAQs
          </Link>
        </div>
      </div>
    </section>
  );
}
