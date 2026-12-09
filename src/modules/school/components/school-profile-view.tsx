"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Copy,
  Check,
  ShieldCheck,
  KeyRound,
  Mail,
  Phone,
  MapPin,
  Globe,
  BadgeCheck,
  FileText,
  Upload,
  Trash2,
  Loader2,
  ImageIcon,
} from "lucide-react";
import { inspectUploadFileClient } from "@/lib/validators/input-sanitizer";
import {
  SchoolWorkspaceShell,
  buildSchoolRoute,
  type SchoolShellSchool,
  type SchoolShellUser,
} from "./school-workspace-shell";

export interface SchoolProfileDetails {
  id: string;
  name: string;
  slug: string;
  uniqueId: string | null;
  code: string;
  category: string;
  affiliationBoard: string;
  govtRegistrationNo?: string | null;
  udiseCode?: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  website: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  pinCode: string | null;
  country: string;
  status: string;
  plan: string | null;
  logoUrl?: string | null;
  registrationDocuments?: Array<{
    id: string;
    documentType: string;
    documentLabel: string;
    fileName: string;
    sizeBytes: number;
    verificationStatus: string;
  }>;
}

interface SchoolProfileViewProps {
  school: SchoolShellSchool;
  user: SchoolShellUser;
  profile: SchoolProfileDetails;
}

