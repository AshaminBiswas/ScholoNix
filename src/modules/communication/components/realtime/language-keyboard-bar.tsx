"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Mic, MicOff, Sparkles } from "lucide-react";
import {
  CHAT_KEYBOARD_LANGUAGES,
  getLanguageSuggestions,
  replaceLastWord,
  resolveChatKeyboardLanguage,
  type ChatKeyboardLangCode,
} from "@scholonix/comms-contracts";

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
 * Free, zero-API-key, language-driven typing toolbar for Web comms composer.
 */
export function WebLanguageKeyboardBar({
  langCode,
  draft,
  onSelectLang,
  onChangeDraft,
}: {
  langCode: ChatKeyboardLangCode;
  draft: string;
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
        // Ignore stop error
      }
      recRef.current = null;
    };
  }, []);

  const flashHint = (text: string) => {
    setHint(text);
    setTimeout(() => {
      setHint((cur) => (cur === text ? null : cur));
    }, 2800);
  };

  const toggleDictation = () => {
    if (dictating && recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // Ignore
      }
      setDictating(false);
      return;
    }
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => WebSpeechRecognitionLike;
      webkitSpeechRecognition?: new () => WebSpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      flashHint("Voice dictation is not supported in this browser.");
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
        flashHint("Microphone permission or speech recognition unavailable.");
      };
      rec.onend = () => {
        setDictating(false);
      };
      recRef.current = rec;
      rec.start();
      setDictating(true);
    } catch {
      setDictating(false);
      flashHint("Could not start voice dictation.");
    }
  };

  return (
    <div className="mb-2 space-y-1.5 rounded-2xl border border-[#D6DBF0] bg-[#F5F7FD] px-3 py-2 dark:border-[#272B4D] dark:bg-[#10122A]">
      <div className="flex items-center justify-between gap-2">
        <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto">
          {CHAT_KEYBOARD_LANGUAGES.map((lang) => {
            const selected = lang.code === activeLang.code;
            return (
              <button
                key={lang.code}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectLang(lang.code)}
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                  selected
                    ? "border-[#6335E8] bg-[#6335E8] text-white"
                    : "border-[#D6DBF0] bg-white text-[#1B1D45] hover:bg-[#EDE9FE] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#E2E8F0] dark:hover:bg-[#1D183D]"
                }`}
              >
                {lang.nativeLabel}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={toggleDictation}
          aria-label={dictating ? "Stop voice dictation" : `Dictate in ${activeLang.label}`}
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
            dictating
              ? "border-rose-500 bg-rose-500 text-white animate-pulse"
              : "border-[#D6DBF0] bg-white text-[#6335E8] hover:bg-[#EDE9FE] dark:border-[#272B4D] dark:bg-[#141731] dark:text-cyan-300 dark:hover:bg-[#1D183D]"
          }`}
        >
          {dictating ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
          {dictating ? "Stop" : "Speak"}
        </button>
      </div>

      {suggestions.length > 0 && (
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          <Sparkles className="h-3 w-3 shrink-0 text-[#6335E8] dark:text-cyan-300" aria-hidden="true" />
          {suggestions.map((word) => (
            <button
              key={word}
              type="button"
              dir={activeLang.dir}
              onClick={() => onChangeDraft(replaceLastWord(draft, word))}
              className="shrink-0 rounded-lg border border-[#6335E8]/40 bg-[#EDE9FE] px-2.5 py-0.5 text-xs font-bold text-[#1B1D45] transition hover:bg-[#DDD6FE] dark:border-[#6335E8]/60 dark:bg-[#23194B] dark:text-[#F3F5FF]"
            >
              {word}
            </button>
          ))}
        </div>
      )}

      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
        {activeLang.quickReplies.map((phrase) => (
          <button
            key={phrase}
            type="button"
            dir={activeLang.dir}
            onClick={() =>
              onChangeDraft(draft.trim() ? `${draft.trim()} ${phrase}` : phrase)
            }
            className="shrink-0 rounded-full border border-[#D6DBF0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#4D5072] transition hover:border-[#6335E8] hover:text-[#1B1D45] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#CBD5E1] dark:hover:border-cyan-400"
          >
            {phrase}
          </button>
        ))}
      </div>

      {hint && (
        <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">{hint}</p>
      )}
    </div>
  );
}
