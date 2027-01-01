"use client";

import React from "react";
import {
  Bell,
  BookOpen,
  Bus,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Home,
  MessageSquare,
  PhoneCall,
  ShieldAlert,
  User,
  Users,
  Wallet,
} from "lucide-react";

export type AppShowcaseTabId = "family" | "teacher" | "results" | "driver";
export type AppPreviewLocale = "en" | "hi" | "bn" | "ar";

interface PreviewCopy {
  dir: "ltr" | "rtl";
  greeting: string;
  studentName: string;
  classLabel: string;
  attendance: string;
  fees: string;
  paid: string;
  weeklyAttendance: string;
  quickActions: [string, string, string, string];
  teacherDesk: string;
  students: string;
  present: string;
  markRollCall: string;
  nextPeriod: string;
  resultsTitle: string;
  reportThemes: string;
  termFees: string;
  receiptReady: string;
  driverRoute: string;
  activeTrip: string;
  boarded: string;
  markStop: string;
  sos: string;
}

export const PREVIEW_LOCALES: Record<AppPreviewLocale, { label: string; copy: PreviewCopy }> = {
  en: {
    label: "EN",
    copy: {
      dir: "ltr",
      greeting: "Good morning,",
      studentName: "Aanya",
      classLabel: "Class VIII-A · Roll 14",
      attendance: "Attendance",
      fees: "Fees",
      paid: "Paid",
      weeklyAttendance: "Weekly Attendance",
      quickActions: ["Homework", "Results", "Notices", "Bus Live"],
      teacherDesk: "Teacher Desk",
      students: "Students",
      present: "Present",
      markRollCall: "Mark Roll Call",
      nextPeriod: "09:30 AM · Science · VIII-A",
      resultsTitle: "Term Results",
      reportThemes: "12 Themes Ready",
      termFees: "Term II Fees",
      receiptReady: "PDF Receipt Ready",
      driverRoute: "Route 04",
      activeTrip: "Active Trip",
      boarded: "18 / 24 Boarded",
      markStop: "Mark Stop",
      sos: "SOS / Help",
    },
  },
  hi: {
    label: "हिन्दी",
    copy: {
      dir: "ltr",
      greeting: "सुप्रभात,",
      studentName: "आन्या",
      classLabel: "कक्षा VIII-A · रोल 14",
      attendance: "उपस्थिति",
      fees: "शुल्क",
      paid: "भुगतान",
      weeklyAttendance: "साप्ताहिक उपस्थिति",
      quickActions: ["होमवर्क", "परिणाम", "सूचना", "बस लाइव"],
      teacherDesk: "शिक्षक डेस्क",
      students: "छात्र",
      present: "उपस्थित",
      markRollCall: "उपस्थिति दर्ज करें",
      nextPeriod: "09:30 AM · विज्ञान · VIII-A",
      resultsTitle: "सत्र परिणाम",
      reportThemes: "12 थीम तैयार",
      termFees: "सत्र II शुल्क",
      receiptReady: "PDF रसीद तैयार",
      driverRoute: "रूट 04",
      activeTrip: "सक्रिय यात्रा",
      boarded: "18 / 24 सवार",
      markStop: "स्टॉप दर्ज करें",
      sos: "SOS / मदद",
    },
  },
  bn: {
    label: "বাংলা",
    copy: {
      dir: "ltr",
      greeting: "সুপ্রভাত,",
      studentName: "অনন্যা",
      classLabel: "শ্রেণি VIII-A · রোল 14",
      attendance: "উপস্থিতি",
      fees: "ফি",
      paid: "পরিশোধিত",
      weeklyAttendance: "সাপ্তাহিক উপস্থিতি",
      quickActions: ["হোমওয়ার্ক", "ফলাফল", "নোটিশ", "বাস লাইভ"],
      teacherDesk: "শিক্ষক ডেস্ক",
      students: "শিক্ষার্থী",
      present: "উপস্থিত",
      markRollCall: "হাজিরা নিন",
      nextPeriod: "09:30 AM · বিজ্ঞান · VIII-A",
      resultsTitle: "পরীক্ষার ফলাফল",
      reportThemes: "12টি থিম প্রস্তুত",
      termFees: "টার্ম II ফি",
      receiptReady: "PDF রসিদ প্রস্তুত",
      driverRoute: "রুট 04",
      activeTrip: "চলমান যাত্রা",
      boarded: "18 / 24 উঠেছে",
      markStop: "স্টপ চিহ্নিত",
      sos: "SOS / সাহায্য",
    },
  },
  ar: {
    label: "العربية",
    copy: {
      dir: "rtl",
      greeting: "صباح الخير،",
      studentName: "آنيا",
      classLabel: "الصف VIII-A · رقم 14",
      attendance: "الحضور",
      fees: "الرسوم",
      paid: "مدفوع",
      weeklyAttendance: "الحضور الأسبوعي",
      quickActions: ["الواجبات", "النتائج", "الإشعارات", "الحافلة"],
      teacherDesk: "مكتب المعلم",
      students: "الطلاب",
      present: "حاضر",
      markRollCall: "تسجيل الحضور",
      nextPeriod: "09:30 ص · العلوم · VIII-A",
      resultsTitle: "نتائج الفصل",
      reportThemes: "12 قالب جاهز",
      termFees: "رسوم الفصل II",
      receiptReady: "إيصال PDF جاهز",
      driverRoute: "المسار 04",
      activeTrip: "رحلة نشطة",
      boarded: "18 / 24 صعدوا",
      markStop: "تسجيل محطة",
      sos: "طوارئ",
    },
  },
};

