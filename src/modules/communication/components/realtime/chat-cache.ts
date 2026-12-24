import type { CommsMessageDTO } from "@scholonix/comms-contracts";

export type WebChatRoomThemeId =
  | "classic-light"
  | "purple-dream"
  | "ocean-blue"
  | "nature-green"
  | "dark-mode";

export interface WebChatRoomTheme {
  id: WebChatRoomThemeId;
  label: string;
  description: string;
  swatch: string;
  headerBg: string;
  headerText: string;
  canvasBg: string;
  incomingBg: string;
  incomingText: string;
  outgoingBg: string;
  secondaryText: string;
  inputBg: string;
  datePillBg: string;
  datePillText: string;
  isDark: boolean;
  /** Tailwind compatibility tokens used by existing workspace classes. */
  headerGradient: string;
  sentBubbleStyle: string;
  accentTextLight: string;
  accentTextDark: string;
  canvasLight: string;
  canvasDark: string;
  replyBorder: string;
  typingDot: string;
  sendBtnStyle: string;
  unreadBg: string;
  artColorLight: string;
  artColorDark: string;
}

/**
 * The 5 canonical ScholoNix Chatroom Themes matching the Teacher & Student apps
 * and the ScholoNix Chatroom Themes design reference.
 */
export const WEB_CHAT_THEMES: readonly WebChatRoomTheme[] = [
  {
    id: "classic-light",
    label: "Classic Light",
    description: "Clean, minimal and everyday friendly.",
    swatch: "#6335E8",
    headerBg: "#FFFFFF",
    headerText: "#171717",
    canvasBg: "#FFFFFF",
    incomingBg: "#F0F0F5",
    incomingText: "#171717",
    outgoingBg: "#6335E8",
    secondaryText: "#777777",
    inputBg: "#F2F2F7",
    datePillBg: "#EFEFF5",
    datePillText: "#555562",
    isDark: false,
    headerGradient: "from-[#6335E8] via-[#5B21B6] to-[#6335E8]",
    sentBubbleStyle: "from-[#6335E8] to-[#5B21B6]",
    accentTextLight: "text-[#6335E8]",
    accentTextDark: "dark:text-[#C4B5FD]",
    canvasLight: "bg-[#FFFFFF]",
    canvasDark: "dark:bg-[#101124]",
    replyBorder: "border-[#6335E8]",
    typingDot: "bg-[#6335E8]",
    sendBtnStyle: "from-[#6335E8] to-[#5B21B6]",
    unreadBg: "bg-[#6335E8]",
    artColorLight: "#6335E8",
    artColorDark: "#A78BFA",
  },
  {
    id: "purple-dream",
    label: "Purple Dream",
    description: "Soft, modern and refreshing.",
    swatch: "#6633CC",
    headerBg: "#F8EDFF",
    headerText: "#211333",
    canvasBg: "#F3E6FF",
    incomingBg: "#FFFFFF",
    incomingText: "#211333",
    outgoingBg: "#6633CC",
    secondaryText: "#796A8C",
    inputBg: "#FFFFFF",
    datePillBg: "rgba(255,255,255,0.82)",
    datePillText: "#4B3566",
    isDark: false,
    headerGradient: "from-[#6633CC] via-[#7E3AF2] to-[#9333EA]",
    sentBubbleStyle: "from-[#6633CC] to-[#7E3AF2]",
    accentTextLight: "text-[#6633CC]",
    accentTextDark: "dark:text-[#D8B4FE]",
    canvasLight: "bg-[#F3E6FF]",
    canvasDark: "dark:bg-[#1C102E]",
    replyBorder: "border-[#6633CC]",
    typingDot: "bg-[#6633CC]",
    sendBtnStyle: "from-[#6633CC] to-[#7E3AF2]",
    unreadBg: "bg-[#6633CC]",
    artColorLight: "#C084FC",
    artColorDark: "#C084FC",
  },
  {
    id: "ocean-blue",
    label: "Ocean Blue",
    description: "Calm, clean and professional.",
    swatch: "#0756C9",
    headerBg: "#EAF7FF",
    headerText: "#10243A",
    canvasBg: "#DDF2FF",
    incomingBg: "#FFFFFF",
    incomingText: "#10243A",
    outgoingBg: "#0756C9",
    secondaryText: "#647B91",
    inputBg: "#FFFFFF",
    datePillBg: "rgba(255,255,255,0.84)",
    datePillText: "#25496B",
    isDark: false,
    headerGradient: "from-[#0756C9] via-[#0284C7] to-[#0EA5E9]",
    sentBubbleStyle: "from-[#0756C9] to-[#0284C7]",
    accentTextLight: "text-[#0756C9]",
    accentTextDark: "dark:text-[#38BDF8]",
    canvasLight: "bg-[#DDF2FF]",
    canvasDark: "dark:bg-[#081A2E]",
    replyBorder: "border-[#0756C9]",
    typingDot: "bg-[#0756C9]",
    sendBtnStyle: "from-[#0756C9] to-[#0284C7]",
    unreadBg: "bg-[#0756C9]",
    artColorLight: "#38BDF8",
    artColorDark: "#38BDF8",
  },
  {
    id: "nature-green",
    label: "Nature Green",
    description: "Fresh, soothing and eye-friendly.",
    swatch: "#07834D",
    headerBg: "#F0FAF1",
    headerText: "#153527",
    canvasBg: "#E6F5E9",
    incomingBg: "#FFFFFF",
    incomingText: "#153527",
    outgoingBg: "#07834D",
    secondaryText: "#718477",
    inputBg: "#FFFFFF",
    datePillBg: "rgba(255,255,255,0.84)",
    datePillText: "#24543D",
    isDark: false,
    headerGradient: "from-[#07834D] via-[#059669] to-[#10B981]",
    sentBubbleStyle: "from-[#07834D] to-[#059669]",
    accentTextLight: "text-[#07834D]",
    accentTextDark: "dark:text-[#34D399]",
    canvasLight: "bg-[#E6F5E9]",
    canvasDark: "dark:bg-[#091F16]",
    replyBorder: "border-[#07834D]",
    typingDot: "bg-[#07834D]",
    sendBtnStyle: "from-[#07834D] to-[#059669]",
    unreadBg: "bg-[#07834D]",
    artColorLight: "#4EAF65",
    artColorDark: "#34D399",
  },
  {
    id: "dark-mode",
    label: "Dark Mode",
    description: "Stylish, sleek and comfortable at night.",
    swatch: "#7040E8",
    headerBg: "#17182D",
    headerText: "#FFFFFF",
    canvasBg: "#101124",
    incomingBg: "#292A40",
    incomingText: "#FFFFFF",
    outgoingBg: "#7040E8",
    secondaryText: "#A5A6BA",
    inputBg: "#292A40",
    datePillBg: "#222338",
    datePillText: "#C7C8DC",
    isDark: true,
    headerGradient: "from-[#17182D] via-[#251E54] to-[#17182D]",
    sentBubbleStyle: "from-[#7040E8] to-[#5B21B6]",
    accentTextLight: "text-[#7040E8]",
    accentTextDark: "dark:text-[#C4B5FD]",
    canvasLight: "bg-[#101124]",
    canvasDark: "dark:bg-[#101124]",
    replyBorder: "border-[#7040E8]",
    typingDot: "bg-[#A78BFA]",
    sendBtnStyle: "from-[#7040E8] to-[#5B21B6]",
    unreadBg: "bg-[#7040E8]",
    artColorLight: "#2B2660",
    artColorDark: "#3B2B85",
  },
];

