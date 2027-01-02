"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Mail,
  MessageCircle,
  Send,
  Share2,
} from "lucide-react";
import { SINGLE_STOP_FEATURES } from "../data/feature-details-data";
import {
  SECTION_OG_IMAGES,
  buildSocialShareKit,
  getFeatureOgImagePath,
} from "../seo/social-metadata";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";

interface ShareKitAsset {
  id: string;
  group: "Core Pages" | "Product Modules";
  label: string;
  path: string;
  title: string;
  description: string;
  imagePath: string;
  hashtags: string[];
}

type PreviewTab = "whatsapp" | "linkedin" | "x" | "facebook";

const CORE_ASSETS: ShareKitAsset[] = [
  {
    id: "home",
    group: "Core Pages",
    label: "ScholoNix Homepage",
    path: "/",
    title: "ScholoNix — Run Your Entire School From One Platform",
    description:
      "Unify admissions, attendance, automated fee receipt PDFs, 12-theme report cards, calling, and multilingual mobile apps.",
    imagePath: SECTION_OG_IMAGES.home,
    hashtags: ["ScholoNix", "SchoolERP", "EdTechIndia"],
  },
  {
    id: "features",
    group: "Core Pages",
    label: "All 17 Features Hub",
    path: "/features",
    title: "All 17 School Management Features",
    description:
      "Explore every Single Stop Solution module for admissions, attendance, exams, fees, payroll, timetables, and mobile apps.",
    imagePath: SECTION_OG_IMAGES.features,
    hashtags: ["ScholoNix", "SchoolManagement", "K12India"],
  },
  {
    id: "mobile",
    group: "Core Pages",
    label: "Mobile Apps (Campus & Driver)",
    path: "/features/mobile",
    title: "Campus & Driver Mobile Apps (4 Languages)",
    description:
      "Dedicated Android & iOS apps for Parents, Students, Teachers, and Bus Drivers in English, Hindi, Bengali, and Arabic RTL.",
    imagePath: SECTION_OG_IMAGES.mobileApps,
    hashtags: ["ScholoNix", "SchoolApp", "ParentApp"],
  },
  {
    id: "pricing",
    group: "Core Pages",
    label: "Pricing & Plan Finder",
    path: "/pricing",
    title: "Simple & Transparent School ERP Pricing",
    description:
      "Compare all 34 modules, check exact GST-inclusive totals, apply live promo codes, and match your campus size.",
    imagePath: SECTION_OG_IMAGES.pricing,
    hashtags: ["ScholoNix", "SchoolERP", "Pricing"],
  },
  {
    id: "blog",
    group: "Core Pages",
    label: "Blog & Playbooks",
    path: "/blog",
    title: "ScholoNix Blog & School Playbooks",
    description:
      "Practical insights for principals, administrators, and teachers building digital K-12 campuses.",
    imagePath: SECTION_OG_IMAGES.blog,
    hashtags: ["ScholoNix", "EducationLeadership", "EdTech"],
  },
];

const FEATURE_ASSETS: ShareKitAsset[] = SINGLE_STOP_FEATURES.map((feat) => ({
  id: feat.slug,
  group: "Product Modules",
  label: feat.title,
  path: `/features/${feat.slug}`,
  title: feat.seoTitle.replace(/\s*\|\s*ScholoNix$/i, ""),
  description: feat.shortDesc,
  imagePath: getFeatureOgImagePath(feat.slug),
  hashtags: ["ScholoNix", "SchoolERP", feat.category.replace(/[^a-zA-Z0-9]/g, "")],
}));

const ALL_ASSETS: ShareKitAsset[] = [...CORE_ASSETS, ...FEATURE_ASSETS];

