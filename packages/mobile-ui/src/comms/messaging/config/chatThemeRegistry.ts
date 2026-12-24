import {
  classicLightTheme,
  darkModeTheme,
  natureGreenTheme,
  oceanBlueTheme,
  purpleDreamTheme,
  type ChatThemeDefinition,
} from "../themes";

export type { ChatThemeDefinition };
export type ChatThemeId = ChatThemeDefinition["id"];

export const DEFAULT_CHAT_THEME_ID: ChatThemeId = "classic-light";

export const CHAT_THEME_REGISTRY: Record<ChatThemeId, ChatThemeDefinition> = {
  "classic-light": classicLightTheme,
  "purple-dream": purpleDreamTheme,
  "ocean-blue": oceanBlueTheme,
  "nature-green": natureGreenTheme,
  "dark-mode": darkModeTheme,
};

export const CHAT_THEME_LIST: readonly ChatThemeDefinition[] = [
  classicLightTheme,
  purpleDreamTheme,
  oceanBlueTheme,
  natureGreenTheme,
  darkModeTheme,
];

/** Normalizes any saved/legacy theme ID cleanly to one of the 5 canonical themes. */
export function resolveChatThemeId(raw?: string | null): ChatThemeId {
  if (!raw) return DEFAULT_CHAT_THEME_ID;
  if (raw in CHAT_THEME_REGISTRY) return raw as ChatThemeId;
  // Backward-compatible mapping from previous draft theme IDs
  if (raw === "violet") return "purple-dream";
  if (raw === "ocean") return "ocean-blue";
  if (raw === "emerald") return "nature-green";
  if (raw === "indigo") return "dark-mode";
  return DEFAULT_CHAT_THEME_ID;
}

export function getChatThemeDefinition(id?: string | null): ChatThemeDefinition {
  return CHAT_THEME_REGISTRY[resolveChatThemeId(id)];
}
