import React from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { LANDING_FAQS } from "../../data/landing-data";

export function OnboardingFaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="landing-faq-heading"
      className="bg-white py-16 dark:bg-[#07091A] sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="mb-12 text-center">
          <h2
            id="landing-faq-heading"
            className="text-3xl font-extrabold tracking-[-0.025em] text-[#0B1035] dark:text-[#F8FAFF] sm:text-4xl lg:text-[48px] lg:leading-[1.12]"
          >
            Questions Schools Often Ask
          </h2>
          <p className="mt-3 text-base text-[#475569] dark:text-[#A5B0C8]">
            Clear answers about getting started, modules, pricing, and security.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {LANDING_FAQS.map((faq, idx) => (
            <details
              key={faq.id}
              id={faq.id}
              open={idx === 0}
              className="group overflow-hidden rounded-[16px] border border-[#E5E7F2] bg-white transition-colors open:border-[#DDD6FE] open:shadow-sm dark:border-[#252C49] dark:bg-[#11152D] dark:open:border-[#8B5CF6]"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-left marker:content-none hover:bg-[#F8F9FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B3DFF] dark:hover:bg-[#181D3A] dark:focus-visible:ring-[#B6A1FF]">
                <span className="text-[17px] font-bold text-[#0B1035] dark:text-[#F8FAFF] sm:text-[18px]">
                  {faq.question}
                </span>
                <ChevronDown
                  className="h-5 w-5 shrink-0 text-[#7200FF] transition-transform duration-200 group-open:rotate-180 dark:text-[#B5A3FF]"
                  aria-hidden="true"
                />
              </summary>
              <div className="border-t border-[#E5E7F2]/70 px-5 pt-3 pb-5 dark:border-[#29304D]">
                <p className="text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1] sm:text-base">
                  {faq.answer}
                </p>
              </div>
            </details>
          ))}
        </div>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-6">
          <Link
            href="/contact"
            className="group inline-flex items-center gap-1.5 text-sm font-bold text-[#1700BC] transition-colors hover:text-[#7200FF] dark:text-[#B5A3FF] dark:hover:text-[#DDD6FE]"
          >
            <span>Still have questions? Contact Support</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>
          <Link
            href="/faqs"
            className="text-sm font-semibold text-[#475569] hover:text-[#0B1035] dark:text-[#A5B0C8] dark:hover:text-[#F8FAFF]"
          >
            View all FAQs
          </Link>
        </div>
      </div>
    </section>
  );
}