export function ShareKitPage() {
  const [selectedId, setSelectedId] = useState<string>("home");
  const [previewTab, setPreviewTab] = useState<PreviewTab>("whatsapp");
  const [customTitle, setCustomTitle] = useState<string>("");
  const [customDesc, setCustomDesc] = useState<string>("");
  const [copied, setCopied] = useState<"url" | "caption" | null>(null);

  const selected = useMemo(
    () => ALL_ASSETS.find((a) => a.id === selectedId) ?? ALL_ASSETS[0]!,
    [selectedId],
  );

  const effectiveTitle = customTitle.trim() || selected.title;
  const effectiveDesc = customDesc.trim() || selected.description;

  const kit = useMemo(
    () =>
      buildSocialShareKit({
        url: selected.path,
        title: effectiveTitle,
        description: effectiveDesc,
        imagePath: selected.imagePath,
        hashtags: selected.hashtags,
        campaign: `share_${selected.id}`,
      }),
    [effectiveDesc, effectiveTitle, selected],
  );

  const handleSelectAsset = (id: string) => {
    setSelectedId(id);
    setCustomTitle("");
    setCustomDesc("");
    setCopied(null);
  };

  const handleCopy = async (kind: "url" | "caption") => {
    try {
      await navigator.clipboard.writeText(
        kind === "url" ? kit.canonicalUrl : kit.whatsappMessage,
      );
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-[#2f1c6a] dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader />

      <main id="main-content">
        <MarketingPageHero
          badge="WhatsApp & Social Share Kit"
          title="Share Every Module."
          highlight="With Rich Previews."
          description="Ready-made 1200×630 JPEG banners, verified OpenGraph tags, and formatted captions for WhatsApp, LinkedIn, X, Facebook, Telegram, and Email — so every link shows its product image and title."
          align="center"
          compact
        />

        <section className="bg-[#f4f5ff] py-12 dark:bg-[#0B0E23] sm:py-16">
          <div className="mx-auto grid max-w-[1320px] grid-cols-1 gap-6 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            {/* Left Picker List */}
            <aside className="space-y-4 lg:col-span-4">
              <div className="rounded-[24px] border border-[#e2e0ef] bg-white p-4 shadow-sm dark:border-[#29304D] dark:bg-[#11152D]">
                <p className="px-2 pb-2 text-xs font-bold uppercase tracking-[0.1em] text-[#653EE6] dark:text-[#A78BFA]">
                  Core Storefront ({CORE_ASSETS.length})
                </p>
                <div className="space-y-1">
                  {CORE_ASSETS.map((item) => {
                    const active = item.id === selected.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectAsset(item.id)}
                        className={`flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-left text-xs font-semibold transition-colors sm:text-sm ${
                          active
                            ? "bg-[#673de6] text-white"
                            : "text-[#24184d] hover:bg-[#EFEAFE] dark:text-[#CBD5E1] dark:hover:bg-[#1D183D]"
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <Share2 className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>

                <p className="mt-5 px-2 pb-2 text-xs font-bold uppercase tracking-[0.1em] text-[#653EE6] dark:text-[#A78BFA]">
                  Product Modules ({FEATURE_ASSETS.length})
                </p>
                <div className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
                  {FEATURE_ASSETS.map((item) => {
                    const active = item.id === selected.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectAsset(item.id)}
                        className={`flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-left text-xs font-semibold transition-colors ${
                          active
                            ? "bg-[#673de6] text-white"
                            : "text-[#24184d] hover:bg-[#EFEAFE] dark:text-[#CBD5E1] dark:hover:bg-[#1D183D]"
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span
                          className={`ml-2 text-[10px] font-bold ${
                            active ? "text-[#DDD6FE]" : "text-[#64748B]"
                          }`}
                        >
                          JPG
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* Right Live Preview + Caption Editor + 1-Click Share */}
            <div className="space-y-6 lg:col-span-8">
              <div className="rounded-[28px] border border-[#e2e0ef] bg-white p-5 shadow-sm dark:border-[#29304D] dark:bg-[#11152D] sm:p-8">
                {/* Platform Preview Tabs */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF0F7] pb-4 dark:border-[#222845]">
                  <div>
                    <h2 className="text-xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                      {selected.label}
                    </h2>
                    <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                      1200×630 JPEG · WhatsApp, LinkedIn, X, Facebook &amp; Telegram ready
                    </p>
                  </div>
                  <div
                    role="tablist"
                    aria-label="Social platform preview"
                    className="inline-flex rounded-full border border-[#DDD6FE] bg-[#F8F9FF] p-1 dark:border-[#29304D] dark:bg-[#0B0E23]"
                  >
                    {(
                      [
                        { id: "whatsapp", label: "WhatsApp" },
                        { id: "linkedin", label: "LinkedIn" },
                        { id: "x", label: "X" },
                        { id: "facebook", label: "Facebook" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={previewTab === tab.id}
                        onClick={() => setPreviewTab(tab.id)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                          previewTab === tab.id
                            ? "bg-[#673de6] text-white"
                            : "text-[#475569] hover:text-[#24184d] dark:text-[#A5B0C8] dark:hover:text-white"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Mockup Card */}
                <div className="mt-6 flex justify-center rounded-[20px] bg-[#ECEFF8] p-4 dark:bg-[#0B0E23] sm:p-6">
                  {previewTab === "whatsapp" ? (
                    <div className="w-full max-w-[420px] overflow-hidden rounded-[18px] bg-[#DCF8C6] p-2 shadow-md dark:bg-[#005C4B]">
                      <div className="overflow-hidden rounded-[12px] bg-white dark:bg-[#0B141A]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={selected.imagePath}
                          alt={`${selected.label} WhatsApp preview banner`}
                          width={1200}
                          height={630}
                          className="aspect-[1200/630] w-full object-cover"
                        />
                        <div className="p-3">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-[#64748B] dark:text-[#8696A0]">
                            www.scholonix.com
                          </p>
                          <p className="mt-0.5 text-sm font-bold leading-snug text-[#111B21] dark:text-[#E9EDEF]">
                            {effectiveTitle}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-[#475569] dark:text-[#AEBAC1]">
                            {effectiveDesc}
                          </p>
                        </div>
                      </div>
                      <p className="mt-2 whitespace-pre-line px-1.5 pb-1 text-xs leading-relaxed text-[#111B21] dark:text-[#E9EDEF]">
                        {effectiveTitle} — ScholoNix{"\n"}
                        {effectiveDesc.slice(0, 110)}
                        {effectiveDesc.length > 110 ? "..." : ""}
                      </p>
                    </div>
                  ) : (
                    <div className="w-full max-w-[560px] overflow-hidden rounded-[16px] border border-[#CBD5E1] bg-white shadow-md dark:border-[#29304D] dark:bg-[#11152D]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selected.imagePath}
                        alt={`${selected.label} social preview banner`}
                        width={1200}
                        height={630}
                        className="aspect-[1200/630] w-full object-cover"
                      />
                      <div className="border-t border-[#E2E8F0] p-4 dark:border-[#29304D]">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                          {previewTab === "linkedin"
                            ? "scholonix.com · LinkedIn Post Preview"
                            : previewTab === "x"
                              ? "scholonix.com · Summary Large Image Card"
                              : "WWW.SCHOLONIX.COM · Facebook Link Card"}
                        </p>
                        <p className="mt-1 text-base font-bold text-[#0F172A] dark:text-[#F8FAFF]">
                          {effectiveTitle}
                        </p>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                          {effectiveDesc}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Custom Caption Inputs */}
                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="share-kit-title"
                      className="block text-xs font-bold text-[#24184d] dark:text-[#E2E8F0]"
                    >
                      Custom Share Title (Optional)
                    </label>
                    <input
                      id="share-kit-title"
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder={selected.title}
                      className="mt-1.5 h-10 w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 text-xs font-medium text-[#1E293B] placeholder:text-[#64748B] focus:border-[#673de6] focus:outline-none focus:ring-2 focus:ring-[#673de6]/20 dark:border-[#313761] dark:bg-[#0B0E23] dark:text-[#F8FAFF]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="share-kit-desc"
                      className="block text-xs font-bold text-[#24184d] dark:text-[#E2E8F0]"
                    >
                      Custom Caption Line (Optional)
                    </label>
                    <input
                      id="share-kit-desc"
                      type="text"
                      value={customDesc}
                      onChange={(e) => setCustomDesc(e.target.value)}
                      placeholder={selected.description}
                      className="mt-1.5 h-10 w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 text-xs font-medium text-[#1E293B] placeholder:text-[#64748B] focus:border-[#673de6] focus:outline-none focus:ring-2 focus:ring-[#673de6]/20 dark:border-[#313761] dark:bg-[#0B0E23] dark:text-[#F8FAFF]"
                    />
                  </div>
                </div>

                {/* One-Click Share Buttons */}
                <div className="mt-6 flex flex-wrap gap-2.5">
                  <a
                    href={kit.urls.whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="snx-tap inline-flex h-10 items-center gap-2 rounded-full bg-[#16A34A] px-5 text-xs font-bold text-white hover:bg-[#15803D]"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Share on WhatsApp</span>
                  </a>
                  <a
                    href={kit.urls.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="snx-tap inline-flex h-10 items-center gap-2 rounded-full bg-[#0A66C2] px-5 text-xs font-bold text-white hover:bg-[#004182]"
                  >
                    <span>LinkedIn</span>
                  </a>
                  <a
                    href={kit.urls.x}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="snx-tap inline-flex h-10 items-center gap-2 rounded-full bg-[#0F172A] px-5 text-xs font-bold text-white hover:bg-[#1E293B] dark:bg-white dark:text-[#0F172A]"
                  >
                    <span>X (Twitter)</span>
                  </a>
                  <a
                    href={kit.urls.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="snx-tap inline-flex h-10 items-center gap-2 rounded-full bg-[#1877F2] px-5 text-xs font-bold text-white hover:bg-[#0C5EC8]"
                  >
                    <span>Facebook</span>
                  </a>
                  <a
                    href={kit.urls.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="snx-tap inline-flex h-10 items-center gap-2 rounded-full bg-[#0284C7] px-5 text-xs font-bold text-white hover:bg-[#0369A1]"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Telegram</span>
                  </a>
                  <a
                    href={kit.urls.email}
                    className="snx-tap inline-flex h-10 items-center gap-2 rounded-full bg-[#673de6] px-5 text-xs font-bold text-white hover:bg-[#5025d1]"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Email</span>
                  </a>
                </div>

                {/* Utility Bar: Copy Link / Copy Message / Download Banner */}
                <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-[#EEF0F7] pt-5 dark:border-[#222845]">
                  <button
                    type="button"
                    onClick={() => void handleCopy("caption")}
                    className="snx-tap inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#DDD6FE] bg-[#F8F9FF] px-4 text-xs font-bold text-[#24184d] hover:border-[#673de6] dark:border-[#313761] dark:bg-[#0B0E23] dark:text-[#F8FAFF]"
                  >
                    {copied === "caption" ? (
                      <Check className="h-3.5 w-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copied === "caption" ? "WhatsApp Text Copied" : "Copy WhatsApp Text"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopy("url")}
                    className="snx-tap inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#DDD6FE] bg-[#F8F9FF] px-4 text-xs font-bold text-[#24184d] hover:border-[#673de6] dark:border-[#313761] dark:bg-[#0B0E23] dark:text-[#F8FAFF]"
                  >
                    {copied === "url" ? (
                      <Check className="h-3.5 w-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copied === "url" ? "Link Copied" : "Copy Link"}</span>
                  </button>

                  <a
                    href={selected.imagePath}
                    download
                    className="snx-tap inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#DDD6FE] bg-[#F8F9FF] px-4 text-xs font-bold text-[#24184d] hover:border-[#673de6] dark:border-[#313761] dark:bg-[#0B0E23] dark:text-[#F8FAFF]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download Banner (1200×630 JPG)</span>
                  </a>

                  <a
                    href={selected.path}
                    className="inline-flex h-9 items-center gap-1.5 px-2 text-xs font-bold text-[#673de6] hover:underline dark:text-[#A78BFA]"
                  >
                    <span>Open Page</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
