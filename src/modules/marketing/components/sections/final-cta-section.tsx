import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function FinalCtaSection() {
  return (
    <section
      id="final-cta"
      className="sx-cta-gradient relative overflow-hidden py-16 text-white sm:py-20 lg:py-24"
    >
      <div
        aria-hidden="true"
        className="animate-orb-a pointer-events-none absolute -top-24 right-[10%] h-72 w-72 rounded-full bg-[#22D3EE]/22 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="animate-orb-b pointer-events-none absolute -bottom-24 left-[8%] h-72 w-72 rounded-full bg-[#A78BFA]/25 blur-3xl"
      />

      <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="flex flex-col gap-5 lg:col-span-7">
          <h2 className="text-balance text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl lg:text-[48px] lg:leading-[1.12]">
            Ready to Transform Your School Management?
          </h2>
          <p className="max-w-xl text-base leading-relaxed text-white/90 sm:text-lg">
            Bring your school operations together with ScholoNix.
          </p>
          <div className="flex flex-col items-center gap-3.5 pt-2 sm:flex-row">
            <Link
              href="/register?step=1"
              className="group relative inline-flex h-[54px] w-full items-center justify-center gap-2 overflow-hidden rounded-[12px] bg-white px-7 text-[15px] font-bold text-[#1700BC] shadow-lg transition-transform duration-200 hover:-translate-y-0.5 hover:bg-[#F8F9FF] sm:w-auto"
            >
              <span
                aria-hidden="true"
                className="animate-btn-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#7200FF]/12 to-transparent"
              />
              <span className="relative z-10">Get Started</span>
              <ArrowRight className="relative z-10 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
            <Link
              href="/contact?intent=demo"
              className="inline-flex h-[54px] w-full items-center justify-center gap-2 rounded-[12px] border border-white/50 bg-white/10 px-7 text-[15px] font-bold text-white backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/20 sm:w-auto"
            >
              <span>Book a Demo</span>
            </Link>
          </div>
        </div>

        <div className="hidden lg:col-span-5 lg:block">
          <div className="sx-product-shadow rounded-[22px] border border-[#DDD6FE]/80 bg-white p-6 text-[#0B1035] dark:border-[#252C49] dark:bg-[#11152D] dark:text-[#F8FAFF]">
            <div className="mb-4 flex items-center justify-between border-b border-[#E5E7F2] pb-3 dark:border-[#29304D]">
              <span className="text-base font-extrabold">ScholoNix Campus</span>
              <span className="rounded-full bg-[#ECFDF3] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]">
                Live Demo
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3.5">
              <div className="rounded-[12px] bg-[#F5F3FF] p-4 dark:bg-[#0B0E23]">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#929DB8]">
                  Attendance
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  96.4%
                </p>
              </div>
              <div className="rounded-[12px] bg-[#F2F6FF] p-4 dark:bg-[#0B0E23]">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#929DB8]">
                  Admissions
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  37 New
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