function DonutMini({
  percent,
  stroke = "#673de6",
  track = "#EAE7FE",
  size = 44,
}: {
  percent: number;
  stroke?: string;
  track?: string;
  size?: number;
}) {
  const sw = 4.5;
  const r = (size - sw) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - percent / 100);
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={sw} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth={sw}
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-[9px] font-extrabold tabular-nums">{percent.toFixed(1)}%</span>
    </div>
  );
}

function PhoneFrame({
  children,
  className = "",
  darkScreen = false,
  dir = "ltr",
}: {
  children: React.ReactNode;
  className?: string;
  darkScreen?: boolean;
  dir?: "ltr" | "rtl";
}) {
  return (
    <div
      dir={dir}
      className={`relative rounded-[34px] border-[6px] border-[#1A162D] bg-[#1A162D] shadow-[0_28px_70px_rgba(6,3,22,0.45)] ring-1 ring-white/15 ${className}`}
    >
      {/* Dynamic Island notch */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-2 z-20 h-4 w-[70px] -translate-x-1/2 rounded-full bg-[#090612]"
      />
      <div
        className={`relative h-full w-full overflow-hidden rounded-[28px] pt-7 ${
          darkScreen ? "bg-[#0D1026] text-white" : "bg-[#F8F9FF] text-[#0B1035]"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * 3-phone layered Hero fan echoing the reference visual hierarchy
 * using crisp, real ScholoNix Campus App & Driver App screens (zero fake branding).
 */
export function HeroPhoneFan() {
  return (
    <div className="relative mx-auto h-[460px] w-full max-w-[540px] sm:h-[520px] lg:h-[550px]">
      {/* Left tilted phone: Clean Role Sign-In (User ID & Email ONLY — zero phone number login) */}
      <div className="absolute left-0 top-14 z-10 hidden w-[198px] -rotate-[7deg] opacity-85 transition-transform duration-500 hover:-rotate-[4deg] sm:block lg:left-2 lg:w-[214px]">
        <PhoneFrame darkScreen className="h-[395px] lg:h-[420px]">
          <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#2f1c6a] via-[#1B123F] to-[#0D1026] p-3.5 text-white">
            <div className="pt-2 text-center">
              <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
                <GraduationCap className="h-5 w-5 text-[#C4B5FD]" aria-hidden="true" />
              </div>
              <p className="mt-2 text-xs font-extrabold tracking-tight">ScholoNix Campus</p>
              <p className="text-[9px] text-[#CFC8EC]">Sign in with your school account</p>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5 text-center text-[8.5px] font-bold">
                <div className="rounded-lg bg-white/18 py-1.5 ring-1 ring-white/30">
                  <User className="mx-auto mb-0.5 h-3 w-3 text-[#C4B5FD]" aria-hidden="true" />
                  <span>Parent</span>
                </div>
                <div className="rounded-lg bg-white/8 py-1.5">
                  <GraduationCap className="mx-auto mb-0.5 h-3 w-3 text-[#A5B0C8]" aria-hidden="true" />
                  <span>Teacher</span>
                </div>
                <div className="rounded-lg bg-white/8 py-1.5">
                  <Bus className="mx-auto mb-0.5 h-3 w-3 text-[#A5B0C8]" aria-hidden="true" />
                  <span>Driver</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-lg bg-black/25 p-0.5 text-[8.5px] font-bold">
                <div className="rounded-md bg-[#673de6] py-1 text-center text-white">User ID</div>
                <div className="py-1 text-center text-[#CFC8EC]">Email</div>
              </div>

              <div className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-2 text-[9px] text-[#DDD6FE]">
                SCH-2026-014
              </div>
              <div className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-2 text-[9px] text-[#DDD6FE]">
                ••••••••••
              </div>
              <div className="rounded-lg bg-[#673de6] py-2 text-center text-[10px] font-bold shadow-[0_8px_20px_rgba(103,61,230,0.45)]">
                Continue Securely
              </div>
            </div>

            <p className="pb-1 text-center text-[8px] text-[#A5B0C8]">
              Persistent session · EN · HI · BN · AR
            </p>
          </div>
        </PhoneFrame>
      </div>

      {/* Right tilted phone: Teacher Desk + Driver Trip Strip */}
      <div className="absolute right-0 top-12 z-20 hidden w-[202px] rotate-[7deg] opacity-90 transition-transform duration-500 hover:rotate-[4deg] sm:block lg:right-2 lg:w-[218px]">
        <PhoneFrame darkScreen className="h-[405px] lg:h-[430px]">
          <div className="flex h-full flex-col justify-between p-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#673de6]">
                    <GraduationCap className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-extrabold text-white">Teacher Desk</span>
                </div>
                <Bell className="h-3.5 w-3.5 text-[#A5B0C8]" aria-hidden="true" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-[#29304D] bg-[#151933] p-2">
                  <Users className="h-3 w-3 text-[#A78BFA]" aria-hidden="true" />
                  <p className="mt-1 text-sm font-extrabold tabular-nums">128</p>
                  <p className="text-[8px] text-[#94A3B8]">Students</p>
                </div>
                <div className="rounded-xl border border-[#29304D] bg-[#151933] p-2">
                  <DonutMini percent={94.2} stroke="#38bdf8" track="#252C49" size={32} />
                  <p className="mt-0.5 text-[8px] text-[#94A3B8]">Present</p>
                </div>
              </div>

              <div className="rounded-xl border border-[#29304D] bg-[#151933] p-2.5">
                <div className="flex items-center justify-between text-[8.5px] font-bold">
                  <span className="text-[#CBD5E1]">Class Performance</span>
                  <span className="text-[#4ADE80]">Term II</span>
                </div>
                <svg viewBox="0 0 140 44" className="mt-2 h-11 w-full" aria-hidden="true">
                  <path
                    d="M4 34 C22 24, 34 30, 52 18 C72 8, 92 26, 114 14 C124 9, 132 11, 136 8"
                    fill="none"
                    stroke="#8B5CF6"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle cx="114" cy="14" r="3" fill="#38bdf8" />
                </svg>
              </div>

              <div className="rounded-xl bg-[#673de6] px-2.5 py-2 text-center text-[10px] font-bold shadow-md">
                Take Attendance · VIII-A
              </div>
            </div>

            <div className="rounded-xl border border-[#1B5742] bg-[#0F2C24] p-2">
              <div className="flex items-center justify-between text-[8.5px] font-bold text-[#4ADE80]">
                <span className="inline-flex items-center gap-1">
                  <Bus className="h-3 w-3" aria-hidden="true" />
                  Route 04 Active
                </span>
                <span className="tabular-nums">18 / 24</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div className="h-full w-3/4 rounded-full bg-[#4ADE80]" />
              </div>
            </div>
          </div>
        </PhoneFrame>
      </div>

      {/* Center Foreground Upright Phone: Campus App (Parent / Student Light View) */}
      <div className="relative z-30 mx-auto w-[254px] sm:w-[264px]">
        <PhoneFrame className="h-[460px] sm:h-[505px]">
          <div className="flex h-full flex-col justify-between p-3.5">
            <div className="space-y-3">
              {/* Top Profile Strip */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#673de6] to-[#3B82F6] text-[10px] font-extrabold text-white">
                    AA
                  </span>
                  <div className="leading-tight">
                    <p className="text-[11px] font-extrabold text-[#0B1035]">Good morning, Aanya</p>
                    <p className="text-[9px] text-[#64748B]">Class VIII-A · Roll 14</p>
                  </div>
                </div>
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E5E7F2] bg-white">
                  <Bell className="h-3.5 w-3.5 text-[#673de6]" aria-hidden="true" />
                </span>
              </div>

              {/* Bento KPIs: Attendance Donut + Fees Status */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col items-center rounded-2xl border border-[#E5E7F2] bg-white p-2.5 shadow-xs">
                  <DonutMini percent={96.4} stroke="#673de6" track="#EAE7FE" size={48} />
                  <p className="mt-1.5 text-[9.5px] font-bold text-[#2f1c6a]">Attendance</p>
                </div>
                <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7F2] bg-white p-2.5 shadow-xs">
                  <div>
                    <p className="text-[9px] font-semibold text-[#64748B]">Term II Fees</p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#15803D]">Paid</p>
                  </div>
                  <div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCFCE7]">
                      <div className="h-full w-full rounded-full bg-[#16A34A]" />
                    </div>
                    <p className="mt-1 text-[8px] font-semibold text-[#64748B]">PDF receipt saved</p>
                  </div>
                </div>
              </div>

              {/* Weekly Attendance Bar Chart */}
              <div className="rounded-2xl border border-[#E5E7F2] bg-white p-3 shadow-xs">
                <div className="flex items-center justify-between text-[9.5px] font-bold">
                  <span className="text-[#0B1035]">Weekly Attendance</span>
                  <span className="text-[#673de6]">Mon – Sat</span>
                </div>
                <div className="mt-2.5 flex h-14 items-end justify-between gap-2">
                  {[
                    { d: "M", h: "90%" },
                    { d: "T", h: "100%" },
                    { d: "W", h: "94%" },
                    { d: "T", h: "82%" },
                    { d: "F", h: "100%" },
                    { d: "S", h: "96%" },
                  ].map((bar, idx) => (
                    <div key={`${bar.d}-${idx}`} className="flex flex-1 flex-col items-center gap-1">
                      <div className="relative h-10 w-full overflow-hidden rounded-t-md bg-[#EFEAFE]">
                        <div
                          className="absolute inset-x-0 bottom-0 rounded-t-md bg-gradient-to-t from-[#673de6] to-[#38bdf8]"
                          style={{ height: bar.h }}
                        />
                      </div>
                      <span className="text-[8px] font-bold text-[#64748B]">{bar.d}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Actions 2x2 */}
              <div className="grid grid-cols-4 gap-1.5 text-center text-[8px] font-bold text-[#2f1c6a]">
                {[
                  { label: "Homework", icon: BookOpen, bg: "bg-[#EFEAFE] text-[#673de6]" },
                  { label: "Results", icon: FileText, bg: "bg-[#E0F2FE] text-[#0284C7]" },
                  { label: "Notices", icon: Bell, bg: "bg-[#FEF3C7] text-[#D97706]" },
                  { label: "Bus Live", icon: Bus, bg: "bg-[#DCFCE7] text-[#15803D]" },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.label} className="rounded-xl border border-[#E5E7F2] bg-white px-1 py-2">
                      <span className={`mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-lg ${item.bg}`}>
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="block truncate">{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Mini Bottom Nav */}
            <div className="flex items-center justify-around rounded-2xl border border-[#E5E7F2] bg-white py-2 text-[#64748B]">
              <Home className="h-4 w-4 text-[#673de6]" aria-hidden="true" />
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              <User className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
        </PhoneFrame>
      </div>
    </div>
  );
}

/**
 * Interactive upright showcase phone supporting 4 real ScholoNix workflows
 * AND 4 real languages (EN · हिन्दी · বাংলা · العربية with true RTL layout!).
 */
export function AppShowcasePhone({
  tab,
  locale,
}: {
  tab: AppShowcaseTabId;
  locale: AppPreviewLocale;
}) {
  const { copy } = PREVIEW_LOCALES[locale];

  return (
    <PhoneFrame
      darkScreen={tab === "teacher" || tab === "driver"}
      dir={copy.dir}
      className="mx-auto h-[500px] w-[264px] sm:h-[520px] sm:w-[276px]"
    >
      {tab === "family" && (
        <div className="flex h-full flex-col justify-between p-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#673de6] to-[#3B82F6] text-[11px] font-extrabold text-white">
                  AA
                </span>
                <div>
                  <p className="text-[11px] font-extrabold text-[#0B1035]">
                    {copy.greeting} {copy.studentName}
                  </p>
                  <p className="text-[9.5px] text-[#64748B]">{copy.classLabel}</p>
                </div>
              </div>
              <Bell className="h-4 w-4 text-[#673de6]" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col items-center rounded-2xl border border-[#E5E7F2] bg-white p-3">
                <DonutMini percent={96.4} stroke="#673de6" track="#EAE7FE" size={50} />
                <p className="mt-1.5 text-[10px] font-bold text-[#2f1c6a]">{copy.attendance}</p>
              </div>
              <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7F2] bg-white p-3">
                <div>
                  <p className="text-[9.5px] font-semibold text-[#64748B]">{copy.fees}</p>
                  <p className="mt-0.5 text-lg font-extrabold text-[#15803D]">{copy.paid}</p>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#16A34A]" />
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5E7F2] bg-white p-3">
              <p className="text-[10px] font-bold text-[#0B1035]">{copy.weeklyAttendance}</p>
              <div className="mt-2.5 flex h-16 items-end justify-between gap-2">
                {["88%", "100%", "95%", "84%", "100%", "96%"].map((h, i) => (
                  <div key={i} className="relative h-full flex-1 overflow-hidden rounded-t-md bg-[#EFEAFE]">
                    <div
                      className="absolute inset-x-0 bottom-0 rounded-t-md bg-gradient-to-t from-[#673de6] to-[#38bdf8]"
                      style={{ height: h }}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {copy.quickActions.map((label, idx) => {
                const Icon = [BookOpen, FileText, Bell, Bus][idx] ?? BookOpen;
                return (
                  <div
                    key={label}
                    className="flex items-center gap-2 rounded-xl border border-[#E5E7F2] bg-white px-2.5 py-2 text-[10px] font-bold text-[#2f1c6a]"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#673de6]" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-around rounded-2xl border border-[#E5E7F2] bg-white py-2 text-[#64748B]">
            <Home className="h-4 w-4 text-[#673de6]" aria-hidden="true" />
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            <User className="h-4 w-4" aria-hidden="true" />
          </div>
        </div>
      )}

      {tab === "teacher" && (
        <div className="flex h-full flex-col justify-between p-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#673de6]">
                  <GraduationCap className="h-4 w-4 text-white" aria-hidden="true" />
                </span>
                <span className="text-xs font-extrabold text-white">{copy.teacherDesk}</span>
              </div>
              <PhoneCall className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-[#29304D] bg-[#151933] p-3">
                <Users className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
                <p className="mt-1.5 text-2xl font-extrabold tabular-nums">128</p>
                <p className="text-[9.5px] text-[#94A3B8]">{copy.students}</p>
              </div>
              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#29304D] bg-[#151933] p-3">
                <DonutMini percent={94.2} stroke="#38bdf8" track="#252C49" size={48} />
                <p className="mt-1 text-[9.5px] text-[#94A3B8]">{copy.present}</p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#29304D] bg-[#151933] p-3">
              <p className="text-[10px] font-semibold text-[#4ADE80]">● {copy.nextPeriod}</p>
              <div className="mt-2.5 rounded-xl bg-[#673de6] py-2.5 text-center text-[11px] font-bold shadow-[0_8px_20px_rgba(103,61,230,0.45)]">
                {copy.markRollCall}
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-[#29304D] bg-[#151933] p-3 text-[10px] font-semibold text-[#CBD5E1]">
              <div className="flex items-center justify-between">
                <span>Marks Entry · Unit Test</span>
                <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" />
              </div>
              <div className="flex items-center justify-between">
                <span>Question Bank Sets</span>
                <span className="text-[#C4B5FD]">24 sets</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Bluetooth Group Call</span>
                <span className="text-[#38bdf8]">Ready</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-around rounded-2xl border border-[#29304D] bg-[#151933] py-2 text-[#94A3B8]">
            <Home className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            <User className="h-4 w-4" aria-hidden="true" />
          </div>
        </div>
      )}

      {tab === "results" && (
        <div className="flex h-full flex-col justify-between p-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-[#2f1c6a]">{copy.resultsTitle}</span>
              <span className="rounded-full bg-[#EFEAFE] px-2.5 py-0.5 text-[9px] font-bold text-[#673de6]">
                {copy.reportThemes}
              </span>
            </div>

            <div className="space-y-2 rounded-2xl border border-[#E5E7F2] bg-white p-3">
              {[
                { subject: "Mathematics", score: "92 / 100", pct: "92%", color: "bg-[#673de6]" },
                { subject: "Science", score: "88 / 100", pct: "88%", color: "bg-[#38bdf8]" },
                { subject: "English", score: "94 / 100", pct: "94%", color: "bg-[#16A34A]" },
                { subject: "History", score: "84 / 100", pct: "84%", color: "bg-[#F59E0B]" },
              ].map((row) => (
                <div key={row.subject} className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className="text-[#0B1035]">{row.subject}</span>
                    <span className="tabular-nums text-[#64748B]">{row.score}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEF0F7]">
                    <div className={`h-full rounded-full ${row.color}`} style={{ width: row.pct }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-[#BBF7D0] bg-[#ECFDF3] p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold text-[#15803D]">{copy.termFees}</p>
                  <p className="text-lg font-extrabold tabular-nums text-[#0B1035]">₹8,500</p>
                </div>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#16A34A] text-white">
                  <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                </span>
              </div>
              <p className="mt-1 text-[9.5px] font-semibold text-[#15803D]">{copy.receiptReady}</p>
            </div>

            <div className="rounded-xl bg-[#673de6] py-2.5 text-center text-[10.5px] font-bold text-white shadow-sm">
              Download Branded Report Card
            </div>
          </div>

          <div className="flex items-center justify-around rounded-2xl border border-[#E5E7F2] bg-white py-2 text-[#64748B]">
            <Home className="h-4 w-4" aria-hidden="true" />
            <FileText className="h-4 w-4 text-[#673de6]" aria-hidden="true" />
            <Wallet className="h-4 w-4" aria-hidden="true" />
            <User className="h-4 w-4" aria-hidden="true" />
          </div>
        </div>
      )}

      {tab === "driver" && (
        <div className="flex h-full flex-col justify-between p-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-extrabold text-white">{copy.driverRoute}</p>
                <p className="text-[9.5px] font-semibold text-[#4ADE80]">● {copy.activeTrip}</p>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#673de6]">
                <Bus className="h-4 w-4 text-white" aria-hidden="true" />
              </span>
            </div>

            {/* Simulated Clean Route Map Card */}
            <div className="relative h-36 overflow-hidden rounded-2xl border border-[#29304D] bg-[#141A36]">
              <svg viewBox="0 0 240 140" className="h-full w-full" aria-hidden="true">
                <defs>
                  <linearGradient id="snxRouteLine" x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0%" stopColor="#673de6" />
                    <stop offset="100%" stopColor="#38bdf8" />
                  </linearGradient>
                </defs>
                <path
                  d="M24 118 L76 82 L120 96 L168 46 L210 26"
                  fill="none"
                  stroke="url(#snxRouteLine)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="24" cy="118" r="5" fill="#4ADE80" />
                <circle cx="120" cy="96" r="5" fill="#A78BFA" />
                <circle cx="168" cy="46" r="6" fill="#38bdf8" />
                <circle cx="210" cy="26" r="5" fill="#FBBF24" />
              </svg>
              <span className="absolute bottom-2 left-2 rounded-full bg-[#090612]/80 px-2.5 py-0.5 text-[9px] font-bold text-[#CBD5E1]">
                Lake View Gate · 4 min
              </span>
            </div>

            <div className="rounded-2xl border border-[#29304D] bg-[#151933] p-3">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="text-[#CBD5E1]">Checkpoint Progress</span>
                <span className="tabular-nums text-[#4ADE80]">{copy.boarded}</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-[#673de6] to-[#4ADE80]" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#16A34A] py-2.5 text-center text-[10.5px] font-bold text-white">
                {copy.markStop}
              </div>
              <div className="flex items-center justify-center gap-1 rounded-xl border border-[#FB7185]/40 bg-[#331624] py-2.5 text-[10.5px] font-bold text-[#FB7185]">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.sos}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-around rounded-2xl border border-[#29304D] bg-[#151933] py-2 text-[#94A3B8]">
            <Bus className="h-4 w-4 text-[#38bdf8]" aria-hidden="true" />
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            <User className="h-4 w-4" aria-hidden="true" />
          </div>
        </div>
      )}
    </PhoneFrame>
  );
}
