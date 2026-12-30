import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  FileText,
  Megaphone,
  PieChart,
  PlaySquare,
  UserPlus,
} from "lucide-react";

export function ModulesBentoSection() {
  return (
    <section
      id="features"
      className="bg-white py-16 dark:bg-[#07091A] sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-12 max-w-3xl text-center lg:mb-14">
          <span className="inline-block text-xs font-bold uppercase tracking-[0.16em] text-[#7200FF] dark:text-[#A78BFA]">
            THE PLATFORM
          </span>
          <h2 className="mt-3 text-balance text-3xl font-extrabold tracking-[-0.025em] text-[#0B1035] dark:text-[#F8FAFF] sm:text-4xl lg:text-[48px] lg:leading-[1.12]">
            Everything Your School Needs. All in One Place.
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-[#475569] dark:text-[#A5B0C8] sm:text-lg">
            Bring your academic, administrative and financial operations together in one
            connected workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-12 lg:gap-6">
          {/* 01. Admissions Management (6 cols) */}
          <article className="sx-card-shadow group flex flex-col justify-between gap-6 rounded-[24px] border border-[#E5E7F2] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#DDD6FE] dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A] md:col-span-6 md:p-8">
            <div>
              <div className="mb-4 flex items-center justify-between gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F5F3FF] text-[#7200FF] transition-transform duration-300 group-hover:scale-110 dark:bg-[#151933] dark:text-[#B5A3FF]">
                  <UserPlus className="h-5 w-5" aria-hidden="true" />
                </span>
                <Link
                  href="/features"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#1700BC] transition-colors hover:text-[#7200FF] dark:text-[#B5A3FF] dark:hover:text-[#DDD6FE]"
                >
                  <span>Learn more</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
              </div>
              <h3 className="text-xl font-bold text-[#0B1035] dark:text-[#F8FAFF] sm:text-2xl">
                Admissions Management
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1] sm:text-base">
                Track enquiries, applications, document verification, and student onboarding from
                a single pipeline.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 rounded-[16px] border border-[#E5E7F2] bg-[#F8F9FF] p-4 dark:border-[#252C49] dark:bg-[#0B0E23]">
              {[
                { name: "Aarav Mehta • Class 7", badge: "Enrolled", cls: "bg-[#ECFDF3] text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]" },
                { name: "Zoya Khan • Class 3", badge: "Interview", cls: "bg-[#EFF6FF] text-[#2563EB] dark:bg-[#102344] dark:text-[#60A5FA]" },
                { name: "Vivaan Joshi • Class 11", badge: "Pending Docs", cls: "bg-[#FFFBEB] text-[#B45309] dark:bg-[#302414] dark:text-[#FBBF24]" },
              ].map((row) => (
                <div key={row.name} className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{row.name}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${row.cls}`}>
                    {row.badge}
                  </span>
                </div>
              ))}
            </div>
          </article>

          {/* 02. Attendance Management (3 cols) */}
          <article className="sx-card-shadow group flex flex-col justify-between gap-5 rounded-[24px] border border-[#E5E7F2] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#DDD6FE] dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A] md:col-span-3">
            <div>
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F2F6FF] text-[#2400FF] transition-transform duration-300 group-hover:scale-110 dark:bg-[#151933] dark:text-[#60A5FA]">
                <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                Attendance Management
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                Daily class-wise marking and instant attendance pattern visibility.
              </p>
            </div>
            <div className="flex items-center justify-between rounded-[16px] border border-[#DDD6FE] bg-[#F5F3FF] p-4 dark:border-[#252C49] dark:bg-[#0B0E23]">
              <div>
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#929DB8]">
                  Daily Rate
                </p>
                <p className="text-2xl font-extrabold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  96.4%
                </p>
              </div>
              <PieChart className="h-9 w-9 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
            </div>
          </article>

          {/* 03. Fees & Payments (3 cols) */}
          <article className="sx-card-shadow group flex flex-col justify-between gap-5 rounded-[24px] border border-[#E5E7F2] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#DDD6FE] dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A] md:col-span-3">
            <div>
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F5F3FF] text-[#7200FF] transition-transform duration-300 group-hover:scale-110 dark:bg-[#151933] dark:text-[#B5A3FF]">
                <CreditCard className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                Fees &amp; Payments
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                Online fee collection, pending dues tracking, and instant PDF receipts.
              </p>
            </div>
            <div className="rounded-[16px] border border-[#E5E7F2] bg-[#F8F9FF] p-4 dark:border-[#252C49] dark:bg-[#0B0E23]">
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#929DB8]">
                Collected (Demo)
              </p>
              <p className="text-2xl font-extrabold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                ₹4,85,000
              </p>
              <span className="mt-1 inline-block text-xs font-bold text-[#16A34A] dark:text-[#4ADE80]">
                Receipt #SN-2041
              </span>
            </div>
          </article>

          {/* 04. Academic Management (4 cols) */}
          <article className="sx-card-shadow group flex flex-col justify-between gap-5 rounded-[24px] border border-[#E5E7F2] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#DDD6FE] dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A] md:col-span-4">
            <div>
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F2F6FF] text-[#2400FF] transition-transform duration-300 group-hover:scale-110 dark:bg-[#151933] dark:text-[#60A5FA]">
                <CalendarDays className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                Academic Management
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                Organize classes, sections, subjects, and weekly timetables cleanly.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
              <div className="rounded-[10px] bg-[#F5F3FF] p-2.5 text-[#1700BC] dark:bg-[#151933] dark:text-[#B5A3FF]">
                09:00 Math
              </div>
              <div className="rounded-[10px] bg-[#F2F6FF] p-2.5 text-[#2400FF] dark:bg-[#102344] dark:text-[#60A5FA]">
                10:00 Sci
              </div>
              <div className="rounded-[10px] bg-[#F8F9FF] p-2.5 text-[#0B1035] dark:bg-[#0B0E23] dark:text-[#CBD5E1]">
                11:00 Eng
              </div>
            </div>
          </article>

          {/* 05. Student Management (4 cols) */}
          <article className="sx-card-shadow group flex flex-col justify-between gap-5 rounded-[24px] border border-[#E5E7F2] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#DDD6FE] dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A] md:col-span-4">
            <div>
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F5F3FF] text-[#7200FF] transition-transform duration-300 group-hover:scale-110 dark:bg-[#151933] dark:text-[#B5A3FF]">
                <BadgeCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                Student Management
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                Complete student profiles, guardian details, and academic records.
              </p>
            </div>
            <div className="flex items-center gap-3 rounded-[14px] border border-[#E5E7F2] bg-[#F8F9FF] p-3 dark:border-[#252C49] dark:bg-[#0B0E23]">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#7200FF] text-xs font-extrabold text-white dark:bg-[#635BFF]">
                AS
              </div>
              <div>
                <p className="text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]">Aarav Sharma</p>
                <p className="text-xs text-[#64748B] dark:text-[#929DB8]">
                  Class 8-A • Roll #14 (Demo)
                </p>
              </div>
            </div>
          </article>

          {/* 06. Communication (4 cols) */}
          <article className="sx-card-shadow group flex flex-col justify-between gap-5 rounded-[24px] border border-[#E5E7F2] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#DDD6FE] dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A] md:col-span-4">
            <div>
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F2F6FF] text-[#2400FF] transition-transform duration-300 group-hover:scale-110 dark:bg-[#151933] dark:text-[#60A5FA]">
                <Megaphone className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-bold text-[#0B1035] dark:text-[#F8FAFF]">Communication</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                Broadcast notices, track acknowledgements, and host P2P/group calls.
              </p>
            </div>
            <div className="rounded-[14px] border border-[#E5E7F2] bg-[#F8F9FF] p-3.5 dark:border-[#252C49] dark:bg-[#0B0E23]">
              <div className="mb-2 flex items-center justify-between text-xs font-bold">
                <span className="text-[#0B1035] dark:text-[#F8FAFF]">PTM Notice Sent</span>
                <span className="tabular-nums text-[#7200FF] dark:text-[#B5A3FF]">92% Read</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E0F7] dark:bg-[#252C49]">
                <div className="h-full w-11/12 rounded-full bg-gradient-to-r from-[#2400FF] to-[#8B3DFF] dark:from-[#635BFF] dark:to-[#22D3EE]" />
              </div>
            </div>
          </article>

          {/* 07. Study Materials (6 cols) */}
          <article className="sx-card-shadow group flex flex-col justify-between gap-5 rounded-[24px] border border-[#E5E7F2] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#DDD6FE] dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A] md:col-span-6 md:p-8">
            <div>
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F5F3FF] text-[#7200FF] transition-transform duration-300 group-hover:scale-110 dark:bg-[#151933] dark:text-[#B5A3FF]">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-bold text-[#0B1035] dark:text-[#F8FAFF] sm:text-2xl">
                Study Materials &amp; YouTube Resources
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1] sm:text-base">
                Organize class-wise PDFs, worksheets, presentations, and curated YouTube video
                lessons for students.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-2.5 rounded-[14px] border border-[#DDD6FE] bg-[#F5F3FF]/70 p-3.5 dark:border-[#252C49] dark:bg-[#0B0E23]">
                <FileText className="h-5 w-5 shrink-0 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
                <span className="truncate text-xs font-bold text-[#0B1035] dark:text-[#F8FAFF] sm:text-sm">
                  Physics_Ch4_Notes.pdf
                </span>
              </div>
              <div className="flex items-center gap-2.5 rounded-[14px] border border-[#E5E7F2] bg-[#F2F6FF] p-3.5 dark:border-[#252C49] dark:bg-[#0B0E23]">
                <PlaySquare className="h-5 w-5 shrink-0 text-[#2400FF] dark:text-[#60A5FA]" aria-hidden="true" />
                <span className="truncate text-xs font-bold text-[#0B1035] dark:text-[#F8FAFF] sm:text-sm">
                  Lab Video Lesson
                </span>
              </div>
            </div>
          </article>

          {/* 08. Reports & Analytics (6 cols) */}
          <article className="sx-card-shadow group flex flex-col justify-between gap-5 rounded-[24px] border border-[#E5E7F2] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#DDD6FE] dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A] md:col-span-6 md:p-8">
            <div>
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F2F6FF] text-[#2400FF] transition-transform duration-300 group-hover:scale-110 dark:bg-[#151933] dark:text-[#22D3EE]">
                <BarChart3 className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-bold text-[#0B1035] dark:text-[#F8FAFF] sm:text-2xl">
                Reports &amp; Analytics
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1] sm:text-base">
                Actionable financial summaries, attendance insights, and 12-theme report cards.
              </p>
            </div>
            <div className="rounded-[16px] border border-[#E5E7F2] bg-[#F8F9FF] p-4 dark:border-[#252C49] dark:bg-[#0B0E23]">
              <svg viewBox="0 0 320 64" className="h-14 w-full" fill="none" aria-hidden="true">
                <path
                  d="M4 52 C45 48, 80 30, 125 34 C170 38, 210 14, 260 16 C285 17, 302 8, 316 6"
                  stroke="#8B5CF6"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <path
                  d="M4 56 C50 52, 95 42, 140 44 C185 46, 230 30, 275 32 C295 33, 308 26, 316 24"
                  stroke="#22D3EE"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray="4 3"
                />
              </svg>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
