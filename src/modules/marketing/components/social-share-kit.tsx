"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Mail,
  MessageCircle,
  Send,
  Share2,
} from "lucide-react";
import {
  DEFAULT_OG_IMAGE_PATH,
  buildSocialShareKit,
  type SocialChannelId,
} from "../seo/social-metadata";

export interface SocialShareKitProps {
  url: string;
  title: string;
  description: string;
  imagePath?: string;
  hashtags?: string[];
  campaign?: string;
  variant?: "compact" | "bar";
  label?: string;
  showDownload?: boolean;
  tone?: "light" | "dark";
}

const CHANNEL_META: Array<{
  id: SocialChannelId;
  label: string;
  shortLabel: string;
  accentClass: string;
}> = [
  {
    id: "whatsapp",
    label: "WhatsApp",
    shortLabel: "WhatsApp",
    accentClass:
      "bg-[#16A34A] text-white hover:bg-[#15803D] border-transparent",
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    shortLabel: "LinkedIn",
    accentClass:
      "bg-[#0A66C2] text-white hover:bg-[#004182] border-transparent",
  },
  {
    id: "x",
    label: "X (Twitter)",
    shortLabel: "X",
    accentClass:
      "bg-[#0F172A] text-white hover:bg-[#1E293B] border-white/15 dark:bg-white dark:text-[#0F172A] dark:hover:bg-[#E2E8F0]",
  },
  {
    id: "facebook",
    label: "Facebook",
    shortLabel: "Facebook",
    accentClass:
      "bg-[#1877F2] text-white hover:bg-[#0C5EC8] border-transparent",
  },
  {
    id: "telegram",
    label: "Telegram",
    shortLabel: "Telegram",
    accentClass:
      "bg-[#0284C7] text-white hover:bg-[#0369A1] border-transparent",
  },
  {
    id: "email",
    label: "Email",
    shortLabel: "Email",
    accentClass:
      "bg-[#673DE6] text-white hover:bg-[#5025D1] border-transparent",
  },
];

export function SocialShareKit({
  url,
  title,
  description,
  imagePath = DEFAULT_OG_IMAGE_PATH,
  hashtags,
  campaign = "share_kit",
  variant = "compact",
  label = "Share",
  showDownload = true,
  tone = "light",
}: SocialShareKitProps) {
  const [copiedMode, setCopiedMode] = useState<"link" | "message" | null>(null);

  const kit = useMemo(
    () =>
      buildSocialShareKit({
        url,
        title,
        description,
        imagePath,
        hashtags,
        campaign,
      }),
    [campaign, description, hashtags, imagePath, title, url],
  );

  const handleCopy = async (mode: "link" | "message") => {
    const text = mode === "message" ? kit.whatsappMessage : kit.canonicalUrl;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      window.setTimeout(() => setCopiedMode(null), 2000);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title,
          text: kit.shortCaption,
          url: kit.canonicalUrl,
        });
        return;
      } catch {
        // User cancelled native share sheet
      }
    }
    await handleCopy("message");
  };

  const neutralBtnClass =
    tone === "dark"
      ? "border border-white/25 bg-white/10 text-white hover:bg-white/20"
      : "border border-[#DDD6FE] bg-white text-[#24184d] hover:border-[#673de6] hover:bg-[#EFEAFE] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:border-[#8B5CF6]";

  const channels =
    variant === "compact" ? CHANNEL_META.slice(0, 4) : CHANNEL_META;

  return (
    <div
      data-testid="social-share-kit"
      className="flex flex-wrap items-center gap-2"
      aria-label={`${label} on WhatsApp and social media`}
    >
      {label && (
        <span
          className={`inline-flex items-center gap-1.5 pr-1 text-xs font-bold uppercase tracking-wider ${
            tone === "dark"
              ? "text-[#DDD6FE]"
              : "text-[#64748B] dark:text-[#94A3B8]"
          }`}
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </span>
      )}

      {channels.map((ch) => (
        <a
          key={ch.id}
          href={kit.urls[ch.id]}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Share on ${ch.label}`}
          className={`snx-tap inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] ${ch.accentClass}`}
        >
          {ch.id === "whatsapp" && <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />}
          {ch.id === "telegram" && <Send className="h-3.5 w-3.5" aria-hidden="true" />}
          {ch.id === "email" && <Mail className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{ch.shortLabel}</span>
        </a>
      ))}

      <button
        type="button"
        onClick={() => void handleCopy("link")}
        className={`snx-tap inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] ${neutralBtnClass}`}
      >
        {copiedMode === "link" ? (
          <>
            <Check className="h-3.5 w-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
            <span>Link Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Copy Link</span>
          </>
        )}
      </button>

      {variant === "bar" && (
        <button
          type="button"
          onClick={() => void handleCopy("message")}
          className={`snx-tap inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] ${neutralBtnClass}`}
        >
          {copiedMode === "message" ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
              <span>Caption Copied</span>
            </>
          ) : (
            <>
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy Caption</span>
            </>
          )}
        </button>
      )}

      {showDownload && (
        <a
          href={imagePath}
          download
          aria-label={`Download 1200x630 social banner for ${title}`}
          className={`snx-tap inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] ${neutralBtnClass}`}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Banner</span>
        </a>
      )}

      <button
        type="button"
        onClick={() => void handleNativeShare()}
        aria-label="More share options"
        className={`snx-tap inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] md:hidden ${neutralBtnClass}`}
      >
        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
