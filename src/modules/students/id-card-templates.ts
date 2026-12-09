export type StudentIdCardTemplateId = string;

export type StudentIdCardFontId = "sans" | "serif" | "mono";

export type StudentIdCardExportFormat = "pdf-cr80" | "pdf-a4" | "png-300dpi";

export interface StudentIdCardFontOption {
  id: StudentIdCardFontId;
  label: string;
  cssClass: string;
  canvasFont: string;
}

export const STUDENT_ID_CARD_FONTS: readonly StudentIdCardFontOption[] = [
  { id: "sans", label: "Modern Sans", cssClass: "font-sans", canvasFont: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  { id: "serif", label: "Classic Serif", cssClass: "font-serif", canvasFont: "Georgia, 'Times New Roman', serif" },
  { id: "mono", label: "Crisp Mono", cssClass: "font-mono", canvasFont: "'Consolas', 'Courier New', monospace" },
];

export const CR80_PORTRAIT_SPEC = {
  widthMm: 54,
  heightMm: 86,
  dpi: 300,
  bleedMm: 3,
  widthPx: Math.round((54 / 25.4) * 300), // 638 px
  heightPx: Math.round((86 / 25.4) * 300), // 1016 px
  bleedPx: Math.round((3 / 25.4) * 300), // 35 px
  widthPt: (54 / 25.4) * 72, // 153.07 pt
  heightPt: (86 / 25.4) * 72, // 243.78 pt
  bleedPt: (3 / 25.4) * 72, // 8.50 pt
} as const;

export interface StudentIdCardCustomization {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fontId: StudentIdCardFontId;
  showLanyardSlot: boolean;
  includeBleedMarks: boolean;
}

export interface StudentIdCardTemplate {
  id: string;
  name: string;
  tagline: string;
}

export const STUDENT_ID_CARD_TEMPLATES: readonly StudentIdCardTemplate[] = [];

export const DEFAULT_CUSTOM_ID_CARD_COLORS = {
  primaryColor: "#0B2347",
  secondaryColor: "#E5A922",
  accentColor: "#0284C7",
} as const;

export function buildDefaultIdCardCustomization(): StudentIdCardCustomization {
  return {
    ...DEFAULT_CUSTOM_ID_CARD_COLORS,
    fontId: "sans",
    showLanyardSlot: true,
    includeBleedMarks: false,
  };
}

export function resolveIdCardFontCssClass(fontId?: string | null): string {
  return STUDENT_ID_CARD_FONTS.find((f) => f.id === fontId)?.cssClass ?? "font-sans";
}

export function resolveIdCardCanvasFont(fontId?: string | null): string {
  return (
    STUDENT_ID_CARD_FONTS.find((f) => f.id === fontId)?.canvasFont ??
    STUDENT_ID_CARD_FONTS[0]!.canvasFont
  );
}

export function hexToPdfRgb(
  hex: string | undefined | null,
  fallback: [number, number, number],
): [number, number, number] {
  if (!hex) return fallback;
  const clean = hex.trim();
  if (!/^#[0-9A-Fa-f]{6}$/.test(clean)) return fallback;
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;
  return [r, g, b];
}
