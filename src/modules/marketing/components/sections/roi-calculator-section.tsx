"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, Clock, FileText, Leaf } from "lucide-react";

export function RoiCalculatorSection() {
  const [students, setStudents] = useState(800);

  // Planning estimates derived strictly as illustrative operational models
  const adminHoursSavedPerMonth = Math.round(students * 0.12 + 24);
  const paperSheetsSavedPerYear = Math.round(students * 28);
  const reportCardHoursSavedPerTerm = Math.round(students * 0.08 + 8);

  return (
    <section className="border-t border-[#E2E8F0] bg-[#F8FAFC]/70 py-16 dark:border-[#2E2A69] dark:bg-[#0B0F24] sm:py-20 lg:py-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-6 shadow-xs dark:border-[#2E2A69] dark:bg-[#111827] sm:p-8 lg:p-10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA]">
                <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                Efficiency Estimator
              </span>
              <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl">
                Estimate Your School&apos;s Annual Time Savings
              </h2>
            </div>
            <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-center dark:border-[#2E2A69] dark:bg-[#0B0F24]">
              <div className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                Selected Campus Size
              </div>
              <output
                htmlFor="school-student-count"
                className="text-xl font-extrabold text-[#6D28D9] tabular-nums dark:text-[#A78BFA]"
              >
                {students.toLocaleString("en-IN")} students
              </output>
            </div>
          </div>

          <div className="mt-6">
            <label
              htmlFor="school-student-count"
              className="block text-sm font-semibold text-[#334155] dark:text-[#CBD5E1]"
            >
              Adjust student strength (100 to 5,000+)
            </label>
            <input
              id="school-student-count"
              type="range"
              min={100}
              max={5000}
              step={50}
              value={students}
              aria-valuetext={`${students} students`}
              onChange={(e) => setStudents(Number(e.target.value))}
              className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-[#E2E8F0] accent-[#6D28D9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6D28D9] dark:bg-[#2E2A69] dark:accent-[#A78BFA] dark:focus-visible:outline-[#A78BFA]"
            />
            <div className="mt-1.5 flex justify-between text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
              <span>100</span>
              <span>1,500</span>
              <span>3,000</span>
              <span>5,000</span>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#2E2A69] dark:bg-[#0B0F24]">
              <Clock className="h-5 w-5 text-[#6D28D9] dark:text-[#A78BFA]" aria-hidden="true" />
              <div className="mt-2.5 text-2xl font-extrabold text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {adminHoursSavedPerMonth.toLocaleString("en-IN")} hrs
              </div>
              <div className="mt-0.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Est. admin hours saved / month
              </div>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#2E2A69] dark:bg-[#0B0F24]">
              <Leaf className="h-5 w-5 text-[#10B981]" aria-hidden="true" />
              <div className="mt-2.5 text-2xl font-extrabold text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {paperSheetsSavedPerYear.toLocaleString("en-IN")}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Est. paper sheets saved / year
              </div>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#2E2A69] dark:bg-[#0B0F24]">
              <FileText className="h-5 w-5 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
              <div className="mt-2.5 text-2xl font-extrabold text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {reportCardHoursSavedPerTerm.toLocaleString("en-IN")} hrs
              </div>
              <div className="mt-0.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Est. saved per exam result cycle
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col items-start justify-between gap-4 border-t border-[#E2E8F0] pt-5 dark:border-[#2E2A69] sm:flex-row sm:items-center">
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              Illustrative planning estimate comparing manual registers to digital receipts,
              attendance, and automated bulk report cards.
            </p>
            <Link
              href={`/contact?intent=demo&students=${students}` as never}
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-[#6D28D9] transition-colors hover:text-[#7C3AED] dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
            >
              <span>Request a rollout plan</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
