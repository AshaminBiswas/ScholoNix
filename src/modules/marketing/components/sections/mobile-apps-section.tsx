import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bluetooth,
  Bus,
  Download,
  Globe,
  Moon,
  PhoneCall,
  Smartphone,
  WifiOff,
} from "lucide-react";

const APP_PILLS = [
  { icon: Globe, label: "English · हिन्दी · বাংলা · العربية (RTL)" },
  { icon: WifiOff, label: "Offline Resilient Screens" },
  { icon: Bluetooth, label: "Bluetooth Call Audio" },
  { icon: Moon, label: "Light & Dark Theme Parity" },
];

export function MobileAppsSection() {
  return (
    <section id="mobile-apps" className="py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left Copy */}
          <div className="space-y-6 lg:col-span-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA]">
              Mobile Ecosystem
            </p>
            <h2 className="text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-4xl">
              Two Focused Mobile Apps. Four Built-In Languages.
            </h2>
            <p className="text-base leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
              Give parents, students, teachers, and bus drivers fast, clutter-free native
              experiences designed for everyday school routines—even on low bandwidth.
            </p>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {APP_PILLS.map((pill) => {
                const Icon = pill.icon;
                return (
                  <div
                    key={pill.label}
                    className="flex items-center gap-2 rounded-[10px] border border-[#E2E8F0] bg-white px-3 py-2.5 text-xs font-semibold text-[#334155] dark:border-[#2E2A69] dark:bg-[#111827] dark:text-[#CBD5E1]"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-[#6D28D9] dark:text-[#A78BFA]" aria-hidden="true" />
                    <span>{pill.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="pt-2">
              <Link
                href="/contact?intent=demo"
                className="inline-flex items-center gap-2 rounded-[10px] border border-[#CBD5E1] bg-white px-5 py-3 text-sm font-bold text-[#0F172A] transition-colors hover:border-[#8B5CF6] hover:bg-[#F8FAFC] dark:border-[#2E2A69] dark:bg-[#111827] dark:text-[#F8FAFC] dark:hover:bg-[#1E1B4B]"
              >
                <Smartphone className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA]" />
                <span>Request Android APK &amp; Rollout</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Right Dual Phone Frames */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-7">
            {/* Campus App */}
            <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-md dark:border-[#2E2A69] dark:bg-[#111827]">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#2E2A69]">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA]">
                    Parents &amp; Students
                  </span>
                  <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    ScholoNix Campus
                  </h3>
                </div>
                <span className="rounded-full bg-[#F3E8FF] px-2.5 py-1 text-[10px] font-bold text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                  বাংলা / HI / EN / AR
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                <div className="flex items-center justify-between rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#2E2A69] dark:bg-[#0B0F24]">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Fee Receipt PDF
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Verified · Ready on CDN
                    </div>
                  </div>
                  <Download className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                </div>

                <div className="flex items-center justify-between rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#2E2A69] dark:bg-[#0B0F24]">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Published Report Card
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      QR-stamped · Term 2 Live
                    </div>
                  </div>
                  <span className="rounded bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#15803D] dark:bg-[#064E3B] dark:text-[#34D399]">
                    Live
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#2E2A69] dark:bg-[#0B0F24]">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Direct Teacher Call
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Minimized chat · Voice notes
                    </div>
                  </div>
                  <PhoneCall className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
                </div>
              </div>
            </div>

            {/* Teacher & Driver App */}
            <div className="rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-md dark:border-[#2E2A69] dark:bg-[#111827] sm:translate-y-6">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#2E2A69]">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7] dark:text-[#38BDF8]">
                    Staff &amp; Fleet
                  </span>
                  <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Teacher &amp; Driver
                  </h3>
                </div>
                <span className="rounded-full bg-[#E0F2FE] px-2.5 py-1 text-[10px] font-bold text-[#0369A1] dark:bg-[#0C4A6E] dark:text-[#7DD3FC]">
                  BT Hands-Free
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                <div className="flex items-center justify-between rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#2E2A69] dark:bg-[#0B0F24]">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Bulk Class Report Cards
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Download entire class in 1 tap
                    </div>
                  </div>
                  <Download className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA]" aria-hidden="true" />
                </div>

                <div className="flex items-center justify-between rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#2E2A69] dark:bg-[#0B0F24]">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Group Class Call Host
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Teacher-only start controls
                    </div>
                  </div>
                  <span className="rounded bg-[#F3E8FF] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                    Host
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#2E2A69] dark:bg-[#0B0F24]">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Active Bus Route
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Stop timings &amp; check-ins
                    </div>
                  </div>
                  <Bus className="h-4 w-4 text-[#0F766E] dark:text-[#2DD4BF]" aria-hidden="true" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