function getThemeFullArtSvg(themeId: WebChatRoomThemeId): string {
  switch (themeId) {
    case "purple-dream":
      return `<defs><linearGradient id='pd' x1='0' y1='0' x2='0.6' y2='1'><stop offset='0%' stop-color='%23FBF4FF'/><stop offset='50%' stop-color='%23F2E2FF'/><stop offset='100%' stop-color='%23DFBAFA'/></linearGradient><pattern id='pdd' patternUnits='userSpaceOnUse' width='28' height='28'><circle cx='14' cy='14' r='0.9' fill='%236633CC' opacity='0.09'/></pattern></defs><rect width='360' height='760' fill='url(%23pd)'/><rect width='360' height='760' fill='url(%23pdd)'/><g fill='%23FFFFFF' opacity='0.44'><path d='M-12 162 C18 134 68 136 92 162 C118 158 140 176 132 194 H-12 Z'/><path d='M214 252 C238 228 286 226 308 250 C334 246 364 260 368 280 H206 Z'/></g><g stroke='%237E3AF2' stroke-width='1' fill='none' opacity='0.18'><circle cx='278' cy='126' r='54' stroke-dasharray='3 5'/><circle cx='278' cy='126' r='30'/><path d='M88 310 L118 286 L148 310 L118 334 Z'/><line x1='118' y1='286' x2='118' y2='334'/><path d='M38 648 V606 A30 30 0 0 1 98 606 V648'/><path d='M124 648 V592 A52 52 0 0 1 228 592 V648'/><path d='M254 648 V608 A26 26 0 0 1 306 608 V648'/></g><path d='M-20 578 C95 528 190 676 375 562 L375 780 L-20 780 Z' fill='%23C084FC' opacity='0.28'/><path d='M-20 654 C120 606 220 726 380 622 L380 780 L-20 780 Z' fill='%23A855F7' opacity='0.22'/>`;
    case "ocean-blue":
      return `<defs><linearGradient id='ob' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='%23F0F9FF'/><stop offset='50%' stop-color='%23D8F0FF'/><stop offset='100%' stop-color='%23A9DCFF'/></linearGradient><pattern id='obd' patternUnits='userSpaceOnUse' width='28' height='28'><circle cx='14' cy='14' r='0.9' fill='%230756C9' opacity='0.08'/></pattern></defs><rect width='360' height='760' fill='url(%23ob)'/><rect width='360' height='760' fill='url(%23obd)'/><g fill='%23FFFFFF' opacity='0.58'><path d='M24 146 C44 122 86 122 108 144 C132 140 156 156 150 174 H14 Z'/><path d='M206 196 C230 170 278 170 302 194 C328 190 356 206 348 224 H196 Z'/></g><g stroke='%230756C9' stroke-width='0.95' fill='none' opacity='0.14'><circle cx='284' cy='312' r='46' stroke-dasharray='4 6'/><circle cx='284' cy='312' r='24'/><line x1='284' y1='258' x2='284' y2='366'/><line x1='230' y1='312' x2='338' y2='312'/><path d='M-10 562 Q90 486 180 562 T370 562'/><line x1='90' y1='486' x2='90' y2='582'/><line x1='270' y1='486' x2='270' y2='582'/></g><path d='M-10 582 C85 524 185 650 375 568 L375 775 L-10 775 Z' fill='%238FD3FC' opacity='0.44'/><path d='M-10 632 C110 688 220 572 375 642 L375 775 L-10 775 Z' fill='%2338BDF8' opacity='0.38'/><path d='M-10 694 C95 654 245 734 375 680 L375 775 L-10 775 Z' fill='%230EA5E9' opacity='0.34'/>`;
    case "nature-green":
      return `<defs><linearGradient id='ng' x1='0' y1='0' x2='0.2' y2='1'><stop offset='0%' stop-color='%23F4FCF6'/><stop offset='55%' stop-color='%23E5F6E9'/><stop offset='100%' stop-color='%23CBEAD2'/></linearGradient><pattern id='ngd' patternUnits='userSpaceOnUse' width='28' height='28'><circle cx='14' cy='14' r='0.9' fill='%2307834D' opacity='0.08'/></pattern></defs><rect width='360' height='760' fill='url(%23ng)'/><rect width='360' height='760' fill='url(%23ngd)'/><g fill='%23FFFFFF' opacity='0.58'><path d='M18 148 C40 124 84 126 106 148 C130 144 152 158 146 174 H10 Z'/><path d='M210 398 C232 376 276 376 296 396 C320 392 342 406 336 420 H202 Z'/></g><g stroke='%2307834D' stroke-width='0.95' fill='none' opacity='0.14'><polygon points='84,254 114,271 114,305 84,322 54,305 54,271'/><polygon points='114,305 144,322 144,356 114,373 84,356 84,322'/><circle cx='280' cy='190' r='34' stroke-dasharray='3 5'/></g><path d='M-15 628 Q105 572 225 636 T380 612 V775 H-15 Z' fill='%23A7DEB3' opacity='0.42'/><g opacity='0.52'><path d='M285 -15 C265 45 280 95 340 120 C355 60 335 12 285 -15 Z' fill='%237FD18E'/><path d='M368 30 C320 42 292 75 282 118 C326 112 362 82 368 30 Z' fill='%2359BA6F'/><path d='M-14 555 C55 572 95 628 98 698 C36 680 -6 632 -14 555 Z' fill='%2362BE74'/><path d='M-10 660 C55 648 112 678 148 738 C86 756 26 734 -10 660 Z' fill='%234EAF65'/><path d='M372 585 C308 612 275 668 272 745 C332 732 372 678 372 585 Z' fill='%237FD18E'/></g>`;
    case "dark-mode":
      return `<defs><linearGradient id='dm' x1='0' y1='0' x2='0.4' y2='1'><stop offset='0%' stop-color='%230D0E21'/><stop offset='52%' stop-color='%23141531'/><stop offset='100%' stop-color='%23211A49'/></linearGradient><pattern id='dmd' patternUnits='userSpaceOnUse' width='28' height='28'><circle cx='14' cy='14' r='0.9' fill='%23FFFFFF' opacity='0.14'/></pattern></defs><rect width='360' height='760' fill='url(%23dm)'/><rect width='360' height='760' fill='url(%23dmd)'/><path d='M276 82 A20 20 0 1 0 294 114 A15 15 0 1 1 276 82 Z' fill='%23E9D5FF' opacity='0.34'/><g fill='%23FFFFFF' opacity='0.42'><circle cx='48' cy='88' r='1.4'/><circle cx='116' cy='142' r='1.8'/><circle cx='194' cy='92' r='1.2'/><circle cx='322' cy='186' r='1.6'/><circle cx='72' cy='276' r='1.5'/><circle cx='304' cy='432' r='1.7'/></g><g stroke='%23A78BFA' stroke-width='0.95' fill='none' opacity='0.2'><line x1='48' y1='88' x2='116' y2='142' stroke-dasharray='3 4'/><line x1='116' y1='142' x2='194' y2='92' stroke-dasharray='3 4'/><circle cx='278' cy='104' r='44' stroke-dasharray='3 6'/><path d='M54 646 V604 A34 34 0 0 1 122 604 V646'/><path d='M168 646 V596 A44 44 0 0 1 256 596 V646'/></g><path d='M-15 588 C115 538 215 680 375 568 L375 775 L-15 775 Z' fill='%2327215C' opacity='0.44'/><path d='M-15 656 C135 620 235 735 375 648 L375 775 L-15 775 Z' fill='%233B2B85' opacity='0.28'/>`;
    case "classic-light":
    default:
      return `<defs><linearGradient id='cl' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='%23FFFFFF'/><stop offset='65%' stop-color='%23F9FAFE'/><stop offset='100%' stop-color='%23F1F3FC'/></linearGradient><pattern id='cld' patternUnits='userSpaceOnUse' width='28' height='28'><circle cx='14' cy='14' r='0.85' fill='%236335E8' opacity='0.08'/></pattern></defs><rect width='360' height='760' fill='url(%23cl)'/><rect width='360' height='760' fill='url(%23cld)'/><g stroke='%236335E8' stroke-width='0.9' fill='none' opacity='0.11'><path d='M-20 120 Q180 40 380 140'/><path d='M-20 620 Q170 550 380 650'/><circle cx='302' cy='104' r='42' stroke-dasharray='3 5'/><polygon points='56,220 74,230 56,240 38,230'/><path d='M40 500 Q120 450 220 490' stroke-dasharray='4 5'/></g><g fill='%23E6E9F7' opacity='0.55'><path d='M18 190 C28 175 56 175 68 188 C82 186 96 196 92 208 H12 Z'/><path d='M242 548 C254 532 288 532 302 546 C318 544 334 554 328 568 H234 Z'/></g>`;
  }
}

