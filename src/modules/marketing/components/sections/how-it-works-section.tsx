"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";

const STEPS = [
  {
    step: "STEP 01",
    title: "Create Your School Account",
    desc: "Register your institution and complete your school profile.",
    cardLabel: "Institution Setup",
    cardValue: "Sample School Workspace",
    highlight: false,
  },
  {
    step: "STEP 02",
    title: "Set Up Your School",
    desc: "Configure classes, academic sessions, staff and student details.",
    cardLabel: "Academic Session",
    cardValue: "2026–27 • Classes 1 to 12",
    highlight: false,
  },
  {
    step: "STEP 03",
    title: "Manage Everything Together",
    desc: "Start managing your daily school operations from one platform.",
    cardLabel: "Campus Live",
    cardValue: "Attendance, Fees & Notices Active",
    highlight: true,
  },
];

export function HowItWorksSection() {
  const { showRegisterOnWebsite } = useWebsiteConfig();

  return (
    <section className="bg-white py-16 dark:bg-[#07091A] sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-12 max-w-2xl text-center lg:mb-14">
          <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-[#0B1035] dark:text-[#F8FAFF] sm:text-4xl lg:text-[48px] lg:leading-[1.12]">
            Get Your School Started in Three Steps
          </h2>
          <p className="mt-3 text-base text-[#475569] dark:text-[#A5B0C8]">
            Move from manual registers and scattered spreadsheets to a unified cloud campus.
          </p>
        </div>

        <div className="relative grid grid-cols-1 gap-6 md:grid-cols-3">
          {/* Desktop subtle connecting progress line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-11 right-[16%] left-[16%] hidden h-[2px] bg-gradient-to-r from-[#DDD6FE] via-[#7200FF]/45 to-[#2400FF]/55 md:block dark:from-[#252C49] dark:via-[#8B5CF6]/60 dark:to-[#22D3EE]/50"
          />

          {STEPS.map((item) => (
            <div
              key={item.step}
              className="relative flex flex-col gap-4 rounded-[20px] border border-[#E5E7F2] bg-[#F8F9FF] p-6 transition-all duration-200 hover:-translate-y-1 hover:border-[#DDD6FE] hover:shadow-md dark:border-[#252C49] dark:bg-[#0B0E23] dark:hover:border-[#51458A]"
            >
              <span className="self-start rounded-full border border-[#DDD6FE] bg-white px-3 py-1 text-[11px] font-bold tracking-wider text-[#7200FF] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#B5A3FF]">
                {item.step}
              </span>
              <h3 className="text-xl font-bold text-[#0B1035] dark:text-[#F8FAFF] sm:text-2xl">
                {item.title}
              </h3>
              <p className="text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1] sm:text-base">
                {item.desc}
              </p>
              <div
                className={`mt-auto rounded-[12px] border p-4 ${
                  item.highlight
                    ? "border-[#DDD6FE] bg-[#F5F3FF] dark:border-[#51458A] dark:bg-[#151933]"
                    : "border-[#E5E7F2] bg-white dark:border-[#252C49] dark:bg-[#11152D]"
                }`}
              >
                <p
                  className={`text-[11px] font-bold ${
                    item.highlight
                      ? "text-[#1700BC] dark:text-[#B5A3FF]"
                      : "text-[#64748B] dark:text-[#929DB8]"
                  }`}
                >
                  {item.cardLabel}
                </p>
                <p className="mt-1 text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                  {item.cardValue}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-10 text-center">
          <Link
            href={showRegisterOnWebsite ? "/register?step=1" : "/contact?intent=demo"}
            className="sx-btn-gradient group inline-flex items-center gap-2 rounded-[12px] px-6 py-3.5 text-sm font-bold text-white transition-transform duration-200 hover:-translate-y-0.5"
          >
            <span>
              {showRegisterOnWebsite ? "Create Your School Account" : "Request School Onboarding"}
            </span>
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </section>
  );
}