export function SchoolProfileView({ school, user, profile }: SchoolProfileViewProps) {
  const router = useRouter();
  const [copiedKey, setCopiedKey] = useState<"uniqueId" | "loginUrl" | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(profile.logoUrl ?? null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoFeedback, setLogoFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const uniqueLoginPath = `/${profile.slug}/login`;

  const handleCopy = (key: "uniqueId" | "loginUrl", value: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const preflight = await inspectUploadFileClient(file, {
      allowedExtensions: ["png", "jpg", "jpeg"],
      maxBytes: 2 * 1024 * 1024,
    });
    if (!preflight.ok) {
      setLogoFeedback({ ok: false, text: preflight.error });
      return;
    }

    setUploadingLogo(true);
    setLogoFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("persist", "true");
      const res = await fetch("/api/school/settings/logo", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLogoFeedback({
          ok: false,
          text: json?.error?.message ?? "Unable to upload school logo.",
        });
        return;
      }
      if (json?.uploaded?.logoUrl) {
        setLogoUrl(String(json.uploaded.logoUrl));
        setLogoFeedback({
          ok: true,
          text: "School logo updated. It will appear on ID cards, PDFs, and headers.",
        });
        router.refresh();
      }
    } catch {
      setLogoFeedback({ ok: false, text: "Network error while uploading school logo." });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    setUploadingLogo(true);
    setLogoFeedback(null);
    try {
      const res = await fetch("/api/school/settings/logo", { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLogoFeedback({
          ok: false,
          text: json?.error?.message ?? "Unable to remove school logo.",
        });
        return;
      }
      setLogoUrl(null);
      setLogoFeedback({ ok: true, text: "School logo removed." });
      router.refresh();
    } catch {
      setLogoFeedback({ ok: false, text: "Network error while removing school logo." });
    } finally {
      setUploadingLogo(false);
    }
  };

  return (
    <SchoolWorkspaceShell school={school} user={user} activeNav="profile">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight dark:text-[#F8FAFC]">
              School Profile
            </h1>
            <p className="mt-1 text-xs sm:text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
              Official institution identity, Unique School ID for support lookup, and authorized login URL.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
            <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{profile.status}</span>
          </span>
        </div>

        {/* School Logo Upload Card */}
        <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#262B4D] dark:bg-[#0F172A]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#1E293B]">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt={`${profile.name} logo`}
                    className="h-full w-full object-contain p-1.5"
                  />
                ) : (
                  <ImageIcon className="h-7 w-7 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                )}
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  School Logo
                </h2>
                <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
                  Upload a PNG or JPG logo (max 2 MB). Used on Student ID Cards, Report Cards, and official PDFs.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg"
                aria-label="Upload school logo"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#6425CF] cursor-pointer disabled:opacity-60"
              >
                {uploadingLogo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{logoUrl ? "Change Logo" : "Upload Logo"}</span>
              </button>

              {logoUrl && (
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={handleRemoveLogo}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 cursor-pointer disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>

          {logoFeedback && (
            <div
              className={`mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
                logoFeedback.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300"
              }`}
            >
              {logoFeedback.text}
            </div>
          )}
        </section>

        {/* Highlight Cards: Unique School ID & Unique Portal URL */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="relative overflow-hidden rounded-[20px] border border-[#E4D8FD]/90 bg-gradient-to-br from-white/95 via-[#F6F2FF]/90 to-[#EDF4FE]/85 backdrop-blur-md p-5 shadow-[0_10px_28px_rgba(122, 56, 229,0.09)] dark:border-[#372E66] dark:from-[#1B1740]/95 dark:via-[#0F172A]/90 dark:to-[#132042]/88">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-br from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-[0_6px_16px_rgba(122, 56, 229,0.28)] ring-2 ring-[#DDD5FA]/80 dark:ring-[#4C3F8F]/80">
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A38E5] dark:text-[#29D8F5]">
                    Unique School ID
                  </p>
                  <h2
                    data-testid="school-profile-unique-id"
                    className="text-lg sm:text-xl font-black tracking-wide text-[#0F172A] font-mono dark:text-[#F8FAFC]"
                  >
                    {profile.uniqueId || "Pending Backfill"}
                  </h2>
                </div>
              </div>

              {profile.uniqueId && (
                <button
                  type="button"
                  onClick={() => handleCopy("uniqueId", profile.uniqueId!)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E2E8F0]/90 bg-white/85 backdrop-blur-sm px-3 py-1.5 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222]/85 dark:text-[#F8FAFC] dark:hover:border-[#1FA2FF]"
                >
                  {copiedKey === "uniqueId" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedKey === "uniqueId" ? "Copied" : "Copy ID"}</span>
                </button>
              )}
            </div>
            <p className="mt-3 text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
              Use this Unique School ID when contacting ScholoNix support. Company administrators can look up your school record directly using this ID.
            </p>
          </section>

          <section className="relative overflow-hidden rounded-[20px] border border-[#E4D8FD]/90 bg-gradient-to-br from-white/95 via-[#F6F2FF]/90 to-[#EDF4FE]/85 backdrop-blur-md p-5 shadow-[0_10px_28px_rgba(122, 56, 229,0.08)] dark:border-[#342F68]/90 dark:from-[#0F172A]/95 dark:via-[#1B1940]/90 dark:to-[#131F40]/85 dark:shadow-[0_12px_32px_rgba(2, 6, 23,0.45)]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A38E5] dark:text-[#29D8F5]">
                    Unique Authorized Login URL
                  </p>
                  <p
                    data-testid="school-profile-login-url"
                    className="truncate text-sm font-bold text-[#0F172A] font-mono dark:text-[#F8FAFC]"
                  >
                    {uniqueLoginPath}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const origin = typeof window !== "undefined" ? window.location.origin : "";
                  handleCopy("loginUrl", `${origin}${uniqueLoginPath}`);
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border border-[#E2E8F0]/90 bg-white/85 backdrop-blur-sm px-3 py-1.5 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222]/85 dark:text-[#F8FAFC] dark:hover:border-[#1FA2FF]"
              >
                {copiedKey === "loginUrl" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedKey === "loginUrl" ? "Copied" : "Copy URL"}</span>
              </button>
            </div>
            <p className="mt-3 text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
              Your portal URL uses an encoded opaque token so your school name is hidden from URLs. Only authorized members of{" "}
              <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{profile.name}</strong> can sign in on this link.
            </p>
          </section>
        </div>

        {/* Institutional Details Card */}
        <section className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-6 shadow-[0_10px_28px_rgba(15, 23, 42,0.07)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85 dark:shadow-[0_12px_32px_rgba(2, 6, 23,0.45)]">
          <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] pb-4 mb-5 dark:border-[#1E293B]">
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#F6F2FF] text-[#7A38E5] ring-1 ring-[#D4C5FA] dark:bg-[#1D1538] dark:text-[#D8C8FE] dark:ring-[#43347A]">
              <Building2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Institution Details
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Registered school metadata and primary contact details
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-xs">
            <div>
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">School Name</dt>
              <dd className="mt-1 font-bold text-[#0F172A] text-sm dark:text-[#F8FAFC]">{profile.name}</dd>
            </div>
            <div>
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Institutional Code</dt>
              <dd className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{profile.code || "—"}</dd>
            </div>
            <div>
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Affiliation Board</dt>
              <dd className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{profile.affiliationBoard}</dd>
            </div>
            <div>
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Government Registration No
              </dt>
              <dd className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {profile.govtRegistrationNo || "—"}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">U-DISE Code</dt>
              <dd className="mt-1 font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {profile.udiseCode || "—"}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Category</dt>
              <dd className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{profile.category}</dd>
            </div>
            <div>
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Plan</dt>
              <dd className="mt-1 font-bold capitalize text-[#0F172A] dark:text-[#F8FAFC]">
                {profile.plan || "Starter"}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Opaque Route Token</dt>
              <dd className="mt-1 font-mono font-bold text-[#7A38E5] dark:text-[#29D8F5]">{profile.slug}</dd>
            </div>
            <div className="flex items-start gap-2">
              <Phone className="h-4 w-4 text-[#7A38E5] mt-0.5 shrink-0 dark:text-[#29D8F5]" />
              <div>
                <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Contact Phone</dt>
                <dd className="mt-0.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {profile.contactPhone || "—"}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Mail className="h-4 w-4 text-[#7A38E5] mt-0.5 shrink-0 dark:text-[#29D8F5]" />
              <div className="min-w-0">
                <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Contact Email</dt>
                <dd className="mt-0.5 font-bold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                  {profile.contactEmail || "—"}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Globe className="h-4 w-4 text-[#7A38E5] mt-0.5 shrink-0 dark:text-[#29D8F5]" />
              <div className="min-w-0">
                <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Website</dt>
                <dd className="mt-0.5 font-bold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                  {profile.website || "—"}
                </dd>
              </div>
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex items-start gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B]">
              <MapPin className="h-4 w-4 text-[#7A38E5] mt-0.5 shrink-0 dark:text-[#29D8F5]" />
              <div>
                <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Campus Address</dt>
                <dd className="mt-0.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {[
                    profile.addressLine,
                    profile.city,
                    profile.state,
                    profile.pinCode,
                    profile.country,
                  ]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </dd>
              </div>
            </div>
            {profile.registrationDocuments && profile.registrationDocuments.length > 0 && (
              <div className="sm:col-span-2 lg:col-span-3 pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8] mb-2">
                  Uploaded Registration Documents
                </dt>
                <dd className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {profile.registrationDocuments.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE0F4] bg-white/80 px-3 py-2 dark:border-[#334155] dark:bg-[#0B1222]/80"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" />
                        <div className="min-w-0">
                          <p className="font-bold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                            {doc.documentLabel}
                          </p>
                          <p className="text-[11px] text-[#475569] truncate dark:text-[#94A3B8]">
                            {doc.fileName}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                        {doc.verificationStatus}
                      </span>
                    </div>
                  ))}
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section className="rounded-[24px] border border-[#DCE0F4] bg-white/95 p-6 shadow-xs flex flex-wrap items-center justify-between gap-4 dark:border-[#242B54] dark:bg-[#0F172A]/95">
          <div>
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              User Profiles &amp; Role-Based Access Control (RBAC)
            </h2>
            <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
              Manage Admins, Teachers, Staff, Students (17+ only for standalone access), and Parents, and assign role permissions.
            </p>
          </div>
          <Link
            href={buildSchoolRoute(school.slug, "settings?tab=roles")}
            className="inline-flex items-center gap-2 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2]"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Manage Users &amp; Roles</span>
          </Link>
        </section>
      </div>
    </SchoolWorkspaceShell>
  );
}
