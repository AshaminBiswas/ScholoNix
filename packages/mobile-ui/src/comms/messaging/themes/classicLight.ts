export interface ChatThemeDefinition {
  id: "classic-light" | "purple-dream" | "ocean-blue" | "nature-green" | "dark-mode";
  name: string;
  description: string;
  isDark: boolean;
  background: string;
  incomingBubble: string;
  outgoingBubble: string;
  primaryText: string;
  secondaryText: string;
  inputBackground: string;
  headerBackground: string;
  iconColor: string;
  border: string;
  divider: string;
  swatchColors: readonly [string, string];
  swatchOutline?: string;
  artStyle: "none" | "purple-ribbons" | "ocean-waves" | "botanical-leaves" | "dark-contours";
  artPrimary: string;
  artSecondary: string;
  datePillBg: string;
  datePillText: string;
  readTick: string;
  sentMeta: string;
  online: string;
  danger: string;
  avatarBg: string;
  avatarText: string;
  surface: string;
  overlay: string;
}

export const classicLightTheme: ChatThemeDefinition = {
  id: "classic-light",
  name: "Classic Light",
  description: "Clean, minimal and everyday friendly.",
  isDark: false,
  background: "#FFFFFF",
  incomingBubble: "#F0F0F5",
  outgoingBubble: "#6335E8",
  primaryText: "#171717",
  secondaryText: "#777777",
  inputBackground: "#F2F2F7",
  headerBackground: "#FFFFFF",
  iconColor: "#171717",
  border: "#E5E5EE",
  divider: "#ECECF3",
  swatchColors: ["#FFFFFF", "#F8F7FC"],
  swatchOutline: "#6335E8",
  artStyle: "none",
  artPrimary: "#6335E8",
  artSecondary: "#EDE9FE",
  datePillBg: "#EFEFF5",
  datePillText: "#555562",
  readTick: "#00E5FF",
  sentMeta: "rgba(255,255,255,0.85)",
  online: "#10B981",
  danger: "#DC2626",
  avatarBg: "#EDE9FE",
  avatarText: "#4C1D95",
  surface: "#FFFFFF",
  overlay: "rgba(15, 23, 42, 0.45)",
};
