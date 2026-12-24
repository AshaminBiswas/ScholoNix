import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Mic, MicOff, Sparkles } from "lucide-react-native";
import {
  CHAT_KEYBOARD_LANGUAGES,
  getLanguageSuggestions,
  replaceLastWord,
  resolveChatKeyboardLanguage,
  type ChatKeyboardLangCode,
} from "@scholonix/comms-contracts";
import type { MessagingPalette } from "./theme";

interface WebSpeechRecognitionEvent {
  results: ArrayLike<{ 0?: { transcript?: string } }>;
}

interface WebSpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: WebSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

/**
 * Free, zero-API-key, language-driven composer toolbar.
 * - 8 school-ready languages (EN, HI, BN, TA, TE, MR, UR RTL, AR RTL)
 * - Offline phonetic Roman-to-script transliteration suggestions
 * - Translated quick-reply chips
 * - Free Web Speech API dictation on web + graceful native keyboard tip
 */
export function LanguageKeyboardBar({
  langCode,
  draft,
  palette,
  onSelectLang,
  onChangeDraft,
}: {
  langCode: ChatKeyboardLangCode;
  draft: string;
  palette: MessagingPalette;
  onSelectLang: (lang: ChatKeyboardLangCode) => void;
  onChangeDraft: (nextDraft: string) => void;
}) {
  const activeLang = useMemo(() => resolveChatKeyboardLanguage(langCode), [langCode]);
  const suggestions = useMemo(
    () => getLanguageSuggestions(activeLang.code, draft, 6),
    [activeLang.code, draft],
  );
  const [dictating, setDictating] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const recRef = useRef<WebSpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      recRef.current = null;
    };
  }, []);

  const flashHint = (text: string) => {
    setHint(text);
    setTimeout(() => {
      setHint((cur) => (cur === text ? null : cur));
    }, 2600);
  };

  const handleToggleDictation = () => {
    if (dictating && recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // Ignore
      }
      setDictating(false);
      return;
    }
    if (Platform.OS !== "web" || typeof window === "undefined") {
      flashHint(`Switch to ${activeLang.label} mic on your phone keyboard for free voice typing`);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => WebSpeechRecognitionLike;
      webkitSpeechRecognition?: new () => WebSpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      flashHint("Voice dictation is not supported in this browser");
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = activeLang.bcp47;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          onChangeDraft(draft.trim() ? `${draft.trim()} ${transcript}` : transcript);
        }
      };
      rec.onerror = () => {
        setDictating(false);
        flashHint("Microphone permission or speech service unavailable");
      };
      rec.onend = () => {
        setDictating(false);
      };
      recRef.current = rec;
      rec.start();
      setDictating(true);
    } catch {
      setDictating(false);
      flashHint("Could not start voice dictation");
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: palette.surface,
          borderTopColor: palette.divider,
        },
      ]}
    >
      {/* Language Pills + Free Dictation Trigger */}
      <View style={styles.topRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.pillRow}
        >
          {CHAT_KEYBOARD_LANGUAGES.map((lang) => {
            const selected = lang.code === activeLang.code;
            return (
              <Pressable
                key={lang.code}
                onPress={() => onSelectLang(lang.code)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Switch typing language to ${lang.label}`}
                style={({ pressed }) => [
                  styles.langPill,
                  {
                    backgroundColor: selected ? palette.sentBubble : palette.inputBg,
                    borderColor: selected ? palette.sentBubble : palette.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.langShort,
                    { color: selected ? "#FFFFFF" : palette.text },
                  ]}
                >
                  {lang.nativeLabel}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Pressable
          onPress={handleToggleDictation}
          accessibilityRole="button"
          accessibilityLabel={dictating ? "Stop voice dictation" : `Dictate in ${activeLang.label}`}
          style={({ pressed }) => [
            styles.dictateBtn,
            {
              backgroundColor: dictating ? palette.danger : palette.inputBg,
              borderColor: dictating ? palette.danger : palette.border,
              opacity: pressed ? 0.78 : 1,
            },
          ]}
        >
          {dictating ? (
            <MicOff size={14} color="#FFFFFF" />
          ) : (
            <Mic size={14} color={palette.accent} />
          )}
          <Text
            style={[
              styles.dictateText,
              { color: dictating ? "#FFFFFF" : palette.accent },
            ]}
          >
            {dictating ? "Stop" : "Speak"}
          </Text>
        </Pressable>
      </View>

      {/* Live Offline Transliteration Chips */}
      {suggestions.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chipRow}
        >
          <View style={styles.sparkBadge}>
            <Sparkles size={12} color={palette.accent} />
          </View>
          {suggestions.map((word) => (
            <Pressable
              key={word}
              onPress={() => onChangeDraft(replaceLastWord(draft, word))}
              style={({ pressed }) => [
                styles.suggestionChip,
                {
                  backgroundColor: palette.avatarBg,
                  borderColor: palette.accent,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.suggestionText,
                  { color: palette.text, writingDirection: activeLang.dir },
                ]}
              >
                {word}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {/* One-Tap Translated Quick Replies */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.chipRow}
      >
        {activeLang.quickReplies.map((phrase) => (
          <Pressable
            key={phrase}
            onPress={() =>
              onChangeDraft(draft.trim() ? `${draft.trim()} ${phrase}` : phrase)
            }
            style={({ pressed }) => [
              styles.quickChip,
              {
                backgroundColor: palette.inputBg,
                borderColor: palette.border,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.quickText,
                { color: palette.textSecondary, writingDirection: activeLang.dir },
              ]}
            >
              {phrase}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {hint ? (
        <Text style={[styles.hintText, { color: palette.textMuted }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 7,
    gap: 6,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingRight: 10,
  },
  pillRow: {
    paddingLeft: 10,
    paddingRight: 4,
    gap: 6,
    alignItems: "center",
  },
  langPill: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  langShort: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  dictateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  dictateText: {
    fontSize: 11,
    fontWeight: "700",
  },
  chipRow: {
    paddingHorizontal: 10,
    gap: 6,
    alignItems: "center",
  },
  sparkBadge: {
    paddingHorizontal: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  suggestionChip: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  suggestionText: {
    fontSize: 13,
    fontWeight: "700",
  },
  quickChip: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  quickText: {
    fontSize: 11.5,
    fontWeight: "500",
  },
  hintText: {
    fontSize: 10.5,
    paddingHorizontal: 12,
  },
});
