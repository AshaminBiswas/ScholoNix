export type StudentIdCardTemplateId =
  | "classic-royal"
  | "modern-aurora"
  | "minimal-clean"
  | "emerald-campus"
  | "navy-crest";

export const DEFAULT_ID_CARD_TEMPLATE_ID: StudentIdCardTemplateId = "classic-royal";

export interface StudentIdCardTemplate {
  id: StudentIdCardTemplateId;
  name: string;
  tagline: string;
  badge?: string;
  layout: "band" | "stripe" | "framed";
  preview: {
    cardClass: string;
    headerClass: string;
    headerTextClass: string;
    yearBadgeClass: string;
    avatarClass: string;
    accentTextClass: string;
    dividerClass: string;
    swatchPrimary: string;
    swatchSecondary: string;
  };
  pdf: {
    headerBg: [number, number, number];
    headerText: [number, number, number];
    headerSubtext: [number, number, number];
    cardBg: [number, number, number];
    border: [number, number, number];
    primary: [number, number, number];
    avatarBg: [number, number, number];
    avatarBorder: [number, number, number];
    accentBar?: [number, number, number];
  };
}

export const STUDENT_ID_CARD_TEMPLATES: readonly StudentIdCardTemplate[] = [
  {
    id: "classic-royal",
    name: "Classic Royal",
    tagline: "Traditional violet header with structured student details",
    badge: "Default",
    layout: "band",
    preview: {
      cardClass:
        "border-[#E4D8FD] bg-gradient-to-br from-[#F7F3FF] via-white to-[#EDF6FF] dark:border-[#342B63] dark:from-[#1B1740] dark:via-[#0F172A] dark:to-[#112038]",
      headerClass:
        "border-b border-[#E5DDFD] pb-2 dark:border-[#2E2759]",
      headerTextClass: "text-[#7A38E5] dark:text-[#D8C8FE]",
      yearBadgeClass:
        "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]",
      avatarClass: "bg-gradient-to-br from-[#1FA2FF] to-[#4666E5] text-white",
      accentTextClass: "text-[#7A38E5] dark:text-[#C4B5FD]",
      dividerClass: "border-[#E5DDFD] dark:border-[#2E2759]",
      swatchPrimary: "#7A38E5",
      swatchSecondary: "#1FA2FF",
    },
    pdf: {
      headerBg: [0.35, 0.16, 0.85],
      headerText: [1, 1, 1],
      headerSubtext: [0.88, 0.85, 1],
      cardBg: [0.98, 0.985, 1],
      border: [0.35, 0.16, 0.85],
      primary: [0.35, 0.16, 0.85],
      avatarBg: [0.92, 0.89, 1],
      avatarBorder: [0.62, 0.5, 0.98],
    },
  },
  {
    id: "modern-aurora",
    name: "Modern Aurora",
    tagline: "Vibrant indigo-to-cyan banner with bold modern typography",
    badge: "Popular",
    layout: "band",
    preview: {
      cardClass:
        "border-[#BAE6FD] bg-white dark:border-[#1E3A5F] dark:bg-[#0F172A]",
      headerClass:
        "-mx-4 -mt-4 mb-2 rounded-t-2xl bg-gradient-to-r from-[#4666E5] via-[#7A38E5] to-[#06B6D4] px-4 py-2.5",
      headerTextClass: "text-white",
      yearBadgeClass: "bg-white/20 text-white",
      avatarClass: "bg-gradient-to-br from-[#7A38E5] to-[#06B6D4] text-white",
      accentTextClass: "text-[#0284C7] dark:text-[#38BDF8]",
      dividerClass: "border-[#E0F2FE] dark:border-[#1E3A5F]",
      swatchPrimary: "#4666E5",
      swatchSecondary: "#06B6D4",
    },
    pdf: {
      headerBg: [0.18, 0.42, 0.89],
      headerText: [1, 1, 1],
      headerSubtext: [0.82, 0.94, 1],
      cardBg: [0.97, 0.99, 1],
      border: [0.09, 0.57, 0.82],
      primary: [0.18, 0.42, 0.89],
      avatarBg: [0.88, 0.96, 1],
      avatarBorder: [0.09, 0.57, 0.82],
      accentBar: [0.02, 0.71, 0.83],
    },
  },
  {
    id: "minimal-clean",
    name: "Minimal Clean",
    tagline: "Crisp monochrome card with subtle slate accent stripe",
    badge: "Minimal",
    layout: "stripe",
    preview: {
      cardClass:
        "border-[#CBD5E1] bg-white border-t-4 border-t-[#0F172A] dark:border-[#334155] dark:border-t-[#38BDF8] dark:bg-[#0B1222]",
      headerClass:
        "border-b border-[#E2E8F0] pb-2 dark:border-[#1E293B]",
      headerTextClass: "text-[#0F172A] dark:text-[#F8FAFC]",
      yearBadgeClass:
        "bg-[#F1F5F9] text-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]",
      avatarClass: "bg-[#0F172A] text-white dark:bg-[#38BDF8] dark:text-[#0F172A]",
      accentTextClass: "text-[#334155] dark:text-[#38BDF8]",
      dividerClass: "border-[#E2E8F0] dark:border-[#1E293B]",
      swatchPrimary: "#0F172A",
      swatchSecondary: "#64748B",
    },
    pdf: {
      headerBg: [0.95, 0.96, 0.98],
      headerText: [0.06, 0.09, 0.16],
      headerSubtext: [0.39, 0.45, 0.55],
      cardBg: [1, 1, 1],
      border: [0.78, 0.82, 0.88],
      primary: [0.06, 0.09, 0.16],
      avatarBg: [0.94, 0.96, 0.98],
      avatarBorder: [0.39, 0.45, 0.55],
      accentBar: [0.06, 0.09, 0.16],
    },
  },
  {
    id: "emerald-campus",
    name: "Emerald Campus",
    tagline: "Fresh emerald & teal palette suited for house-based schools",
    layout: "band",
    preview: {
      cardClass:
        "border-[#A7F3D0] bg-gradient-to-br from-[#ECFDF5] via-white to-[#F0FDFA] dark:border-[#115E59] dark:from-[#0B2926] dark:via-[#0F172A] dark:to-[#0D2329]",
      headerClass:
        "-mx-4 -mt-4 mb-2 rounded-t-2xl bg-gradient-to-r from-[#059669] to-[#0D9488] px-4 py-2.5",
      headerTextClass: "text-white",
      yearBadgeClass: "bg-white/20 text-white",
      avatarClass: "bg-gradient-to-br from-[#059669] to-[#14B8A6] text-white",
      accentTextClass: "text-[#059669] dark:text-[#34D399]",
      dividerClass: "border-[#D1FAE5] dark:border-[#115E59]",
      swatchPrimary: "#059669",
      swatchSecondary: "#14B8A6",
    },
    pdf: {
      headerBg: [0.02, 0.59, 0.41],
      headerText: [1, 1, 1],
      headerSubtext: [0.82, 0.98, 0.9],
      cardBg: [0.96, 0.99, 0.98],
      border: [0.05, 0.58, 0.53],
      primary: [0.02, 0.59, 0.41],
      avatarBg: [0.86, 0.97, 0.93],
      avatarBorder: [0.05, 0.58, 0.53],
    },
  },
  {
    id: "navy-crest",
    name: "Navy Crest",
    tagline: "Formal navy & amber crest design for official campus IDs",
    badge: "Formal",
    layout: "framed",
    preview: {
      cardClass:
        "border-[#CBD5E1] bg-gradient-to-b from-white to-[#F8FAFC] dark:border-[#2C3E66] dark:from-[#0F172A] dark:to-[#111C35]",
      headerClass:
        "-mx-4 -mt-4 mb-2 rounded-t-2xl border-b-2 border-[#F59E0B] bg-[#1E293B] px-4 py-2.5 dark:bg-[#172554]",
      headerTextClass: "text-white",
      yearBadgeClass: "bg-[#F59E0B]/20 text-[#FDE68A]",
      avatarClass: "bg-[#1E293B] text-[#FBBF24] ring-2 ring-[#F59E0B]/50 dark:bg-[#172554]",
      accentTextClass: "text-[#1E3A8A] dark:text-[#FBBF24]",
      dividerClass: "border-[#E2E8F0] dark:border-[#2C3E66]",
      swatchPrimary: "#1E293B",
      swatchSecondary: "#F59E0B",
    },
    pdf: {
      headerBg: [0.12, 0.16, 0.28],
      headerText: [1, 1, 1],
      headerSubtext: [0.99, 0.9, 0.54],
      cardBg: [0.98, 0.985, 0.995],
      border: [0.12, 0.16, 0.28],
      primary: [0.12, 0.16, 0.28],
      avatarBg: [0.94, 0.95, 0.98],
      avatarBorder: [0.96, 0.62, 0.04],
      accentBar: [0.96, 0.62, 0.04],
    },
  },
];

export function resolveStudentIdCardTemplate(
  templateId?: string | null,
): StudentIdCardTemplate {
  const found = STUDENT_ID_CARD_TEMPLATES.find((t) => t.id === templateId);
  return found ?? STUDENT_ID_CARD_TEMPLATES[0]!;
}
