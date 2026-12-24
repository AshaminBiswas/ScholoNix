import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getRoomThemeId,
  setRoomThemeId,
  setUserDefaultChatThemeId,
} from "../cache";
import {
  getChatThemeDefinition,
  type ChatThemeDefinition,
  type ChatThemeId,
} from "../config/chatThemeRegistry";
import { chatThemeToPalette, type MessagingPalette } from "../theme";

/**
 * Private per-user chat theme hook.
 * Changing a theme only updates the authenticated user's own view and persistence —
 * it never mutates message rows or another participant's theme.
 */
export function useChatTheme(scopeKey: string, roomId: string | null): {
  themeId: ChatThemeId;
  theme: ChatThemeDefinition;
  palette: MessagingPalette;
  applyTheme: (nextId: ChatThemeId) => void;
} {
  const [themeId, setThemeId] = useState<ChatThemeId>(() =>
    getRoomThemeId(scopeKey, roomId ?? "__default__"),
  );

  useEffect(() => {
    setThemeId(getRoomThemeId(scopeKey, roomId ?? "__default__"));
  }, [roomId, scopeKey]);

  const applyTheme = useCallback(
    (nextId: ChatThemeId) => {
      setThemeId(nextId);
      if (roomId) {
        setRoomThemeId(scopeKey, roomId, nextId);
      }
      // Remember user's chosen preference as their default across conversations & restarts
      setUserDefaultChatThemeId(scopeKey, nextId);
    },
    [roomId, scopeKey],
  );

  const theme = useMemo(() => getChatThemeDefinition(themeId), [themeId]);
  const palette = useMemo(() => chatThemeToPalette(theme), [theme]);

  return { themeId, theme, palette, applyTheme };
}
