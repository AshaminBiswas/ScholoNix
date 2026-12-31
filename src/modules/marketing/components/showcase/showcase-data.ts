export interface ShowcaseKpiMetric {
  id: string;
  label: string;
  value: string;
  subLabel: string;
  subValue: string;
}

export const SHOWCASE_FLOATING_CARD = {
  label: "Total Students",
  totalStudents: 1740,
  subLabel: "New Admissions",
  newAdmissions: 34,
} as const;

export const SHOWCASE_MUTED_KPIS: ShowcaseKpiMetric[] = [
  {
    id: "teachers",
    label: "Total Teachers",
    value: "38",
    subLabel: "Newly Joined",
    subValue: "2",
  },
  {
    id: "fees",
    label: "Fee Collection",
    value: "₹1,36,300",
    subLabel: "This month",
    subValue: "₹12,367",
  },
  {
    id: "revenue",
    label: "Total Revenue",
    value: "₹59,882",
    subLabel: "Net balance",
    subValue: "₹7,399",
  },
];

export const SHOWCASE_INCOME_CHART = {
  calloutLabel: "Income",
  calloutAmount: "₹25,000",
  calloutPeriod: "April 2026",
  primaryPath:
    "M8 82 C26 70, 32 42, 54 50 C76 58, 86 90, 108 72 C126 56, 134 26, 158 34 C180 42, 198 54, 224 44 C248 34, 266 20, 294 12",
  secondaryPath:
    "M8 94 C34 84, 58 88, 88 76 C122 62, 146 68, 176 74 C210 80, 238 56, 294 42",
  dotX: 158,
  dotY: 34,
} as const;

export const SHOWCASE_ATTENDANCE_RING = {
  percent: 72,
  label: "Attendance",
} as const;

export const SHOWCASE_FEE_BAR = {
  percent: 75,
  label: "Fee Collection",
} as const;

export const SHOWCASE_COMPACT_RINGS = [
  { id: "pass", percent: 67, label: "Exam Ready" },
  { id: "paid", percent: 56, label: "Collected" },
] as const;

export const SHOWCASE_FEATURE_BADGES = [
  {
    id: "ux",
    label: "Intuitive & User-Friendly Design",
    tiltClass: "sm:-rotate-[1.5deg]",
  },
  {
    id: "custom",
    label: "Fully Customizable Software",
    tiltClass: "sm:rotate-[1.5deg]",
  },
] as const;

export const SHOWCASE_ANIMATION_TIMING = {
  counterDurationMs: 1100,
  viewportThreshold: 0.15,
} as const;
