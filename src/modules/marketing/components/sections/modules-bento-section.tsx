import React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  Bus,
  FileText,
  Languages,
  Layers,
  MessageSquare,
  PhoneCall,
  Receipt,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";

export function ModulesBentoSection() {
  return (
    <section
      id="modules"
      aria-labelledby="bento-heading"
      className="bg-white py-16 dark:bg-[#07091A] sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
        {/* Header: Left H2 + Right Summary */}
        <div className="mb-12 grid grid-cols-1 items-end gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <span className="inline-flex rounded-full bg-[#f4f5ff] px-4 py-1.5 text-xs font-bold uppercase tracking-[0.09em] text-[#673de6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
              What We Offer
            </span>
            <h2
              id="bento-heading"
              className="mt-4 text-[clamp(2rem,3.6vw,3.15rem)] font-bold leading-[1.1] tracking-[-0.028em] text-[#2f1c6a] dark:text-[#F8FAFF]"
            >
              Built to Power Every Part of Your Campus
            </h2>
          </div>
          <p className="text-base leading-relaxed text-[#555555] dark:text-[#A5B0C8] lg:col-span-5 lg:pb-1">
            Five connected capability pillars designed around how school admins,
            teachers, parents, and transport teams actually work every day.
          </p>
        </div>

        {/* Exact Eskooly 5-Card Asymmetric Bento Grid (4 Light framing 1 Tall Central #2f1c6a) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* LEFT STACK (2 Light Cards) */}
          <div className="flex flex-col gap-6">
            {/* Card 1: Multi-User Access */}
            <article className="group flex flex-1 flex-col justify-between overflow-hidden rounded-[24px] border border-[#E5E7F2] bg-[#f5f5f8] p-7 transition-all hover:border-[#673de6]/50 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <div className="flex items-start justify-between gap-4">
                  <span className="inline-flex rounded-full bg-[#2f1c6a] px-3.5 py-1 text-[11px] font-bold text-white dark:bg-[#673de6]">
                    Multi-User Access
                  </span>
                  <Link
                    href="/for-schools"
                    aria-label="Explore Multi-User Access"
                    className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full border border-[#D4D8E8] bg-white text-[#2f1c6a] transition-all group-hover:border-[#673de6] group-hover:bg-[#673de6] group-hover:text-white dark:border-[#2E3659] dark:bg-[#151933] dark:text-[#F8FAFF]"
                  >
                    <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                  </Link>
                </div>
                <h3 className="mt-5 text-xl font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                  Dedicated Role Portals
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#555555] dark:text-[#A5B0C8]">
                  Separate workspaces with RBAC permissions for school owners, principals,
                  teachers, accountants, parents, students, and drivers.
                </p>
              </div>

              {/* Bottom Graphic */}
              <div className="mt-7 grid grid-cols-2 gap-2.5">
                {[
                  { label: "Admin", icon: ShieldCheck },
                  { label: "Teacher", icon: Users },
                  { label: "Parent", icon: Smartphone },
                  { label: "Driver", icon: Bus },
                ].map((role) => {
                  const Icon = role.icon;
                  return (
                    <div
                      key={role.label}
                      className="flex items-center gap-2 rounded-[14px] border border-[#E5E7F2] bg-white px-3 py-2.5 text-xs font-bold text-[#2f1c6a] dark:border-[#29304D] dark:bg-[#181D3A] dark:text-[#F8FAFF]"
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EAEAFF] text-[#673de6] dark:bg-[#251E52] dark:text-[#C4B5FD]">
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span>{role.label}</span>
                    </div>
                  );
                })}
              </div>
            </article>

            {/* Card 2: Communication Tools */}
            <article className="group flex flex-1 flex-col justify-between overflow-hidden rounded-[24px] border border-[#E5E7F2] bg-[#f5f5f8] p-7 transition-all hover:border-[#673de6]/50 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <div className="flex items-start justify-between gap-4">
                  <span className="inline-flex rounded-full bg-[#673de6] px-3.5 py-1 text-[11px] font-bold text-white">
                    Calling &amp; Chat
                  </span>
                  <Link
                    href="/features"
                    aria-label="Explore Calling and Chat"
                    className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full border border-[#D4D8E8] bg-white text-[#2f1c6a] transition-all group-hover:border-[#673de6] group-hover:bg-[#673de6] group-hover:text-white dark:border-[#2E3659] dark:bg-[#151933] dark:text-[#F8FAFF]"
                  >
                    <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                  </Link>
                </div>
                <h3 className="mt-5 text-xl font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                  Encrypted Voice &amp; Video Calls
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#555555] dark:text-[#A5B0C8]">
                  Built-in P2P calling, teacher-only class group calls, Bluetooth audio
                  routing, voice notes, and 100 MB validated file sharing.
                </p>
              </div>

              {/* Bottom Graphic */}
              <div className="mt-7 rounded-[18px] bg-[#673de6] p-4 text-white shadow-lg">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="inline-flex items-center gap-1.5">
                    <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                    Class 10-A Call
                  </span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px]">
                    Teacher Host
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-2 text-[11px] text-[#E9D5FF]">
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>PDF, ZIP, PPT &amp; Voice Notes up to 100 MB</span>
                </div>
              </div>
            </article>
          </div>

          {/* CENTER TALL DARK PURPLE CARD (#2f1c6a) */}
          <article className="group flex flex-col justify-between overflow-hidden rounded-[24px] bg-[#2f1c6a] p-8 text-white shadow-[0_24px_60px_rgba(47,28,106,0.28)] dark:border dark:border-[#4C3599]/60">
            <div>
              <div className="flex items-start justify-between gap-4">
                <span className="inline-flex rounded-full bg-[#673de6] px-3.5 py-1 text-[11px] font-bold text-white">
                  Comprehensive Reports
                </span>
                <Link
                  href="/features"
                  aria-label="Explore Comprehensive Reports"
                  className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition-all group-hover:border-[#673de6] group-hover:bg-[#673de6]"
                >
                  <ArrowUpRight className="h-6 w-6" aria-hidden="true" />
                </Link>
              </div>
              <h3 className="mt-7 text-2xl font-bold leading-tight text-white sm:text-3xl">
                12-Theme Report Cards &amp; Auto Bulk PDF Export
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#D8D0F5]">
                Customize card layouts with your school crest and colors. Once teachers
                enter marks, report cards render automatically in the background for
                scheduled publishing, printing, and full-class bulk download.
              </p>
            </div>

            {/* Layered Central Visual Stack */}
            <div className="mt-10 space-y-3">
              <div className="rounded-[18px] border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-bold">
                    <Layers className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
                    Report Theme Studio
                  </span>
                  <span className="rounded-full bg-[#673de6] px-2.5 py-0.5 text-[10px] font-bold">
                    12 Themes
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {["Royal", "Classic", "Modern"].map((t) => (
                    <div
                      key={t}
                      className="rounded-[10px] border border-white/15 bg-white/10 py-3 text-center text-[11px] font-bold text-[#EEF2FF]"
                    >
                      {t}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-[18px] bg-white p-4 text-[#2f1c6a] shadow-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#555555]">
                      Class Export Queue
                    </p>
                    <p className="text-lg font-extrabold text-[#2f1c6a]">
                      Background PDF Ready
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAEAFF] text-[#673de6]">
                    <BarChart3 className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#15803D]">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Auto-branded logo, grades &amp; student details</span>
                </div>
              </div>
            </div>
          </article>

          {/* RIGHT STACK (2 Light Cards) */}
          <div className="flex flex-col gap-6">
            {/* Card 4: Stay Connected */}
            <article className="group flex flex-1 flex-col justify-between overflow-hidden rounded-[24px] border border-[#E5E7F2] bg-[#f5f5f8] p-7 transition-all hover:border-[#673de6]/50 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <div className="flex items-start justify-between gap-4">
                  <span className="inline-flex rounded-full bg-[#2f1c6a] px-3.5 py-1 text-[11px] font-bold text-white dark:bg-[#673de6]">
                    Stay Connected
                  </span>
                  <Link
                    href="/features"
                    aria-label="Explore Parent Connectivity"
                    className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full border border-[#D4D8E8] bg-white text-[#2f1c6a] transition-all group-hover:border-[#673de6] group-hover:bg-[#673de6] group-hover:text-white dark:border-[#2E3659] dark:bg-[#151933] dark:text-[#F8FAFF]"
                  >
                    <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                  </Link>
                </div>
                <h3 className="mt-5 text-xl font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                  Multilingual Notices &amp; Apps
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#555555] dark:text-[#A5B0C8]">
                  Broadcast announcements with read acknowledgements across mobile apps
                  localized in English, Hindi, Bengali, and Arabic (RTL).
                </p>
              </div>

              {/* Bottom Graphic */}
              <div className="mt-7 flex items-center justify-between gap-3 rounded-[16px] border border-[#E5E7F2] bg-white p-4 dark:border-[#29304D] dark:bg-[#181D3A]">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAEAFF] text-[#673de6] dark:bg-[#251E52] dark:text-[#C4B5FD]">
                    <Languages className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                      EN · HI · BN · AR
                    </p>
                    <p className="text-[11px] text-[#555555] dark:text-[#A5B0C8]">
                      Full RTL layout support
                    </p>
                  </div>
                </div>
                <Bell className="h-4 w-4 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
              </div>
            </article>

            {/* Card 5: Fees & Transport Ops */}
            <article className="group flex flex-1 flex-col justify-between overflow-hidden rounded-[24px] border border-[#E5E7F2] bg-[#f5f5f8] p-7 transition-all hover:border-[#673de6]/50 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <div className="flex items-start justify-between gap-4">
                  <span className="inline-flex rounded-full bg-[#673de6] px-3.5 py-1 text-[11px] font-bold text-white">
                    Fees &amp; Transport
                  </span>
                  <Link
                    href="/features"
                    aria-label="Explore Fees and Transport"
                    className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full border border-[#D4D8E8] bg-white text-[#2f1c6a] transition-all group-hover:border-[#673de6] group-hover:bg-[#673de6] group-hover:text-white dark:border-[#2E3659] dark:bg-[#151933] dark:text-[#F8FAFF]"
                  >
                    <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                  </Link>
                </div>
                <h3 className="mt-5 text-xl font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                  Auto Fee Receipts &amp; Live Bus GPS
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#555555] dark:text-[#A5B0C8]">
                  Exact transactional fee accounting with instant CDN PDF receipts,
                  plus active-trip bus tracking with driver audio-only safety mode.
                </p>
              </div>

              {/* Bottom Graphic */}
              <div className="mt-7 grid grid-cols-2 gap-3">
                <div className="rounded-[14px] border border-[#E5E7F2] bg-white p-3 dark:border-[#29304D] dark:bg-[#181D3A]">
                  <Receipt className="h-4 w-4 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                  <p className="mt-1.5 text-xs font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                    Auto PDF
                  </p>
                  <p className="text-[10px] text-[#555555] dark:text-[#A5B0C8]">
                    Instant receipts
                  </p>
                </div>
                <div className="rounded-[14px] border border-[#E5E7F2] bg-white p-3 dark:border-[#29304D] dark:bg-[#181D3A]">
                  <Bus className="h-4 w-4 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
                  <p className="mt-1.5 text-xs font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                    Driver App
                  </p>
                  <p className="text-[10px] text-[#555555] dark:text-[#A5B0C8]">
                    Live route GPS
                  </p>
                </div>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}