export function buildChatArtCssBg(
  themeId: WebChatRoomThemeId,
  _strokeHex?: string,
  _opacity?: number,
): string {
  void _strokeHex;
  void _opacity;
  const inner = getThemeFullArtSvg(themeId);
  return `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 760' preserveAspectRatio='xMidYMid slice'>${inner}</svg>")`;
}

export const WEB_CHAT_CACHE_WINDOW_MS = 48 * 60 * 60 * 1000;
const MAX_CACHED_MESSAGES = 150;

export interface WebCachedRoom {
  messages: CommsMessageDTO[];
  hasMoreOlder?: boolean;
  oldestCursor?: string | null;
  cachedAt: number;
}

export function getWebChatTheme(id?: string | null): WebChatRoomTheme {
  if (id === "violet") return WEB_CHAT_THEMES[1]!;
  if (id === "ocean") return WEB_CHAT_THEMES[2]!;
  if (id === "emerald") return WEB_CHAT_THEMES[3]!;
  if (id === "indigo") return WEB_CHAT_THEMES[4]!;
  return WEB_CHAT_THEMES.find((t) => t.id === id) ?? WEB_CHAT_THEMES[0]!;
}

function safeRoomKey(userId: string, roomId: string): string {
  return `snx_web_chat_${userId}_${roomId}`.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function safeThemesKey(userId: string): string {
  return `snx_web_chat_themes_${userId}`.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function filterWebMessages48h(messages: CommsMessageDTO[], nowMs = Date.now()): CommsMessageDTO[] {
  const cutoff = nowMs - WEB_CHAT_CACHE_WINDOW_MS;
  const recent = messages.filter((m) => {
    const ts = Date.parse(m.createdAt);
    return Number.isFinite(ts) && ts >= cutoff;
  });
  return recent.slice(Math.max(0, recent.length - MAX_CACHED_MESSAGES));
}

export function readWebCachedRoom(userId: string, roomId: string): WebCachedRoom | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(safeRoomKey(userId, roomId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WebCachedRoom;
    if (!parsed || !Array.isArray(parsed.messages)) return null;
    const pruned = filterWebMessages48h(parsed.messages);
    const trimmed = pruned.length < parsed.messages.length;
    return {
      messages: pruned,
      cachedAt: parsed.cachedAt || Date.now(),
      hasMoreOlder: trimmed ? true : parsed.hasMoreOlder,
      oldestCursor: pruned[0]?.createdAt ?? parsed.oldestCursor ?? null,
    };
  } catch {
    return null;
  }
}

export function writeWebCachedRoom(
  userId: string,
  roomId: string,
  allMessages: CommsMessageDTO[],
  meta?: { hasMoreOlder?: boolean; oldestCursor?: string | null },
): void {
  if (typeof window === "undefined") return;
  try {
    const recent = filterWebMessages48h(allMessages);
    const trimmed = recent.length < allMessages.length;
    const payload: WebCachedRoom = {
      messages: recent,
      cachedAt: Date.now(),
      hasMoreOlder: trimmed ? true : meta?.hasMoreOlder,
      oldestCursor: meta?.oldestCursor !== undefined ? meta.oldestCursor : recent[0]?.createdAt ?? null,
    };
    window.localStorage.setItem(safeRoomKey(userId, roomId), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function deleteWebCachedRoom(userId: string, roomId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(safeRoomKey(userId, roomId));
  } catch {
    // Ignore storage errors
  }
}

export function readWebChatLanguage(userId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`snx_web_chat_lang_${userId}`.replace(/[^a-zA-Z0-9._-]/g, "_"));
  } catch {
    return null;
  }
}

export function writeWebChatLanguage(userId: string, langCode: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `snx_web_chat_lang_${userId}`.replace(/[^a-zA-Z0-9._-]/g, "_"),
      langCode,
    );
  } catch {
    // Ignore storage errors
  }
}

export function readWebRoomThemes(userId: string): Record<string, WebChatRoomThemeId> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(safeThemesKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    const normalized: Record<string, WebChatRoomThemeId> = {};
    for (const [k, v] of Object.entries(parsed)) {
      normalized[k] = getWebChatTheme(v).id;
    }
    return normalized;
  } catch {
    return {};
  }
}

export function writeWebRoomTheme(
  userId: string,
  roomId: string,
  themeId: WebChatRoomThemeId,
): void {
  if (typeof window === "undefined") return;
  try {
    const existing = readWebRoomThemes(userId);
    existing[roomId] = getWebChatTheme(themeId).id;
    window.localStorage.setItem(safeThemesKey(userId), JSON.stringify(existing));
  } catch {
    // Ignore storage quota errors
  }
}
